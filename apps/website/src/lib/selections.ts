import { US_RESIDENCES } from "@sortitionusa/accounts/accounts/demographics";
import { can, isGlobalAdmin, chapterIdsOf } from "@sortitionusa/accounts/rbac/authorize";
import type { Capability } from "@sortitionusa/accounts/rbac/capabilities";
import type { SelectionRow, UserRoleRow } from "@sortitionusa/accounts/db/types";
import type { SelectionDraft } from "@sortitionusa/accounts/db/selections";
import { isWholeUs, residencesOf } from "@sortitionusa/accounts/selections/eligibility";
import { featuresNamed, isCell } from "@sortitionusa/accounts/selections/features";
import { formText } from "./form";

// Selections, as their pages and actions read them: who may do what with one, and the form that
// writes one. See README.md, "Selections".

type WithoutScope<T> = T extends `chapter.selections.${infer Name}` ? Name : never;
export type SelectionCapability = WithoutScope<Capability>;

/** Whether these roles may do `capability` with a chapter's selections, or with none, national ones. */
export function maySelections(
  roles: UserRoleRow[],
  chapterId: string | null,
  capability: SelectionCapability,
): boolean {
  return chapterId === null
    ? can(roles, `global.selections.${capability}`)
    : can(roles, `chapter.selections.${capability}`, { chapterId });
}

export function maySelection(
  roles: UserRoleRow[],
  selection: Pick<SelectionRow, "chapter_id">,
  capability: SelectionCapability,
): boolean {
  return maySelections(roles, selection.chapter_id, capability);
}

/** Whether these roles may see `selection`: a draft is seen only by those who may write it. */
export function maySee(roles: UserRoleRow[], selection: SelectionRow): boolean {
  return maySelection(roles, selection, selection.status === "draft" ? "draft" : "view");
}

/** Whose selections these roles might see, to read no more than that. */
export function selectionScope(roles: UserRoleRow[]): { national: boolean; chapterIds: string[] | "all" } {
  return {
    national: can(roles, "global.selections.view"),
    chapterIds: isGlobalAdmin(roles) ? "all" : chapterIdsOf(roles),
  };
}

export const selectionPath = (id: string) => `/members/selections/${encodeURIComponent(id)}`;
export const managePath = (id: string) => `${selectionPath(id)}/manage`;

/** What each step is called. */
export const STATUS_LABELS: Record<SelectionRow["status"], string> = {
  draft: "Draft",
  published: "Open",
  frozen: "Pool frozen",
  drawn: "Selected",
  cancelled: "Cancelled",
};

export const MAX_TITLE_LENGTH = 120;
export const MAX_DESCRIPTION_LENGTH = 2000;
/** The most seats, and the most alternates. */
export const MAX_SEATS = 1000;

/** What starts the name of a cell's percentage field; the cell follows. */
export const SHARE_FIELD = "share:";

/** A whole number from `least` to `most`, or null for anything else. */
function wholeNumber(value: string, least: number, most: number): number | null {
  if (!/^\d{1,6}$/.test(value)) return null;
  const number = Number(value);
  return number >= least && number <= most ? number : null;
}

/**
 * The percentages a form sent by cell, as the JSON stored: only those of a cell of `features`, since a
 * form just changed still has the fields of the groups it had, and none left blank or at none.
 */
export function readShares(form: FormData, features: readonly string[]): string {
  const groupedBy = featuresNamed(features);
  const shares: [string, number][] = [];
  for (const [name, value] of form) {
    if (!name.startsWith(SHARE_FIELD) || typeof value !== "string") continue;
    const share = Math.round(Number(value) * 100) / 100;
    const cell = name.slice(SHARE_FIELD.length);
    if (share > 0 && share <= 100 && isCell(groupedBy, cell)) shares.push([cell, share]);
  }
  return JSON.stringify(Object.fromEntries(shares));
}

/** Where members must live, as a draft's form asks it. */
export const LIVES_IN = { anywhere: "anywhere", us: "us", chosen: "chosen" } as const;

/** The states and territories a form includes, or null for anywhere. */
function readResidences(form: FormData): string[] | null {
  const all = US_RESIDENCES.map(({ value }) => value);
  const livesIn = form.get("lives_in");
  if (livesIn === LIVES_IN.us) return all;
  if (livesIn !== LIVES_IN.chosen) return null;
  const ticked = form.getAll("residences");
  return all.filter((value) => ticked.includes(value));
}

/**
 * The form's answers for what a draft stores. The whole US ticks no places, so that changing it to
 * chosen ones starts with none, not all to untick.
 */
export function livesInOf(selection: Pick<SelectionRow, "residences">): {
  livesIn: string;
  ticked: string[];
} {
  const residences = residencesOf(selection);
  if (!residences) return { livesIn: LIVES_IN.anywhere, ticked: [] };
  if (isWholeUs(residences)) return { livesIn: LIVES_IN.us, ticked: [] };
  return { livesIn: LIVES_IN.chosen, ticked: residences };
}

/** A draft's form as typed, so that its statistics can follow it, with what stops it being saved. */
export function readDraft(form: FormData): { draft: SelectionDraft; problems: string[] } {
  const problems: string[] = [];
  const title = formText(form, "title").slice(0, MAX_TITLE_LENGTH);
  if (!title) problems.push("Give the selection a title.");
  const seats = wholeNumber(formText(form, "seats"), 1, MAX_SEATS);
  if (seats === null) problems.push(`Select from 1 to ${MAX_SEATS} members.`);
  // Left blank, as many as there are seats.
  const typedAlternates = formText(form, "alternates");
  const alternates = typedAlternates ? wholeNumber(typedAlternates, 0, MAX_SEATS) : seats;
  if (alternates === null && seats !== null) problems.push(`Draw at most ${MAX_SEATS} alternates.`);
  /** A rule left blank is no rule. */
  const rule = (name: string, most: number, problem: string) => {
    const typed = formText(form, name);
    const number = typed ? wholeNumber(typed, 1, most) : null;
    if (typed && number === null) problems.push(problem);
    return number;
  };
  const residences = readResidences(form);
  if (residences?.length === 0) problems.push("Choose at least one state or territory.");
  const features = featuresNamed(form.getAll("features").map(String)).map(({ key }) => key);
  return {
    draft: {
      title,
      description: formText(form, "description").slice(0, MAX_DESCRIPTION_LENGTH),
      seats: seats ?? 1,
      alternates: alternates ?? 0,
      features: JSON.stringify(features),
      shares: form.get("weighting") === "custom" ? readShares(form, features) : null,
      participation: form.get("participation") === "opt_out" ? "opt_out" : "opt_in",
      min_age: rule("min_age", 120, "Give the minimum age as a whole number of years."),
      min_days_member: rule(
        "min_days_member",
        36_500,
        "Give the time as a member as a whole number of days.",
      ),
      residences: residences && JSON.stringify(residences),
      exclude_board: form.has("exclude_board") ? 1 : 0,
      confirmed_email_only: form.has("confirmed_email_only") ? 1 : 0,
    },
    problems,
  };
}
