import { US_RESIDENCES } from "../accounts/demographics";
import type { SelectionRow } from "../db/types";
import { ageTurned } from "./features";

/** Why a member isn't in a selection's pool. */
export type Exclusion =
  "email" | "age" | "days" | "residence" | "board" | "duplicate" | "no-response" | "declined";

type Rules = Pick<
  SelectionRow,
  "participation" | "min_age" | "min_days_member" | "residences" | "exclude_board" | "confirmed_email_only"
>;

/** The states and territories a selection includes, or null for anywhere. */
export function residencesOf(rules: Pick<Rules, "residences">): string[] | null {
  return rules.residences === null ? null : (JSON.parse(rules.residences) as string[]);
}

/** Whether these are the whole US. */
export const isWholeUs = (residences: readonly string[]) =>
  US_RESIDENCES.every(({ value }) => residences.includes(value));

/** What keeps a member out, or null. Being a second account of one person is for the whole pool to say. */
export function exclusionOf(
  member: {
    email_verified: 0 | 1;
    birth_year: number | null;
    days_member: number;
    state_code: string | null;
    on_board: 0 | 1;
    taking_part: 0 | 1 | null;
  },
  rules: Rules,
  year: number,
): Exclusion | null {
  if (rules.confirmed_email_only && !member.email_verified) return "email";
  // A year of birth doesn't say whether this year's birthday has passed, so only someone who
  // turned the age by last year surely has it.
  if (
    rules.min_age !== null &&
    (member.birth_year === null || ageTurned(member.birth_year, year) <= rules.min_age)
  ) {
    return "age";
  }
  if (rules.min_days_member !== null && member.days_member < rules.min_days_member) return "days";
  const residences = residencesOf(rules);
  if (residences && !(member.state_code && residences.includes(member.state_code))) return "residence";
  if (rules.exclude_board && member.on_board) return "board";
  if (member.taking_part === 0) return "declined";
  if (rules.participation === "opt_in" && member.taking_part === null) return "no-response";
  return null;
}

/** Whether someone kept out for this reason meets the selection's rules, and only hasn't said yes. */
export const isWillingness = (exclusion: Exclusion | null) =>
  exclusion === "no-response" || exclusion === "declined";

const eitherOf = new Intl.ListFormat("en-US", { type: "disjunction" });

function residencesShown(residences: readonly string[]): string {
  if (isWholeUs(residences)) return "Lives in the US, including its territories";
  const names = US_RESIDENCES.filter(({ value }) => residences.includes(value)).map(({ label }) => label);
  return `Lives in ${eitherOf.format(names)}`;
}

/** A selection's rules as it lists them. */
export function rulesShown(rules: Rules): string[] {
  const residences = residencesOf(rules);
  return [
    ...(rules.min_age ? [`At least ${rules.min_age} years old before this year`] : []),
    ...(rules.min_days_member ? [`A member for at least ${rules.min_days_member} days`] : []),
    ...(residences ? [residencesShown(residences)] : []),
    ...(rules.confirmed_email_only ? ["Has logged in, which confirms their email address"] : []),
    ...(rules.exclude_board ? ["Not on the board now"] : []),
    rules.participation === "opt_in"
      ? "Says they want to take part"
      : "Hasn't said they don't want to take part",
  ];
}

/** Each reason, said to the member it keeps out. */
export const EXCLUSION_TEXT: Record<Exclusion, string> = {
  email: "You haven't confirmed your email address.",
  age: "Your year of birth isn't on your account, or is too recent.",
  days: "You haven't been a member long enough.",
  residence: "You haven't saved where you live on your account, or it isn't included.",
  board: "You're on the board now.",
  duplicate: "Another account with your email address is in the pool.",
  "no-response": "You haven't said you want to take part.",
  declined: "You said you don't want to take part.",
};

/** Why an admin removes someone drawn, as everyone who sees the selection is told. */
export const REMOVAL_REASONS = [
  "Declined",
  "Didn't respond",
  "Didn't attend",
  "Not eligible",
  "Other",
] as const;

/** Percentages added up to two places, so that thirds written as 33.33, 33.33 and 33.34 make 100. */
export function sharesTotal(shares: Iterable<number>): number {
  return [...shares].reduce((sum, share) => sum + Math.round(share * 100), 0) / 100;
}

/** What stops these percentages being used, if anything. */
export function sharesProblem(shares: Iterable<number>): string | null {
  const total = sharesTotal(shares);
  return total === 100 ? null : `The percentages add up to ${total}, and must add up to 100.`;
}
