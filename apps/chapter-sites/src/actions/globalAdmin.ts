import { defineAction, ActionError } from "astro:actions";
import { z } from "astro:schema";
import { db, requireGlobalCapability } from "./_shared";
import { createChapter, getChapterBySlug, setChapterStatus } from "../lib/db/chapters";
import { grantRole, revokeRole } from "../lib/db/roles";
import { findOrCreateUser } from "../lib/db/users";

const ROLE_ENUM = z.enum(["admin", "coordinator", "editor", "member"]);
const SLUG_PATTERN = /^[a-z][a-z0-9-]{1,30}$/;

export const addChapter = defineAction({
  accept: "form",
  input: z.object({
    slug: z.string().regex(SLUG_PATTERN, "Lowercase letters, numbers, hyphens only."),
    displayName: z.string().min(1).max(200),
  }),
  handler: async (input, context) => {
    requireGlobalCapability(context, "global.chapters.manage");
    const database = db(context);
    const existing = await getChapterBySlug(database, input.slug);
    if (existing) {
      throw new ActionError({ code: "CONFLICT", message: "That subdomain is already in use." });
    }
    const chapter = await createChapter(database, { slug: input.slug, displayName: input.displayName });
    return { success: true as const, chapterId: chapter.id };
  },
});

export const removeChapter = defineAction({
  accept: "form",
  input: z.object({ chapterId: z.string() }),
  handler: async (input, context) => {
    requireGlobalCapability(context, "global.chapters.manage");
    await setChapterStatus(db(context), input.chapterId, "removed");
    return { success: true as const };
  },
});

export const reactivateChapter = defineAction({
  accept: "form",
  input: z.object({ chapterId: z.string() }),
  handler: async (input, context) => {
    requireGlobalCapability(context, "global.chapters.manage");
    await setChapterStatus(db(context), input.chapterId, "active");
    return { success: true as const };
  },
});

export const grantGlobalRole = defineAction({
  accept: "form",
  input: z.object({ email: z.email() }),
  handler: async (input, context) => {
    requireGlobalCapability(context, "global.roles.grant");
    const database = db(context);
    const target = await findOrCreateUser(database, input.email);
    await grantRole(database, target.id, null, "admin", context.locals.user!.id);
    return { success: true as const };
  },
});

export const revokeGlobalRole = defineAction({
  accept: "form",
  input: z.object({ userId: z.string() }),
  handler: async (input, context) => {
    requireGlobalCapability(context, "global.roles.grant");
    await revokeRole(db(context), input.userId, null, "admin");
    return { success: true as const };
  },
});

export const grantChapterRole = defineAction({
  accept: "form",
  input: z.object({ chapterId: z.string(), email: z.email(), role: ROLE_ENUM }),
  handler: async (input, context) => {
    requireGlobalCapability(context, "global.roles.grant");
    const database = db(context);
    const target = await findOrCreateUser(database, input.email);
    await grantRole(database, target.id, input.chapterId, input.role, context.locals.user!.id);
    return { success: true as const };
  },
});

export const revokeChapterRole = defineAction({
  accept: "form",
  input: z.object({ chapterId: z.string(), userId: z.string(), role: ROLE_ENUM }),
  handler: async (input, context) => {
    requireGlobalCapability(context, "global.roles.grant");
    await revokeRole(db(context), input.userId, input.chapterId, input.role);
    return { success: true as const };
  },
});
