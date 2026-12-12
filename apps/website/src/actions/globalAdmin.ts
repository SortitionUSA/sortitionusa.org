import { ActionError } from "astro:actions";
import { z } from "astro:schema";
import { db, defineGlobalAction, logoutScope, noticeScope } from "./_shared";
import { endSessionsLater, revokeRoleEndingSessions } from "@sortitionusa/accounts/oidc/backchannelLogout";
import { createChapter, getChapterBySlug, setChapterStatus } from "@sortitionusa/accounts/db/chapters";
import { applyChapterImport } from "@sortitionusa/accounts/chapters/chapterImport";
import { MAX_IMPORT_BYTES, parseChapterCsv } from "@sortitionusa/accounts/chapters/csvImport";
import { grantRole } from "@sortitionusa/accounts/db/roles";
import { revokeMembership as revokeNationalMembership } from "@sortitionusa/accounts/accounts/revoke";
import { liftBlock } from "@sortitionusa/accounts/db/revocations";
import { findOrCreateUser } from "@sortitionusa/accounts/db/users";
import { isReservedSlug } from "@sortitionusa/accounts/chapters/reservedSlugs";
import { tellOfGrantLater } from "@sortitionusa/accounts/accounts/chapterNotice";
import { ACCOUNTS_SUBDOMAIN } from "../lib/chapters";
import { MAX_TEAM_DESCRIPTION_LENGTH, setTeamDescription } from "@sortitionusa/accounts/db/teams";
import { parseSocialSubmission, saveSocials as storeSocials } from "../lib/socials";
import {
  MAX_RESOURCE_ROWS,
  parseResourceSubmission,
  saveResources as storeResources,
} from "../lib/resources";
import { SOCIAL_KINDS } from "@sortitionusa/astro/organization/socials";

const ROLE_ENUM = z.enum(["admin", "coordinator", "editor", "member"]);
const SLUG_PATTERN = /^[a-z][a-z0-9-]{1,30}$/;

// What a chapter may be called, shared by the two actions that set it so that
// adding a chapter and renaming one can't drift into different answers.
// Trimmed before the length check, not after: a name of nothing but spaces
// satisfies min(1) and then renders as a blank heading on the chapter's home
// page, a blank label on the map, and a blank subject line in its emails.
const DISPLAY_NAME = z.string().trim().min(1, "A chapter needs a name.").max(200);

export const addChapter = defineGlobalAction("global.chapters.create", {
  input: z.object({
    slug: z.string().regex(SLUG_PATTERN, "Lowercase letters, numbers, hyphens only."),
    displayName: DISPLAY_NAME,
  }),
  handler: async (input, context) => {
    if (isReservedSlug(input.slug, ACCOUNTS_SUBDOMAIN)) {
      throw new ActionError({ code: "BAD_REQUEST", message: "That subdomain is reserved." });
    }
    const database = db(context);
    const existing = await getChapterBySlug(database, input.slug);
    if (existing) {
      throw new ActionError({ code: "CONFLICT", message: "That subdomain is already in use." });
    }
    const chapter = await createChapter(database, { slug: input.slug, displayName: input.displayName });
    return { success: true as const, chapterId: chapter.id };
  },
});

export const importChapters = defineGlobalAction("global.chapters.import", {
  input: z.object({ file: z.instanceof(File) }),
  handler: async (input, context) => {
    if (input.file.size === 0) {
      throw new ActionError({ code: "BAD_REQUEST", message: "Choose a CSV file to upload." });
    }
    if (input.file.size > MAX_IMPORT_BYTES) {
      throw new ActionError({
        code: "BAD_REQUEST",
        message: "That file is too large to be the chapter sheet.",
      });
    }
    const parsed = parseChapterCsv(await input.file.text());
    if (!parsed.ok) {
      throw new ActionError({ code: "BAD_REQUEST", message: parsed.errors.join(" ") });
    }
    const applied = await applyChapterImport(db(context), parsed.chapters, ACCOUNTS_SUBDOMAIN);
    if (!applied.ok) {
      throw new ActionError({ code: "CONFLICT", message: applied.problems.join(" ") });
    }
    return {
      success: true as const,
      created: applied.created,
      updated: applied.updated,
      warnings: parsed.warnings,
    };
  },
});

export const reactivateChapter = defineGlobalAction("global.chapters.reactivate", {
  input: z.object({ chapterId: z.string() }),
  handler: async (input, context) => {
    await setChapterStatus(db(context), input.chapterId, "active");
    return { success: true as const };
  },
});

export const grantGlobalRole = defineGlobalAction("global.admins.grant", {
  input: z.object({ email: z.email() }),
  handler: async (input, context) => {
    const database = db(context);
    const target = await findOrCreateUser(database, input.email);
    await grantRole(database, target.id, null, "admin", context.locals.user!.id);
    return { success: true as const };
  },
});

export const revokeGlobalRole = defineGlobalAction("global.admins.revoke", {
  input: z.object({ userId: z.string() }),
  handler: async (input, context) => {
    // Revoking your own would lock you out of the page you'd need to undo it, and could leave
    // nobody holding it: it's for another global admin to do.
    if (input.userId === context.locals.user!.id) {
      throw new ActionError({
        code: "FORBIDDEN",
        message: "You can't revoke your own global admin. Another global admin can.",
      });
    }
    await revokeRoleEndingSessions(logoutScope(context), input.userId, null, "admin");
    return { success: true as const };
  },
});

export const grantChapterRole = defineGlobalAction("global.chapters.roles.grant", {
  input: z.object({ chapterId: z.string(), email: z.email(), role: ROLE_ENUM }),
  handler: async (input, context) => {
    const database = db(context);
    const target = await findOrCreateUser(database, input.email);
    const by = context.locals.user!;
    const { chapterGrant } = await grantRole(database, target.id, input.chapterId, input.role, by.id);
    tellOfGrantLater(noticeScope(context), {
      chapterId: input.chapterId,
      memberId: target.id,
      by,
      role: input.role,
      written: chapterGrant,
    });
    return { success: true as const };
  },
});

export const revokeChapterRole = defineGlobalAction("global.chapters.roles.revoke", {
  input: z.object({ chapterId: z.string(), userId: z.string(), role: ROLE_ENUM }),
  handler: async (input, context) => {
    await revokeRoleEndingSessions(logoutScope(context), input.userId, input.chapterId, input.role);
    return { success: true as const };
  },
});

/**
 * Ends someone's membership of Sortition USA, chapters and all, and blocks
 * their address; see revokeMembership in lib/accounts/revoke.
 */
export const revokeMembership = defineGlobalAction("global.members.revoke", {
  input: z.object({ userId: z.string() }),
  handler: async (input, context) => {
    endSessionsLater(
      logoutScope(context),
      await revokeNationalMembership(db(context), input.userId, context.locals.user!.id),
    );
    return { success: true as const };
  },
});

/** Lifts the block a revocation left, letting the address sign up again. */
export const unblockAddress = defineGlobalAction("global.members.unblock", {
  input: z.object({ revocationId: z.string() }),
  handler: async (input, context) => {
    await liftBlock(db(context), input.revocationId, context.locals.user!.id);
    return { success: true as const };
  },
});

/** What a volunteer team is for, as members see it on /account, from /admin/teams. */
export const describeTeam = defineGlobalAction("global.teams.describe", {
  input: z.object({
    team: z.string(),
    // Blank arrives as null, and clearing a description has to be allowed.
    description: z
      .string()
      .max(MAX_TEAM_DESCRIPTION_LENGTH)
      .nullish()
      .transform((v) => (v ?? "").trim()),
  }),
  handler: async (input, context) => {
    if (!(await setTeamDescription(db(context), input.team, input.description))) {
      throw new ActionError({ code: "NOT_FOUND", message: "That team no longer exists." });
    }
    return { success: true as const };
  },
});

// A form posts a blank field as null; a list of them is still a list of rows.
const ROW = z
  .string()
  .nullish()
  .transform((v) => v ?? "");

/** Where Sortition USA is elsewhere, from /admin/socials: every channel's row at once. */
export const saveSocials = defineGlobalAction("global.socials.edit", {
  input: z.object({
    kind: z.array(z.string()).max(SOCIAL_KINDS.length),
    href: z.array(ROW).max(SOCIAL_KINDS.length),
    action: z.array(ROW).max(SOCIAL_KINDS.length),
    about: z.array(ROW).max(SOCIAL_KINDS.length),
  }),
  handler: async (input, context) => {
    const parsed = parseSocialSubmission(input);
    if (!parsed.ok) throw new ActionError({ code: "BAD_REQUEST", message: parsed.error });
    await storeSocials(db(context), parsed.socials);
    return { success: true as const };
  },
});

/** The members' resources page's links, from /admin/resources: the whole list at once, in order. */
export const saveResources = defineGlobalAction("global.resources.edit", {
  input: z.object({
    section: z.array(ROW).max(MAX_RESOURCE_ROWS),
    title: z.array(ROW).max(MAX_RESOURCE_ROWS),
    url: z.array(ROW).max(MAX_RESOURCE_ROWS),
  }),
  handler: async (input, context) => {
    const parsed = parseResourceSubmission(input);
    if (!parsed.ok) throw new ActionError({ code: "BAD_REQUEST", message: parsed.error });
    await storeResources(db(context), parsed.resources);
    return { success: true as const };
  },
});
