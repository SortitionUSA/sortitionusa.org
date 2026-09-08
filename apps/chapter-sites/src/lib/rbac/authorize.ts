import type { UserRoleRow } from "../db/types";
import {
  CHAPTER_ROLE_CAPABILITIES,
  GLOBAL_ROLE_CAPABILITIES,
  type Capability,
  type CapabilityRequirement,
} from "./capabilities";

export function isGlobalAdmin(roles: UserRoleRow[]): boolean {
  return roles.some((r) => r.chapter_id === null && r.role === "admin");
}

function holds(roles: UserRoleRow[], capability: Capability, opts: { chapterId?: string }): boolean {
  for (const r of roles) {
    if (r.chapter_id === null) {
      const globalCaps = GLOBAL_ROLE_CAPABILITIES[r.role] ?? [];
      if (globalCaps.includes(capability)) return true;
      continue;
    }
    if (opts.chapterId && r.chapter_id === opts.chapterId) {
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
 * alone. That is the same union `capabilitiesForChapter` returns.
 */
export function can(
  roles: UserRoleRow[],
  requirement: CapabilityRequirement,
  opts: { chapterId?: string } = {},
): boolean {
  if (isGlobalAdmin(roles)) return true;
  if (typeof requirement === "string") return holds(roles, requirement, opts);
  return requirement.every((capability) => holds(roles, capability, opts));
}

export function hasChapterAccess(roles: UserRoleRow[], chapterId: string): boolean {
  return isGlobalAdmin(roles) || roles.some((r) => r.chapter_id === chapterId);
}

export function capabilitiesForChapter(roles: UserRoleRow[], chapterId: string): Set<Capability> {
  const caps = new Set<Capability>();
  if (isGlobalAdmin(roles)) {
    for (const list of Object.values(CHAPTER_ROLE_CAPABILITIES)) {
      for (const c of list) caps.add(c);
    }
    return caps;
  }
  for (const r of roles) {
    if (r.chapter_id === chapterId) {
      for (const c of CHAPTER_ROLE_CAPABILITIES[r.role]) caps.add(c);
    }
  }
  return caps;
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
