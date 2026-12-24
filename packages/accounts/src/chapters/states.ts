export interface UsState {
  /** USPS two-letter code — for a state, what chapters.state_code holds. */
  code: string;
  /** The name a picker shows. */
  name: string;
}

/**
 * The states a chapter can be placed in: the 50 states plus D.C., by name.
 *
 * Every Sortition USA chapter is in the US. Adding a place means
 * adding it here and to `packages/database/migrations/0007_chapter_state.sql`'s
 * CHECK (`tests/unit/states.spec.ts` fails until the two agree), and to the
 * main website's chapter map (apps/website), which draws one outline for each
 * of these.
 */
export const US_STATES: readonly UsState[] = [
  { code: "AL", name: "Alabama" },
  { code: "AK", name: "Alaska" },
  { code: "AZ", name: "Arizona" },
  { code: "AR", name: "Arkansas" },
  { code: "CA", name: "California" },
  { code: "CO", name: "Colorado" },
  { code: "CT", name: "Connecticut" },
  { code: "DE", name: "Delaware" },
  { code: "FL", name: "Florida" },
  { code: "GA", name: "Georgia" },
  { code: "HI", name: "Hawaii" },
  { code: "ID", name: "Idaho" },
  { code: "IL", name: "Illinois" },
  { code: "IN", name: "Indiana" },
  { code: "IA", name: "Iowa" },
  { code: "KS", name: "Kansas" },
  { code: "KY", name: "Kentucky" },
  { code: "LA", name: "Louisiana" },
  { code: "ME", name: "Maine" },
  { code: "MD", name: "Maryland" },
  { code: "MA", name: "Massachusetts" },
  { code: "MI", name: "Michigan" },
  { code: "MN", name: "Minnesota" },
  { code: "MS", name: "Mississippi" },
  { code: "MO", name: "Missouri" },
  { code: "MT", name: "Montana" },
  { code: "NE", name: "Nebraska" },
  { code: "NV", name: "Nevada" },
  { code: "NH", name: "New Hampshire" },
  { code: "NJ", name: "New Jersey" },
  { code: "NM", name: "New Mexico" },
  { code: "NY", name: "New York" },
  { code: "NC", name: "North Carolina" },
  { code: "ND", name: "North Dakota" },
  { code: "OH", name: "Ohio" },
  { code: "OK", name: "Oklahoma" },
  { code: "OR", name: "Oregon" },
  { code: "PA", name: "Pennsylvania" },
  { code: "RI", name: "Rhode Island" },
  { code: "SC", name: "South Carolina" },
  { code: "SD", name: "South Dakota" },
  { code: "TN", name: "Tennessee" },
  { code: "TX", name: "Texas" },
  { code: "UT", name: "Utah" },
  { code: "VT", name: "Vermont" },
  { code: "VA", name: "Virginia" },
  { code: "WA", name: "Washington" },
  { code: "DC", name: "Washington, D.C." },
  { code: "WV", name: "West Virginia" },
  { code: "WI", name: "Wisconsin" },
  { code: "WY", name: "Wyoming" },
];

/**
 * `chapters.state_code` is TEXT with a CHECK naming exactly these values plus
 * the empty string, so unlike the timezone list (see ../time/timezones.ts)
 * this one is frozen in the schema as well as here. It can be: the states
 * don't change with a data release, and a stored code the map can't draw is a
 * chapter that silently isn't on it.
 */
export const US_STATE_CODES: readonly string[] = US_STATES.map((state) => state.code);

/**
 * The territories people live in, for a member to say they do
 * (../accounts/demographics.ts). None can hold a chapter.
 */
export const US_TERRITORIES: readonly UsState[] = [
  { code: "AS", name: "American Samoa" },
  { code: "GU", name: "Guam" },
  { code: "MP", name: "Northern Mariana Islands" },
  { code: "PR", name: "Puerto Rico" },
  { code: "VI", name: "U.S. Virgin Islands" },
];

/**
 * Every two-letter code USPS Publication 28, Appendix B gives a place
 * (https://pe.usps.com/text/pub28/28apb.htm): the states and D.C., the
 * territories and freely associated states, and the three the armed forces
 * use. Only the first group can hold a chapter; all of them are kept off
 * local chapters' subdomains (./reservedSlugs.ts), so a two-letter subdomain
 * always reads as a state's own.
 */
export const USPS_CODES: readonly string[] = [
  ...US_STATE_CODES,
  ...US_TERRITORIES.map((territory) => territory.code),
  // Freely associated states.
  "FM",
  "MH",
  "PW",
  // Armed forces: Americas, Europe, Pacific.
  "AA",
  "AE",
  "AP",
];

/**
 * What the admin page's state `<select>` may submit: a state, or "" for a
 * chapter that isn't on the map yet.
 *
 * Tuple-typed for `z.enum()`, which is how the write path refuses anything
 * else. "" is a real option rather than an absence — a chapter whose state is
 * unknown, or one being taken off the map, has to be able to say so.
 */
export const CHAPTER_STATE_CODES = ["", ...US_STATE_CODES] as [string, ...string[]];

/** The longest place a local chapter may name as its locality ("Los Angeles"). */
export const MAX_LOCALITY_LENGTH = 120;

/** The state's name, or null for "" and for a code that isn't a state. */
export function stateName(code: string): string | null {
  return US_STATES.find((state) => state.code === code)?.name ?? null;
}

/**
 * Each state's clock, for the chapter's events. A state split across two zones
 * gets the one most of its people live in; an admin can change it.
 */
const STATE_TIMEZONES: Record<string, string> = {
  ...Object.fromEntries("CA NV OR WA".split(" ").map((code) => [code, "America/Los_Angeles"])),
  ...Object.fromEntries("CO ID MT NM UT WY".split(" ").map((code) => [code, "America/Denver"])),
  ...Object.fromEntries(
    "AL AR IA IL KS LA MN MO MS ND NE OK SD TN TX WI".split(" ").map((code) => [code, "America/Chicago"]),
  ),
  AZ: "America/Phoenix",
  AK: "America/Anchorage",
  HI: "Pacific/Honolulu",
};
const EASTERN = "America/New_York";

/** The clock a chapter in this state starts on; Eastern for one with no state. */
export function stateTimezone(code: string): string {
  return STATE_TIMEZONES[code] ?? EASTERN;
}
