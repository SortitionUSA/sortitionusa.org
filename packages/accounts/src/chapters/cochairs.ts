import { displayNameOf } from "../accounts/profile";
import { photoUrlOf } from "../accounts/photos";
import { numberInWords } from "../words";
import type { ChapterRow, UserRow } from "../db/types";

/**
 * A chapter names up to two co-chairs. Each slot is one of three states:
 * empty, a member of this chapter, or a plain name for someone who has no
 * account here.
 *
 * The two populated forms are mutually exclusive in the database (see
 * migration 0006), and this module is the only place that reads the column
 * pair back into a single value — so nothing downstream has to decide which
 * half wins.
 */
export const COCHAIR_SLOTS = [1, 2] as const;
export type CochairSlot = (typeof COCHAIR_SLOTS)[number];

export type ChapterCochair =
  { kind: "none" } | { kind: "member"; userId: string } | { kind: "text"; name: string };

const COCHAIR_COLUMNS = {
  1: { userId: "cochair_1_user_id", name: "cochair_1_name" },
  2: { userId: "cochair_2_user_id", name: "cochair_2_name" },
} as const satisfies Record<CochairSlot, { userId: keyof ChapterRow; name: keyof ChapterRow }>;

/** The maximum length of a plain-text co-chair name. Roughly a long full name
 * plus a title; the field is rendered as a line under the hero, not a bio. */
export const MAX_COCHAIR_NAME_LENGTH = 120;

/** The maximum length of a chapter's goal — a short phrase like
 * "Local Meet Ups", not a mission statement. The description field is where
 * longer prose belongs. */
export const MAX_GOAL_LENGTH = 200;

export function readCochair(chapter: ChapterRow, slot: CochairSlot): ChapterCochair {
  const columns = COCHAIR_COLUMNS[slot];
  const userId = chapter[columns.userId];
  if (userId) return { kind: "member", userId };
  const name = chapter[columns.name];
  // A row written by anything other than updateChapterDesign could hold
  // whitespace; treat it as empty rather than rendering a blank co-chair.
  if (name.trim() !== "") return { kind: "text", name: name.trim() };
  return { kind: "none" };
}

export function readCochairs(chapter: ChapterRow): Record<CochairSlot, ChapterCochair> {
  return { 1: readCochair(chapter, 1), 2: readCochair(chapter, 2) };
}

/**
 * Whether two slots say the same thing. Compared field by field rather than
 * by serializing: a co-chair decides whether the save writes the slot at all
 * (see apps/chapters' src/lib/chapters/designChanges.ts), and JSON.stringify would call two
 * identical slots different over key order alone.
 */
export function sameCochair(a: ChapterCochair, b: ChapterCochair): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "member" && b.kind === "member") return a.userId === b.userId;
  if (a.kind === "text" && b.kind === "text") return a.name === b.name;
  return true;
}

/** The same, for both slots at once — the shape the update takes them in. */
export function sameCochairs(
  a: Partial<Record<CochairSlot, ChapterCochair>> | undefined,
  b: Partial<Record<CochairSlot, ChapterCochair>> | undefined,
): boolean {
  const empty: ChapterCochair = { kind: "none" };
  return COCHAIR_SLOTS.every((slot) => sameCochair(a?.[slot] ?? empty, b?.[slot] ?? empty));
}

/**
 * A slot as the Design form's one dropdown spells it: "none", "text" for a
 * name typed in by hand, or "member:" and the member's id.
 *
 * One control for the whole choice, so that what the slot holds can't
 * disagree with what was picked — the typed name is read only when the
 * dropdown says to read it. The prefix keeps the two sentinels out of the id
 * space rather than trusting no account ever to be called "text".
 */
export type CochairChoice = "none" | "text" | `member:${string}`;

export const COCHAIR_CHOICE_NONE = "none" satisfies CochairChoice;
export const COCHAIR_CHOICE_TEXT = "text" satisfies CochairChoice;
const MEMBER_CHOICE_PREFIX = "member:";

export function memberCochairChoice(userId: string): CochairChoice {
  return `${MEMBER_CHOICE_PREFIX}${userId}`;
}

export function cochairChoiceOf(cochair: ChapterCochair): CochairChoice {
  if (cochair.kind === "member") return memberCochairChoice(cochair.userId);
  if (cochair.kind === "text") return COCHAIR_CHOICE_TEXT;
  return COCHAIR_CHOICE_NONE;
}

/**
 * What a submitted choice and name ask the slot to become. Anything the
 * dropdown can't have sent, and a choice whose value is blank, reads as an
 * empty slot. A member id is only parsed here, never trusted: the action
 * checks it against the chapter's roles before storing it.
 */
export function parseCochairChoice(choice: string, name: string): ChapterCochair {
  if (choice.startsWith(MEMBER_CHOICE_PREFIX)) {
    const userId = choice.slice(MEMBER_CHOICE_PREFIX.length);
    return userId === "" ? { kind: "none" } : { kind: "member", userId };
  }
  const trimmed = name.trim();
  if (choice === COCHAIR_CHOICE_TEXT && trimmed !== "") return { kind: "text", name: trimmed };
  return { kind: "none" };
}

/** The user ids a chapter's slots point at, for a single batched lookup. */
export function cochairUserIds(chapter: ChapterRow): string[] {
  return COCHAIR_SLOTS.map((slot) => readCochair(chapter, slot))
    .filter((cochair) => cochair.kind === "member")
    .map((cochair) => cochair.userId);
}

/**
 * What to show for a chapter's co-chairs: their names in slot order, each with
 * the photo a member-linked one has, and how many more there are that can't
 * be named.
 *
 * A member-linked slot resolves to that user's public name (displayNameOf —
 * their `display_name`, or their leadership-page name) and to nothing else. Falling back to their email would publish a member's address to
 * anonymous visitors as a side effect of an admin picking them from a
 * dropdown, which is exactly what linking by account instead of by name is
 * meant to avoid. Such a member is counted in `others` instead — "Dana Ruiz
 * and one other" — but only beside a name: with no name to hang it on, "one
 * other" says nothing, and the chapter reads as having named nobody. A slot
 * whose account has gone is neither; `ON DELETE SET NULL` is retiring it.
 */
export interface CochairListing {
  named: { name: string; photo: string | null }[];
  others: number;
}

export function describeCochairs(chapter: ChapterRow, usersById: Map<string, UserRow>): CochairListing {
  const named: CochairListing["named"] = [];
  let unnamed = 0;
  for (const slot of COCHAIR_SLOTS) {
    const cochair = readCochair(chapter, slot);
    if (cochair.kind === "text") {
      named.push({ name: cochair.name, photo: null });
    } else if (cochair.kind === "member") {
      const user = usersById.get(cochair.userId);
      const displayName = displayNameOf(user);
      if (displayName) named.push({ name: displayName, photo: photoUrlOf(user) });
      else if (user) unnamed += 1;
    }
  }
  return { named, others: named.length > 0 ? unnamed : 0 };
}

/** "and one other", for the co-chairs a listing can count but not name. */
export function othersPhrase(others: number): string {
  if (others === 0) return "";
  return `and ${numberInWords(others)} ${others === 1 ? "other" : "others"}`;
}
