import type { UserRoleRow, UserRow } from "../db/types";
import { isChapterAdminRole, isGlobalAdmin } from "../rbac/authorize";

/**
 * Who may see each thing a member shows of themselves — their photo, their
 * handle (`display_name`) and their bio — as they choose on the main
 * website's /account, one choice for each (migration 0042): everyone,
 * national members, or only the admins who administer them.
 *
 * It is applied where a query reads people (visiblePerson), not where a page
 * draws them, so a page is never handed what it mustn't show.
 */
export const VISIBILITIES = ["public", "members", "admins"] as const;
export type Visibility = (typeof VISIBILITIES)[number];

/** Who is reading, as far as visibility asks: each may see all the one before it may. */
export type Viewer = "visitor" | "member" | "admin";

/**
 * The reader these roles make, of `chapterId`'s people, or with none of national members.
 * An admin is told by role, not by a capability: one that came to be held more widely, such as
 * reading members' names, would otherwise show its holders everything kept to admins.
 */
export function viewerOf(roles: UserRoleRow[], chapterId?: string): Viewer {
  const administers =
    isGlobalAdmin(roles) ||
    (chapterId !== undefined &&
      roles.some((grant) => grant.chapter_id === chapterId && isChapterAdminRole(grant.role)));
  if (administers) return "admin";
  // Any role counts: whoever holds one is a national member (grantRole).
  return roles.length > 0 ? "member" : "visitor";
}

/** SQL for whether `viewer` may see what `column` governs; all literals. */
export function seenBy(
  viewer: Viewer,
  column: "photo_visibility" | "handle_visibility" | "bio_visibility",
): string {
  if (viewer === "admin") return "1";
  return viewer === "member" ? `users.${column} <> 'admins'` : `users.${column} = 'public'`;
}

/** What a page shown to others knows of a person: what they let its reader see, and nothing in place of the rest. */
export interface VisiblePerson extends Pick<UserRow, "display_name" | "person_name" | "photo_key"> {
  /** Whether the reader may not see their photo, if they have one: a Lotty Dot stands in for it. */
  photo_hidden: 0 | 1;
}

/** `person` as a page shows them to themselves, whatever they show others: `me` is the reader's own account. */
export function shownToSelf<T extends VisiblePerson>(person: T, me: UserRow): T {
  const { display_name, person_name, photo_key } = me;
  return { ...person, display_name, person_name, photo_key, photo_hidden: 0 };
}

/** VisiblePerson's SELECT list, for a query reading `users` with LINKED_PERSON (../db/users.ts). */
export function visiblePerson(viewer: Viewer): string {
  const handle = seenBy(viewer, "handle_visibility");
  const photo = seenBy(viewer, "photo_visibility");
  return `CASE WHEN ${handle} THEN users.display_name ELSE '' END AS display_name,
          CASE WHEN ${handle} THEN people.name END AS person_name,
          CASE WHEN ${photo} THEN users.photo_key END AS photo_key,
          NOT (${photo}) AS photo_hidden`;
}
