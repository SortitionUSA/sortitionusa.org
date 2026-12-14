import { displayNameOf } from "../accounts/profile";
import { photoUrlOf } from "../accounts/photos";
import { numberInWords } from "../words";
import type { ChapterRow, UserRow } from "../db/types";

/**
 * A chapter names up to two co-chairs, each one of its people: an admin
 * holding a slot (db/roles.ts' CHAPTER_POSITIONS). A slot holds an account,
 * never a name, so a chair is shown by the public name on their account.
 */
export const COCHAIR_SLOTS = [1, 2] as const;
export type CochairSlot = (typeof COCHAIR_SLOTS)[number];

/** The user ids a chapter's slots point at, in slot order, for a single batched lookup. */
export function cochairUserIds(chapter: ChapterRow): string[] {
  return [chapter.cochair_1_user_id, chapter.cochair_2_user_id].filter((id) => id !== null);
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
  for (const userId of cochairUserIds(chapter)) {
    const user = usersById.get(userId);
    const displayName = displayNameOf(user);
    if (displayName) named.push({ name: displayName, photo: photoUrlOf(user) });
    else if (user) unnamed += 1;
  }
  return { named, others: named.length > 0 ? unnamed : 0 };
}

/** "and one other", for the co-chairs a listing can count but not name. */
export function othersPhrase(others: number): string {
  if (others === 0) return "";
  return `and ${numberInWords(others)} ${others === 1 ? "other" : "others"}`;
}
