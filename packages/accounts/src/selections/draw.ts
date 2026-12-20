/**
 * Stratified random selection: each cell of the pool is given its share of the seats, and its
 * seats go to its people at random.
 *
 * A share is seldom a whole number of seats, so it is rounded up or down by systematic sampling:
 * the cells are laid end to end, each as long as its share, and a seat falls at every whole step
 * from one random start. That gives a cell its share rounded one way or the other, and never
 * further off; makes the seats add up; and, with shares that follow the pool's makeup, gives
 * every member of the pool the same chance, however many cells there are. The cells are laid out
 * feature by feature, so the groups of the first feature come out within one seat of their
 * shares too, not only the combinations.
 */

/** A whole number from 0 up to, and not including, `below`, each as likely. */
export type Random = (below: number) => number;

const RANGE = 2 ** 32;

/** Random from the platform's cryptographic source, with none of the bias `%` alone would add. */
export const secureRandom: Random = (below) => {
  const limit = RANGE - (RANGE % below);
  const word = new Uint32Array(1);
  do crypto.getRandomValues(word);
  while (word[0]! >= limit);
  return word[0]! % below;
};

function shuffled<T>(items: readonly T[], random: Random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** The cells feature by feature, each feature's values in a random order, so none is favored by its place. */
function laidOut(cells: readonly string[], random: Random): string[] {
  const ranks = new Map<string, number>();
  const keyed = cells.map((cell) => ({ cell, parts: cell.split("|").map((value, i) => `${i}:${value}`) }));
  const parts = shuffled([...new Set(keyed.flatMap((cell) => cell.parts))], random);
  parts.forEach((part, rank) => ranks.set(part, rank));
  return keyed
    .sort(
      (a, b) =>
        a.parts
          .map((part, i) => ranks.get(part)! - ranks.get(b.parts[i]!)!)
          .find((difference) => difference !== 0) ?? 0,
    )
    .map(({ cell }) => cell);
}

/**
 * How many of `seats` each cell gets, given how many people it has and its share, in any unit. A
 * cell with too few people for its share gives all it has, and the rest goes to the others by
 * their shares. A cell with no share gets none, so there can be fewer seats given than asked for.
 */
export function allocate(
  sizes: ReadonlyMap<string, number>,
  shares: ReadonlyMap<string, number>,
  seats: number,
  random: Random,
): Map<string, number> {
  const given = new Map<string, number>();
  const shareOf = (cell: string) => shares.get(cell) ?? 0;
  let open = [...sizes.keys()].filter((cell) => sizes.get(cell)! > 0 && shareOf(cell) > 0);
  let left = seats;
  let total: number;
  for (;;) {
    total = open.reduce((sum, cell) => sum + shareOf(cell), 0);
    const full = open.filter((cell) => (left * shareOf(cell)) / total >= sizes.get(cell)!);
    if (full.length === 0) break;
    for (const cell of full) {
      given.set(cell, sizes.get(cell)!);
      left -= sizes.get(cell)!;
    }
    open = open.filter((cell) => !given.has(cell));
  }
  if (open.length === 0) return given;

  const start = random(RANGE) / RANGE;
  let before = 0;
  let sum = 0;
  const cells = laidOut(open, random);
  cells.forEach((cell, i) => {
    sum += shareOf(cell);
    // Exactly `left` at the end, whatever the additions rounded to, so every seat is given.
    const upTo = i === cells.length - 1 ? left : Math.ceil((left * sum) / total - start);
    given.set(cell, Math.max(0, upTo - before));
    before = Math.max(before, upTo);
  });
  return given;
}

function pick<T extends { cell: string }>(
  pool: readonly T[],
  shares: ReadonlyMap<string, number>,
  seats: number,
  random: Random,
): T[] {
  const byCell = Map.groupBy(pool, ({ cell }) => cell);
  const sizes = new Map([...byCell].map(([cell, people]) => [cell, people.length]));
  return [...allocate(sizes, shares, seats, random)].flatMap(([cell, n]) =>
    shuffled(byCell.get(cell)!, random).slice(0, n),
  );
}

/**
 * Who holds the seats, and who stands by, first in line first: alternates are drawn from everyone
 * left by the same shares, then put in a random order.
 */
export function draw<T extends { cell: string }>(
  pool: readonly T[],
  asked: { seats: number; alternates: number; shares: ReadonlyMap<string, number> },
  random: Random,
): { selected: T[]; alternates: T[] } {
  const selected = pick(pool, asked.shares, asked.seats, random);
  const taken = new Set(selected);
  const rest = pool.filter((person) => !taken.has(person));
  return { selected, alternates: shuffled(pick(rest, asked.shares, asked.alternates, random), random) };
}
