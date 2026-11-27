import type { UserRoleRow } from "../db/types";
import {
  ADMIN_NAV_CAPABILITIES,
  CHAPTER_ROLE_CAPABILITIES,
  GLOBAL_ROLE_CAPABILITIES,
  type Capability,
  type CapabilityRequirement,
} from "./capabilities";

export function isGlobalAdmin(roles: UserRoleRow[]): boolean {
  return roles.some((r) => r.chapter_id === null && r.role === "admin");
}

/**
 * Which chapter-scoped grants a check is allowed to read.
 *
 * `chapterId` is the ordinary case: only grants on that chapter count. Leaving
 * it out is *not* a wildcard — it drops every chapter-scoped grant, which is
 * the safe reading for a question about a particular chapter that forgot to
 * name it, and several callers rely on it. Asking about no chapter in
 * particular is spelled `anyChapter`, so it can never happen by omission.
 */
interface Scope {
  chapterId?: string;
  anyChapter?: boolean;
}

function holds(roles: UserRoleRow[], capability: Capability, scope: Scope): boolean {
  for (const r of roles) {
    if (r.chapter_id === null) {
      const globalCaps = GLOBAL_ROLE_CAPABILITIES[r.role] ?? [];
      if (globalCaps.includes(capability)) return true;
      continue;
    }
    if (scope.anyChapter || (scope.chapterId && r.chapter_id === scope.chapterId)) {
      const chapterCaps = CHAPTER_ROLE_CAPABILITIES[r.role];
      if (chapterCaps.includes(capability)) return true;
    }
  }
  return false;
}

/**
 * Whether these roles satisfy a requirement — every capability in it, not any.
 *
 * "All" is the only safe reading: a request that does several things needs
 * permission for each of them, and a caller who may edit the description but
 * not the visibility must not be able to save a form that sets both. A caller
 * who genuinely may proceed on either of two grounds is two separate checks,
 * written out, so the alternative is visible at the call site.
 *
 * A requirement is spread across roles, not matched by one: the capabilities
 * come from every grant the user holds on the chapter, so someone who is an
 * editor and a coordinator here satisfies a requirement neither role covers
 * alone.
 *
 * Nobody is exempt, including the global admin: their grant carries every
 * chapter capability (see GLOBAL_ROLE_CAPABILITIES) and is scoped to no
 * chapter, so it answers here the way any other grant does.
 */
export function can(
  roles: UserRoleRow[],
  requirement: CapabilityRequirement,
  opts: { chapterId?: string } = {},
): boolean {
  if (typeof requirement === "string") return holds(roles, requirement, opts);
  return requirement.every((capability) => holds(roles, capability, opts));
}

/**
 * Whether these roles satisfy a requirement *somewhere* — through a grant on
 * any chapter, or through a global one.
 *
 * For the handful of things whose subject is the organization rather than one
 * chapter: today, the chapter map, which every chapter role can read because
 * belonging to some chapter is the whole of what it takes.
 *
 * It is a separate function rather than an option on `can` because the two
 * questions are genuinely different and the wrong one is easy to ask by
 * accident. `can` with no chapter id already means something — every
 * chapter-scoped grant is ignored — and that meaning is load-bearing: a
 * chapter page that forgot to pass its id refuses its own admins, which is the
 * failure you want. Widening that omission into "any chapter will do" would
 * turn every such slip into a silent cross-tenant pass. So the wide reading
 * has to be written out, and it is never what a chapter-scoped check gets by
 * default.
 *
 * "Anywhere" is about *where* the grant lives, not about what it opens. It
 * answers a question with no chapter in it, so nothing downstream may then use
 * it to read, write or render one chapter's data — a caller who needs that
 * asks `can` about that chapter.
 */
export function canAnywhere(roles: UserRoleRow[], requirement: CapabilityRequirement): boolean {
  if (typeof requirement === "string") return holds(roles, requirement, { anyChapter: true });
  return requirement.every((capability) => holds(roles, capability, { anyChapter: true }));
}

export function hasChapterAccess(roles: UserRoleRow[], chapterId: string): boolean {
  return isGlobalAdmin(roles) || roles.some((r) => r.chapter_id === chapterId);
}

export interface AuthLocals {
  user: { id: string; email: string } | null;
  roles: UserRoleRow[];
  /** Set by src/middleware.ts on every request. */
  tenant: { kind: "chapter"; chapter: { id: string } } | { kind: "global" } | { kind: "not_found" };
}

/**
 * Call at the top of a page/action's frontmatter. Returns a Response to
 * return immediately when the caller isn't authorized, or null when the
 * request may proceed.
 *
 * The chapter is resolved from `locals.tenant` by default, so chapter-scoped
 * pages don't have to thread the id through by hand — forgetting to would
 * silently drop every chapter-scoped role and 403 the chapter's own admins.
 */
export function requireCapability(
  locals: AuthLocals,
  requirement: CapabilityRequirement,
  opts: { chapterId?: string; loginPath?: string } = {},
): Response | null {
  if (!locals.user) {
    return new Response(null, { status: 302, headers: { Location: opts.loginPath ?? "/login" } });
  }
  const chapterId =
    opts.chapterId ?? (locals.tenant.kind === "chapter" ? locals.tenant.chapter.id : undefined);
  if (!can(locals.roles, requirement, { chapterId })) {
    return new Response("Forbidden", { status: 403 });
  }
  return null;
}

/**
 * The `canAnywhere` counterpart of requireCapability, for a page whose subject
 * is the organization rather than one chapter.
 *
 * It deliberately takes no chapter: a page that needs one is asking the other
 * question and should call requireCapability, which reads `locals.tenant`.
 */
export function requireCapabilityAnywhere(
  locals: AuthLocals,
  requirement: CapabilityRequirement,
  opts: { loginPath?: string } = {},
): Response | null {
  if (!locals.user) {
    return new Response(null, { status: 302, headers: { Location: opts.loginPath ?? "/login" } });
  }
  if (!canAnywhere(locals.roles, requirement)) {
    return new Response("Forbidden", { status: 403 });
  }
  return null;
}

/**
 * The admin sections of a chapter this caller may open.
 *
 * The one definition of "has an admin area here", so the sidebar, the /admin
 * index and the link in the public header can't disagree about who gets one —
 * a header offering a page that answers 403 is worse than no header.
 */
export function accessibleAdminNav(
  roles: UserRoleRow[],
  chapterId: string,
): (typeof ADMIN_NAV_CAPABILITIES)[number][] {
  return ADMIN_NAV_CAPABILITIES.filter((item) => can(roles, item.capability, { chapterId }));
}
