import { ActionError } from "astro:actions";
import { z } from "astro:schema";
import { db, defineGlobalAction, logoutScope, noticeScope } from "./_shared";
import { endSessionsLater, revokeRoleEndingSessions } from "@sortitionusa/accounts/oidc/backchannelLogout";
import {
  createChapter,
  getChapterBySlugAnyStatus,
  stateChapterTaken,
  setChapterStatus,
} from "@sortitionusa/accounts/db/chapters";
import { applyChapterImport } from "@sortitionusa/accounts/chapters/chapterImport";
import { MAX_IMPORT_BYTES, parseChapterCsv } from "@sortitionusa/accounts/chapters/csvImport";
import { grantRole } from "@sortitionusa/accounts/db/roles";
import { revokeMembership as revokeNationalMembership } from "@sortitionusa/accounts/accounts/revoke";
import { liftBlock } from "@sortitionusa/accounts/db/revocations";
import { findOrCreateUser } from "@sortitionusa/accounts/db/users";
import {
  CHAPTER_SLUG_PATTERN,
  isReservedSlug,
  locationSlugProblem,
} from "@sortitionusa/accounts/chapters/reservedSlugs";
import {
  CHAPTER_STATE_CODES,
  MAX_LOCALITY_LENGTH,
  stateTimezone,
} from "@sortitionusa/accounts/chapters/states";
import { tellOfGrantLater } from "@sortitionusa/accounts/accounts/chapterNotice";
import { ACCOUNTS_SUBDOMAIN } from "../lib/chapters";
import { MAX_TEAM_DESCRIPTION_LENGTH, setTeamDescription } from "@sortitionusa/accounts/db/teams";

const ROLE_ENUM = z.enum(["admin", "editor", "member"]);

// What a chapter may be called, shared by the two actions that set it so that
// adding a chapter and renaming one can't drift into different answers.
// Trimmed before the length check, not after: a name of nothing but spaces
// satisfies min(1) and then renders as a blank heading on the chapter's home
// page, a blank label on the map, and a blank subject line in its emails.
const DISPLAY_NAME = z.string().trim().min(1, "A chapter needs a name.").max(200);

export const addChapter = defineGlobalAction("global.chapters.create", {
  input: z.object({
    slug: z.string().regex(CHAPTER_SLUG_PATTERN, "Lowercase letters, numbers, hyphens only."),
    displayName: DISPLAY_NAME,
    // Where it is, as its settings' Location asks: a state chapter, or a local
    // one covering a place, which may not be on the map yet.
    scope: z.enum(["state", "local"]),
    stateCode: z
      .enum(CHAPTER_STATE_CODES)
      .nullish()
      .transform((v) => v ?? ""),
    locality: z
      .string()
      .max(MAX_LOCALITY_LENGTH)
      .nullish()
      .transform((v) => (v ?? "").trim()),
  }),
  handler: async (input, context) => {
    if (isReservedSlug(input.slug, ACCOUNTS_SUBDOMAIN)) {
      throw new ActionError({ code: "BAD_REQUEST", message: "That subdomain is reserved." });
    }
    const location = { scope: input.scope, stateCode: input.stateCode };
    const problem = locationSlugProblem(input.slug, location);
    if (problem) throw new ActionError({ code: "BAD_REQUEST", message: problem });
    const database = db(context);
    // Removed chapters too: their subdomain is still theirs, to reactivate.
    const existing = await getChapterBySlugAnyStatus(database, input.slug);
    if (existing) {
      throw new ActionError({
        code: "CONFLICT",
        message:
          existing.status === "removed"
            ? `That subdomain is ${existing.display_name}'s, which was removed. Reactivate it instead.`
            : "That subdomain is already in use.",
      });
    }
    const taken = input.scope === "state" ? await stateChapterTaken(database, input.stateCode) : null;
    if (taken) throw new ActionError({ code: "CONFLICT", message: taken });
    const chapter = await createChapter(database, {
      slug: input.slug,
      displayName: input.displayName,
      location: {
        ...location,
        locality: input.scope === "local" ? input.locality : "",
        timezone: input.stateCode ? stateTimezone(input.stateCode) : undefined,
      },
    });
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
    const applied = await applyChapterImport(logoutScope(context), parsed.chapters, {
      globalSubdomain: ACCOUNTS_SUBDOMAIN,
      grantedBy: context.locals.user!.id,
    });
    if (!applied.ok) {
      throw new ActionError({ code: "CONFLICT", message: applied.problems.join(" ") });
    }
    return {
      success: true as const,
      created: applied.created,
      updated: applied.updated,
      chairs: applied.chairs,
      warnings: [...parsed.warnings, ...applied.warnings],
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
