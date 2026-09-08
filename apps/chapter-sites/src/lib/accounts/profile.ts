import type { UserRow } from "../db/types";

/**
 * The maximum length of a user's display name. Long enough for a full name
 * with a middle name or a suffix, short enough that it can't be used as a
 * free-text banner on any page that renders it.
 */
export const MAX_DISPLAY_NAME_LENGTH = 120;

/**
 * The name to show for a user where an email address would be wrong.
 *
 * Returns null rather than falling back to the email: the whole point of
 * storing a separate name is that the address stays out of anything a
 * visitor can see. Callers decide what absence means — the home page skips
 * the co-chair, the Design form warns the admin.
 */
export function displayNameOf(user: UserRow | undefined): string | null {
  const name = user?.display_name.trim();
  return name ? name : null;
}

/**
 * How to label a user in an admin listing, where the reader is already
 * entitled to see the address and needs it to tell two people apart.
 */
export function adminLabelFor(user: { email: string; display_name: string }): string {
  const name = user.display_name.trim();
  return name ? `${name} (${user.email})` : user.email;
}
