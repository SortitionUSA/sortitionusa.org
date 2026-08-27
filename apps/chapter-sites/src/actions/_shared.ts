import { env } from "cloudflare:workers";
import { ActionError, type ActionAPIContext } from "astro:actions";
import { can, isGlobalAdmin } from "../lib/rbac/authorize";
import type { Capability } from "../lib/rbac/capabilities";
import type { ChapterRow } from "../lib/db/types";

export function requireUser(context: ActionAPIContext) {
  if (!context.locals.user) {
    throw new ActionError({ code: "UNAUTHORIZED", message: "You must be logged in." });
  }
  return context.locals.user;
}

export function requireChapterCapability(context: ActionAPIContext, capability: Capability): ChapterRow {
  requireUser(context);
  const tenant = context.locals.tenant;
  if (tenant.kind !== "chapter") {
    throw new ActionError({
      code: "BAD_REQUEST",
      message: "This action is only available on a chapter site.",
    });
  }
  if (!can(context.locals.roles, capability, { chapterId: tenant.chapter.id })) {
    throw new ActionError({ code: "FORBIDDEN", message: "You don't have permission to do that." });
  }
  return tenant.chapter;
}

export function requireGlobalCapability(context: ActionAPIContext, capability: Capability): void {
  requireUser(context);
  if (!isGlobalAdmin(context.locals.roles) && !can(context.locals.roles, capability)) {
    throw new ActionError({ code: "FORBIDDEN", message: "Global admin access required." });
  }
}

export function db(_context: ActionAPIContext): D1Database {
  return env.DB;
}

export function bucket(_context: ActionAPIContext): R2Bucket {
  return env.CHAPTER_MEDIA;
}
