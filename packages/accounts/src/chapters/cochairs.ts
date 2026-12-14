import { displayNameOf } from "../accounts/profile";
import { photoUrlOf } from "../accounts/photos";
import { numberInWords } from "../words";
import type { UserRow } from "../db/types";

/**
 * A chapter names up to two co-chairs, each one of its people holding the
 * `chair` role (db/roles.ts' CHAPTER_POSITIONS, listChapterChairs). A chair
 * is shown by the public name on their account.
 */

/**
 * What to show for a chapter's co-chairs: their names in the order given,
 * each with their photo, and how many more there are that can't be named.
 *
 * A chair resolves to their public name (displayNameOf — their
 * `display_name`, or their leadership-page name) and to nothing else.
 * Falling back to their email would publish a member's address to anonymous
 * visitors as a side effect of an admin making them chair. Such a chair is
 * counted in `others` instead — "Dana Ruiz and one other" — but only beside a
 * name: with no name to hang it on, "one other" says nothing, and the chapter
 * reads as having named nobody.
 */
export interface CochairListing {
  named: { name: string; photo: string | null }[];
  others: number;
}

export function describeCochairs(chairs: readonly UserRow[]): CochairListing {
  const named: CochairListing["named"] = [];
  let unnamed = 0;
  for (const user of chairs) {
    const displayName = displayNameOf(user);
    if (displayName) named.push({ name: displayName, photo: photoUrlOf(user) });
    else unnamed += 1;
  }
  return { named, others: named.length > 0 ? unnamed : 0 };
}

/** "and one other", for the co-chairs a listing can count but not name. */
export function othersPhrase(others: number): string {
  if (others === 0) return "";
  return `and ${numberInWords(others)} ${others === 1 ? "other" : "others"}`;
}
