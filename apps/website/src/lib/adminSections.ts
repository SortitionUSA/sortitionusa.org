import type { UserRoleRow } from "@sortitionusa/accounts/db/types";
import { can, isGlobalAdmin } from "@sortitionusa/accounts/rbac/authorize";

type Roles = UserRoleRow[];

/**
 * The admin's pages, in the sidebar's order, each with who may open it: the one statement of it,
 * which each page's guard reads (`opensAdmin`), the sidebar lists by and /admin opens one of. So
 * the sidebar can't offer a page that answers 403, or hide one someone may open — a librarian,
 * say, who may open only the library's review.
 */
export const ADMIN_SECTIONS = [
  { href: "/admin/metrics", label: "Metrics", opens: isGlobalAdmin },
  { href: "/admin/people", label: "People", opens: (roles: Roles) => can(roles, "global.members.view") },
  { href: "/admin/chapters", label: "Chapters", opens: isGlobalAdmin },
  { href: "/admin/roles", label: "Roles", opens: isGlobalAdmin },
  {
    href: "/admin/teams",
    label: "Teams",
    opens: (roles: Roles) => can(roles, "global.teams.edit") || can(roles, "global.teams.roles.assign"),
  },
  // A members' page, open to them all; it is a section for whoever may start one there.
  {
    href: "/members/selections",
    label: "Selections",
    opens: (roles: Roles) => can(roles, "global.selections.draft"),
  },
  { href: "/admin/donations", label: "Donations", opens: isGlobalAdmin },
  { href: "/admin/library", label: "Library", opens: (roles: Roles) => can(roles, "global.library.review") },
] as const;

export type AdminHref = (typeof ADMIN_SECTIONS)[number]["href"];

/** Whether these roles open the admin's page at `href`, for its guard: refuseUnless(Astro, opensAdmin(…)). */
export function opensAdmin(href: AdminHref): (roles: Roles) => boolean {
  return ADMIN_SECTIONS.find((section) => section.href === href)!.opens;
}

/** The admin's pages these roles may open. */
export function adminSectionsFor(roles: Roles) {
  return ADMIN_SECTIONS.filter((section) => section.opens(roles));
}
