import {
  GENDERS,
  OUTSIDE_US,
  POLITICAL_ORIENTATIONS,
  PREFER_NOT,
  RACES,
  racesOf,
  type Option,
} from "../accounts/demographics";
import { US_TERRITORIES } from "../chapters/states";

/**
 * What a selection can group its members by, and the groups. A cell is one combination of the
 * chosen features' values, written as its values joined in FEATURES' order.
 */

/** The answers grouped by, as confirmed on /account: all null for someone who has confirmed none. */
export interface Facts {
  gender_choice: string | null;
  /** A JSON array. */
  races: string | null;
  political_choice: string | null;
  birth_year: number | null;
  state_code: string | null;
}

/** The value of someone who gave no answer, or would rather not say. */
export const NOT_GIVEN = "";
const NOT_GIVEN_LABEL = "Not given";

const AGE_GROUPS = [
  { value: "under_30", label: "Under 30", from: 0 },
  { value: "30_44", label: "30 to 44", from: 30 },
  { value: "45_59", label: "45 to 59", from: 45 },
  { value: "60_up", label: "60 and over", from: 60 },
] as const;

/** The US Census Bureau's four regions, and where someone may live that is in none of them. */
const REGIONS = [
  { value: "northeast", label: "Northeast", states: "CT ME MA NH RI VT NJ NY PA" },
  { value: "midwest", label: "Midwest", states: "IL IN MI OH WI IA KS MN MO NE ND SD" },
  { value: "south", label: "South", states: "DE DC FL GA MD NC SC VA WV AL KY MS TN AR LA OK TX" },
  { value: "west", label: "West", states: "AZ CO ID MT NV NM UT WY AK CA HI OR WA" },
  { value: "territories", label: "US territories", states: US_TERRITORIES.map(({ code }) => code).join(" ") },
  { value: OUTSIDE_US, label: "Outside the US", states: OUTSIDE_US },
] as const;

interface Feature {
  key: string;
  label: string;
  values: readonly Option[];
  /** Every value someone could be counted as: more than one only for race. */
  of: (facts: Facts, year: number) => string[];
}

const answered = (value: string | null) => (value && value !== PREFER_NOT ? [value] : []);
const offered = (options: readonly Option[]) => options.filter(({ value }) => value !== PREFER_NOT);

/** The age they turn this year. */
export const ageTurned = (birthYear: number, year: number) => year - birthYear;

export const FEATURES: readonly Feature[] = [
  { key: "gender", label: "Gender", values: offered(GENDERS), of: (facts) => answered(facts.gender_choice) },
  {
    key: "race",
    label: "Race or ethnicity",
    values: offered(RACES),
    of: (facts) => racesOf(facts).flatMap(answered),
  },
  {
    key: "politics",
    label: "Political orientation",
    values: offered(POLITICAL_ORIENTATIONS),
    of: (facts) => answered(facts.political_choice),
  },
  {
    key: "age",
    label: "Age",
    values: AGE_GROUPS,
    of: ({ birth_year }, year) =>
      birth_year === null
        ? []
        : [
            AGE_GROUPS.findLast(({ from }) => ageTurned(birth_year, year) >= from)?.value ??
              AGE_GROUPS[0].value,
          ],
  },
  {
    key: "region",
    label: "Region",
    values: REGIONS,
    of: ({ state_code }) =>
      REGIONS.filter(({ states }) => state_code && states.split(" ").includes(state_code)).map(
        ({ value }) => value,
      ),
  },
];

/** The features named, in FEATURES' order, dropping any that isn't one. */
export function featuresNamed(keys: readonly string[]): Feature[] {
  return FEATURES.filter(({ key }) => keys.includes(key));
}

const SEPARATOR = "|";

/** FNV-1a: the same small number for the same text. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

/**
 * The cell someone falls in. Someone of several races is counted as one of them, taken by `seed`:
 * the same one each time for the same person and selection, so that counting them twice gives one
 * answer, and spread evenly over people.
 */
export function cellOf(features: readonly Feature[], facts: Facts, seed: string, year: number): string {
  return features
    .map((feature) => {
      const values = feature.of(facts, year);
      return values[hash(`${seed}:${feature.key}`) % values.length] ?? NOT_GIVEN;
    })
    .join(SEPARATOR);
}

/** Whether `cell` is one of these features' combinations, an answer missing or not. */
export function isCell(features: readonly Feature[], cell: string): boolean {
  const values = cell.split(SEPARATOR);
  return (
    values.length === Math.max(features.length, 1) &&
    values.every(
      (value, i) =>
        value === NOT_GIVEN || features[i]?.values.some((option) => option.value === value) === true,
    )
  );
}

/** A cell's values' labels, in the features' order. */
export function cellLabels(features: readonly Feature[], cell: string): string[] {
  const values = cell.split(SEPARATOR);
  return features.map(
    (feature, i) => feature.values.find(({ value }) => value === values[i])?.label ?? NOT_GIVEN_LABEL,
  );
}

/** The most combinations listed in full. */
const MAX_CELLS_LISTED = 100;

/**
 * The cells a table lists, in order: every combination of answers, so that one nobody fits shows,
 * and those with an answer missing only where someone fits. Too many combinations to read are
 * left to the ones someone fits or `also` names.
 */
export function cellsListed(
  features: readonly Feature[],
  counts: ReadonlyMap<string, number>,
  also: Iterable<string> = [],
): { cells: string[]; complete: boolean } {
  const size = features.reduce((n, feature) => n * feature.values.length, 1);
  const complete = size <= MAX_CELLS_LISTED;
  const all = complete
    ? features.reduce<string[][]>(
        (rows, { values }) => rows.flatMap((row) => values.map(({ value }) => [...row, value])),
        [[]],
      )
    : [];
  const cells = new Set([...all.map((row) => row.join(SEPARATOR)), ...counts.keys(), ...also]);
  const order = (cell: string) =>
    cell.split(SEPARATOR).map((value, i) => {
      const at = features[i]?.values.findIndex((option) => option.value === value) ?? 0;
      return at < 0 ? MAX_CELLS_LISTED : at;
    });
  return {
    cells: [...cells].sort((a, b) => {
      const [left, right] = [order(a), order(b)];
      return left.map((at, i) => at - (right[i] ?? 0)).find((difference) => difference !== 0) ?? 0;
    }),
    complete,
  };
}

/** The fewest people a cell may hold for its number, or a person's being in it, to be shown. */
export const FEWEST_SHOWN = 5;

/** Whether a cell holds enough people that saying someone is in it doesn't say who. */
export const isShown = (count: number) => count >= FEWEST_SHOWN;

const FEW = `Under ${FEWEST_SHOWN}`;

/** How many meet a selection's rules, as its admins may see it: a few of them aren't counted exactly. */
export const shownTotal = (count: number) => (count === 0 || isShown(count) ? String(count) : FEW);

/** A count in words, and whether the group is too small to choose from well. */
export interface ShownCount {
  text: string;
  few: boolean;
}

/**
 * Each cell's count as a page may show it: a small one only as small, since the one member of a
 * group is easily named. `zeros` says which groups are empty, for those running a selection;
 * members aren't told, since someone known to be in one of a few groups is then in the one that isn't.
 *
 * The total is shown too, so the hidden counts' sum is known, and they are left hidden only once
 * that sum could be made up more than one way: the next smallest counts are blurred until it can.
 */
export function shownCounts(
  cells: readonly string[],
  counts: ReadonlyMap<string, number>,
  { zeros }: { zeros: boolean },
): Map<string, ShownCount> {
  const least = zeros ? 1 : 0;
  const all = [...new Set([...cells, ...counts.keys()])].map((cell) => ({ cell, n: counts.get(cell) ?? 0 }));
  const small = all.filter(({ n }) => n >= least && !isShown(n));
  const blurred = new Set<string>();
  let hidden = small.reduce((sum, { n }) => sum + n, 0);
  const uncertain = () => {
    const lowest = small.length * least + blurred.size * FEWEST_SHOWN;
    const highest = blurred.size > 0 ? Infinity : small.length * (FEWEST_SHOWN - 1);
    return small.length + blurred.size > 1 && hidden > lowest && hidden < highest;
  };
  for (const { cell, n } of all.filter(({ n }) => isShown(n)).sort((a, b) => a.n - b.n)) {
    if (small.length === 0 || uncertain()) break;
    blurred.add(cell);
    hidden += n;
  }
  return new Map(
    cells.map((cell): [string, ShownCount] => {
      const n = counts.get(cell) ?? 0;
      if (n === 0 && zeros) return [cell, { text: "0", few: true }];
      if (!isShown(n)) return [cell, { text: FEW, few: true }];
      return [cell, { text: blurred.has(cell) ? `${FEWEST_SHOWN} or more` : String(n), few: false }];
    }),
  );
}
