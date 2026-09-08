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

/**
 * Shown for a member with no display name, to a reader who may not see the
 * address. Deliberately not a fallback to the email: see displayNameOf.
 */
export const UNNAMED_MEMBER_LABEL = "Member (no name set)";

/**
 * How to label a member in the co-chair picker, where the reader may not be
 * entitled to the address.
 *
 * The Design form is reached with `chapter.content.edit`, which an editor
 * holds, but a chapter's roster of addresses otherwise lives behind
 * `chapter.roles.grant` on /admin/roles. Labelling the options with
 * adminLabelFor would hand every editor the address of everyone holding any
 * role in the chapter, so the address is added only for a reader who could
 * already have read it there. Everyone else gets the account name, which is
 * what the form's own help text promises.
 */
export function memberPickerLabel(user: UserRow, opts: { withEmail: boolean }): string {
  if (opts.withEmail) return adminLabelFor(user);
  return displayNameOf(user) ?? UNNAMED_MEMBER_LABEL;
}
