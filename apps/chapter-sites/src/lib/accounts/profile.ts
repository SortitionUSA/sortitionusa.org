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
export function displayNameOf(user: { display_name: string } | undefined): string | null {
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
 * How to label a member to a reader who may not be entitled to the address.
 *
 * `withEmail` is the caller's `chapter.emails.view` answer. The Design form is
 * reached with `chapter.content.edit`, which an editor holds, so labelling its
 * co-chair options with adminLabelFor handed every editor the address of
 * everyone holding any role in the chapter. Passing the capability in rather
 * than reading roles here keeps this a pure function of what the caller may
 * see, and keeps the check next to the authorized chapter it is scoped to.
 */
export function memberLabel(
  user: { email: string; display_name: string },
  opts: { withEmail: boolean },
): string {
  if (opts.withEmail) return adminLabelFor(user);
  return displayNameOf(user) ?? UNNAMED_MEMBER_LABEL;
}
