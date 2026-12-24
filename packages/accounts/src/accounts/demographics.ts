import { US_STATES, US_TERRITORIES } from "../chapters/states";

/**
 * What a member may say about themselves, as the options /join's welcome and /account offer. The
 * one list of each: the database stores the values (migration 0050), and a selection groups
 * members by them.
 */
export interface Option {
  value: string;
  label: string;
}

/** Chosen when no option fits, beside words of one's own. */
export const OTHER = "other";
export const PREFER_NOT = "prefer_not";

const OTHER_OPTIONS: readonly Option[] = [
  { value: OTHER, label: "Other" },
  { value: PREFER_NOT, label: "Prefer not to say" },
];

/** Where someone lives when it is no part of the US. */
export const OUTSIDE_US = "outside_us";

export const US_RESIDENCES: readonly Option[] = [...US_STATES, ...US_TERRITORIES].map(({ code, name }) => ({
  value: code,
  label: name,
}));

/** Where someone may live, stored as `state_code`. */
export const RESIDENCES: readonly Option[] = [
  ...US_RESIDENCES,
  { value: OUTSIDE_US, label: "Outside the US" },
];

export const GENDERS: readonly Option[] = [
  { value: "woman", label: "Woman" },
  { value: "man", label: "Man" },
  ...OTHER_OPTIONS,
];

/** The US Census Bureau's categories, of which someone may choose several. */
export const RACES: readonly Option[] = [
  { value: "american_indian", label: "American Indian or Alaska Native" },
  { value: "asian", label: "Asian" },
  { value: "black", label: "Black or African American" },
  { value: "hispanic", label: "Hispanic or Latino" },
  { value: "middle_eastern", label: "Middle Eastern or North African" },
  { value: "pacific_islander", label: "Native Hawaiian or Pacific Islander" },
  { value: "white", label: "White" },
  ...OTHER_OPTIONS,
];

/** The races stored, as a list. */
export function racesOf(answers: { races: string | null }): string[] {
  return answers.races ? (JSON.parse(answers.races) as string[]) : [];
}

export const POLITICAL_ORIENTATIONS: readonly Option[] = [
  { value: "very_liberal", label: "Very liberal" },
  { value: "liberal", label: "Liberal" },
  { value: "moderate", label: "Moderate" },
  { value: "conservative", label: "Conservative" },
  { value: "very_conservative", label: "Very conservative" },
  ...OTHER_OPTIONS,
];

const EARLIEST_BIRTH_YEAR = 1900;

/** A year of birth as typed, or null for one nobody alive to answer was born in. */
export function readBirthYear(value: string, now: Date = new Date()): number | null {
  if (!/^\d{4}$/.test(value)) return null;
  const year = Number(value);
  return year >= EARLIEST_BIRTH_YEAR && year <= now.getUTCFullYear() ? year : null;
}
