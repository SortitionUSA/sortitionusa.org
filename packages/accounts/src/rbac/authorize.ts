import type { Role, UserRoleRow } from "../db/types";
import {
  CHAPTER_ADMIN_CAPABILITIES,
  CHAPTER_ROLE_CAPABILITIES,
  GLOBAL_ADMIN_CAPABILITIES,
  GLOBAL_ROLE_CAPABILITIES,
  type Capability,
  type CapabilityRequirement,
} from "./capabilities";

/** The chapter roles that administer it: a chair is an admin the chapter names as one. */
export const CHAPTER_ADMIN_ROLES = ["chair", "admin"] as const satisfies readonly Role[];

export function isChapterAdminRole(role: Role): boolean {
  return (CHAPTER_ADMIN_ROLES as readonly Role[]).includes(role);
}

/** The chapters someone holds any role in, once each. */
export function chapterIdsOf(roles: UserRoleRow[]): string[] {
  return [...new Set(roles.flatMap((r) => (r.chapter_id === null ? [] : [r.chapter_id])))];
}

export function isGlobalAdmin(roles: UserRoleRow[]): boolean {
  return roles.some((r) => r.chapter_id === null && r.role === "admin");
}

/** Whether they belong to Sortition USA — which every chapter member does (grantRole). */
export function isNationalMember(roles: UserRoleRow[]): boolean {
  return roles.some((r) => r.chapter_id === null && r.role === "member");
}

/** Whether any of the website's admin is theirs, for the account menu's link to it. */
export function opensGlobalAdmin(roles: UserRoleRow[]): boolean {
  return GLOBAL_ADMIN_CAPABILITIES.some((capability) => can(roles, capability));
}

/**
 * Which chapter-scoped grants a check is allowed to read.
 *
 * Only grants on `chapterId` count. Leaving it out is *not* a wildcard — it
 * drops every chapter-scoped grant, which is the safe reading for a question
 * about a particular chapter that forgot to name it, and several callers rely
 * on it.
 */
interface Scope {
  chapterId?: string;
}

function holds(roles: UserRoleRow[], capability: Capability, scope: Scope): boolean {
  for (const r of roles) {
    if (r.chapter_id === null) {
      const globalCaps = GLOBAL_ROLE_CAPABILITIES[r.role] ?? [];
      if (globalCaps.includes(capability)) return true;
      continue;
    }
    if (scope.chapterId && r.chapter_id === scope.chapterId) {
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
 * not who may join must not be able to save a form that sets both. A caller
 * who genuinely may proceed on either of two grounds is two separate checks,
 * written out, so the alternative is visible at the call site.
 *
 * A requirement is met by the user's grants together, not by one of them:
 * the capabilities are those of every grant that applies to the chapter, its
 * own and any global one.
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

export function hasChapterAccess(roles: UserRoleRow[], chapterId: string): boolean {
  return isGlobalAdmin(roles) || roles.some((r) => r.chapter_id === chapterId);
}

/** Whether a chapter's public pages are this reader's to see: anyone's, once it is published. */
export function canSeeChapter(roles: UserRoleRow[], chapter: { id: string; published: 0 | 1 }): boolean {
  return chapter.published === 1 || hasChapterAccess(roles, chapter.id);
}

export interface AuthLocals {
  user: { id: string; email: string } | null;
  roles: UserRoleRow[];
  /** Set by apps/chapters' src/middleware.ts on every request. */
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
 * Whether the caller has an admin page on this chapter.
 *
 * The one definition of it, so the page and the link in the chapter's header
 * can't disagree about who gets one — a header offering a page that answers
 * 403 is worse than no header.
 */
export function hasChapterAdmin(roles: UserRoleRow[], chapterId: string): boolean {
  return CHAPTER_ADMIN_CAPABILITIES.some((capability) => can(roles, capability, { chapterId }));
}
