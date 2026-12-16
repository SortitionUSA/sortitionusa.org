import { groupVariable } from "../skins/files.ts";

/**
 * The color of the index-th of a series of dots, cycling through the skin's
 * five color groups, as the logo's dots do. By default in the dark shades,
 * which white sits on: chapters' palette test holds each group's dark shade to
 * 4.5:1 under white text, since a chapter's accent is one. `main` gives the
 * main shades instead, as the Lotty Dot drawings fill their dots. As data, for
 * the wiki (apps/wiki, scripts/site-skin.mjs), which takes the value from the
 * skin; a page uses dotColor().
 */
export const dotRef = (index: number, shade: "dark" | "main" = "dark"): [number, "dark" | "base"] => [
  (index % 5) + 1,
  shade === "dark" ? "dark" : "base",
];

/** dotRef() as a --dot style, pointing at the skin's variable. */
export const dotColor = (index: number, shade: "dark" | "main" = "dark") =>
  `--dot: var(${groupVariable(...dotRef(index, shade))})`;

/**
 * Which dot a name gets when nothing says which, so a person's dot is the same
 * color everywhere they're named: the sum of its code points, cycled through
 * the five groups.
 */
export function dotIndexOf(name: string): number {
  let sum = 0;
  for (const char of name) sum += char.codePointAt(0)!;
  return sum % 5;
}

/**
 * The initials a portrait shows for a name: the first letter of its first
 * word and of its last, or one letter for a one-word name. A word that
 * doesn't start with a letter or digit — "(she/her)", "—" — is skipped
 * rather than lending its punctuation, and a letter is a whole grapheme, so an accented or
 * combined character isn't cut in half. "" when nothing is left: the portrait
 * then shows its figure.
 */
export function initialsOf(name: string): string {
  const firsts = name
    .trim()
    .split(/\s+/)
    .map(firstLetter)
    .filter((letter) => letter !== "");
  if (firsts.length === 0) return "";
  const letters = firsts.length === 1 ? firsts : [firsts[0], firsts[firsts.length - 1]];
  return letters.join("").toLocaleUpperCase();
}

/** The most portraits a stack draws; it counts the rest. */
export const STACK_SIZE = 10;

/**
 * Who of `people` a stack draws, and how many more there are: photos first, then initials, then
 * the Lotty Dots, which are all alike, each kind in the order given.
 */
export function stackOf<P extends { name: string | null; photo: string | null; silhouette?: boolean }>(
  people: readonly P[],
): { drawn: P[]; more: number } {
  const rank = ({ name, photo, silhouette }: P) =>
    photo ? 0 : !silhouette && name && initialsOf(name) ? 1 : 2;
  const drawn = people.toSorted((a, b) => rank(a) - rank(b)).slice(0, STACK_SIZE);
  return { drawn, more: people.length - drawn.length };
}

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function firstLetter(word: string): string {
  const first = segmenter.segment(word)[Symbol.iterator]().next().value?.segment ?? "";
  return /^[\p{L}\p{N}]/u.test(first) ? first : "";
}

/**
 * How many pixels square a portrait's photo is fetched at, for each of Portrait's sizes: about
 * twice the most it is drawn at — a "small" one is 40 pixels in a list and 48 in a header — so
 * a 2x screen gets every pixel it draws and a 1x screen shrinks it two or three times, which a
 * browser does well once the photo is square. One fetch per size rather than per screen density
 * keeps a photo to two transformations: "inline" shares "small"'s.
 */
export const PHOTO_EDGE = { large: 264, small: 96, inline: 96 };

/** The sizes Portrait draws: see its Props. */
export type PortraitSize = keyof typeof PHOTO_EDGE;

/**
 * Where a photo is cropped when nothing says otherwise, as an object-position: a little above
 * the middle, where a face usually is. Portrait's styles say the same (tests/unit/portrait.spec.ts
 * in apps/chapters).
 */
export const DEFAULT_CROP = "center 20%";

type Position = { axis?: "x" | "y"; at: number };

const KEYWORDS: Record<string, Position> = {
  left: { axis: "x", at: 0 },
  right: { axis: "x", at: 1 },
  top: { axis: "y", at: 0 },
  bottom: { axis: "y", at: 1 },
  center: { at: 0.5 },
};

function positionOf(part: string): Position | null {
  const percent = /^(\d+(?:\.\d+)?)%$/.exec(part);
  if (percent) return { at: Math.min(Number(percent[1]) / 100, 1) };
  return KEYWORDS[part] ?? null;
}

/**
 * An object-position as Cloudflare's gravity, `<x>x<y>` in fractions of the photo: the point
 * of the photo that lands on the same point of the square it is cropped to, which is what an
 * object-position percentage means too. Takes one or two keywords or percentages, read as CSS
 * reads them, and gives null for anything else.
 */
export function gravityOf(objectPosition: string): string | null {
  const parts = objectPosition.trim().split(/\s+/);
  if (parts.length > 2) return null;
  const first = positionOf(parts[0] ?? "");
  const second = parts[1] === undefined ? { at: 0.5 } : positionOf(parts[1]);
  if (!first || !second) return null;
  // A lone vertical keyword, or a pair naming the vertical one first ("top center"), is the
  // other way round.
  const [x, y] = first.axis === "y" || second.axis === "x" ? [second, first] : [first, second];
  if (x.axis === "y" || y.axis === "x") return null;
  return `${x.at}x${y.at}`;
}

const DEFAULT_GRAVITY = gravityOf(DEFAULT_CROP)!;

/**
 * Where a portrait loads its photo, a path on this host: through Cloudflare's image
 * transformations, cropped square at `crop` and shrunk to PHOTO_EDGE, rather than as stored —
 * apps/chapters' docs/architecture.md, "Account photos", says why and where they run.
 * `onerror=redirect` falls back to the photo as stored, which Portrait's styles crop the same way.
 */
export function portraitSrc(photo: string, size: PortraitSize, crop?: string | null): string {
  const gravity = (crop && gravityOf(crop)) || DEFAULT_GRAVITY;
  const edge = PHOTO_EDGE[size];
  return `/cdn-cgi/image/width=${edge},height=${edge},fit=cover,gravity=${gravity},format=auto,onerror=redirect${photo}`;
}
