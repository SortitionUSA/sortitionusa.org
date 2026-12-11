import type { Role, UserRoleRow, UserRow } from "@sortitionusa/accounts/db/types";

/**
 * Local development's "view as": the role the testing banner's switcher
 * picked, so a developer can see a chapter as a visitor, a member, an editor
 * or an admin sees it without signing in as each. It replaces who is signed
 * in for the request, actions included, so what it shows is what that role
 * can do.
 *
 * Read only where `DEPLOYMENT` is "local" (wrangler.jsonc's top level, which
 * nothing deploys): anywhere else the cookie is ignored.
 */
export const DEV_VIEW_AS_COOKIE = "dev_view_as";

export const DEV_VIEWS = ["logged-out", "member", "editor", "admin"] as const;
export type DevView = (typeof DEV_VIEWS)[number];

/** Signs in whoever is viewing as a role while nobody is signed in. */
export const DEV_VIEWER_EMAIL = "dev-viewer@example.org";

export function readDevView(value: string | undefined): DevView | null {
  return DEV_VIEWS.find((view) => view === value) ?? null;
}

/**
 * Who a request is as `view` in `chapterId`: nobody, or `user` holding that
 * one role there and Sortition USA membership, and nothing else — no other
 * chapter's roles and no global admin, which would show more than the role.
 */
export function viewAs(
  view: DevView,
  user: UserRow | null,
  chapterId: string,
): { user: UserRow | null; roles: UserRoleRow[] } {
  if (view === "logged-out" || !user) return { user: null, roles: [] };
  const grant = (chapter_id: string | null, role: Role): UserRoleRow => ({
    id: `dev-view-${chapter_id ?? "national"}`,
    user_id: user.id,
    chapter_id,
    role,
    granted_by: null,
    created_at: user.created_at,
  });
  return { user, roles: [grant(null, "member"), grant(chapterId, view)] };
}
