/**
 * The maximum length of a user's display name. Long enough for a full name
 * with a middle name or a suffix, short enough that it can't be used as a
 * free-text banner on any page that renders it.
 */
export const MAX_DISPLAY_NAME_LENGTH = 120;

/** The two names an account can be shown by, as every query reading accounts gives them. */
export interface PublicNames {
  display_name: string;
  person_name: string | null;
}

/**
 * The name to show for a user where an email address would be wrong: their
 * public name, or else, for someone on the leadership page, the name it shows
 * them by (people.user_id) — public already, so naming them by it tells
 * nobody anything new.
 *
 * Returns null rather than falling back to the email: the whole point of
 * storing a separate name is that the address stays out of anything a
 * visitor can see. Callers decide what absence means — the home page skips
 * the co-chair, the members' page says they have none.
 */
export function displayNameOf(user: PublicNames | undefined): string | null {
  const name = user?.display_name.trim() || user?.person_name?.trim();
  return name ? name : null;
}

/** The longest first or last name accepted, each. */
export const MAX_NAME_PART_LENGTH = 60;

export interface PersonName {
  firstName: string;
  lastName: string;
}

/**
 * A first or last name as a form sent it: trimmed, and cut to length rather
 * than refused, since the forms that send one cap it with `maxlength` already.
 */
export function cleanNamePart(value: unknown): string {
  // Cut by code point, so the cut can't split an emoji in half.
  const chars = Array.from((typeof value === "string" ? value : "").trim());
  return chars.slice(0, MAX_NAME_PART_LENGTH).join("").trim();
}

/** "First Last", either half alone, or "" for neither — what /join fills the public name with. */
export function fullName(first: string, last: string): string {
  return [first.trim(), last.trim()].filter(Boolean).join(" ");
}

/**
 * The name the wiki gives a person: their display name (displayNameOf) — the
 * public name they chose on /join or /account, or their leadership-page
 * name — or a neutral stand-in, never their email
 * address, since it signs their edits in the wiki's public history. The
 * wiki's LocalSettings.php falls back to the same stand-in for a name it
 * can't use.
 */
export function wikiNameOf(user: PublicNames & { id: string }): string {
  return displayNameOf(user) ?? `Member ${user.id.slice(0, 8)}`;
}

/**
 * How to label a user in an admin listing, where the reader is already
 * entitled to see the address and needs it to tell two people apart.
 */
export function adminLabelFor(user: PublicNames & { email: string }): string {
  const name = displayNameOf(user);
  return name ? `${name} (${user.email})` : user.email;
}

/**
 * Shown for a member with no display name, to a reader who may not see the
 * address. Deliberately not a fallback to the email: see displayNameOf. A
 * page sets it in italics, as a stand-in rather than somebody's name; an
 * option in a list can't, and shows it plain.
 */
export const UNNAMED_MEMBER_LABEL = "No name";

/**
 * How to label a member to a reader who may not be entitled to the address.
 *
 * `withEmail` is the caller's `chapter.emails.view` answer, passed in so that
 * the check stays next to the authorized chapter it is scoped to.
 */
export function memberLabel(user: PublicNames & { email: string }, opts: { withEmail: boolean }): string {
  if (opts.withEmail) return adminLabelFor(user);
  return displayNameOf(user) ?? UNNAMED_MEMBER_LABEL;
}

/**
 * The longest bio accepted: a few sentences, enough to say who someone is
 * beside their name on the leadership page, not an essay.
 */
export const MAX_BIO_LENGTH = 600;

/** A bio as a form sent it: trimmed, and cut to length by code point, as cleanNamePart cuts. */
export function cleanBio(value: unknown): string {
  const chars = Array.from((typeof value === "string" ? value : "").trim());
  return chars.slice(0, MAX_BIO_LENGTH).join("").trim();
}
