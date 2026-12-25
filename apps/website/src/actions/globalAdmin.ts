import { ActionError, type ActionAPIContext } from "astro:actions";
import { z } from "astro:schema";
import { db, defineGlobalAction, logoutScope, noticeScope } from "./_shared";
import {
  endSessionsLater,
  removeFromChapterEndingSessions,
  revokeRoleEndingSessions,
  setPositionEndingSessions,
} from "@sortitionusa/accounts/oidc/backchannelLogout";
import {
  createChapter,
  getChapterBySlugAnyStatus,
  publishChapter as makeChapterPublic,
  stateChapterTaken,
  setChapterStatus,
} from "@sortitionusa/accounts/db/chapters";
import { applyChapterImport } from "@sortitionusa/accounts/chapters/chapterImport";
import { MAX_IMPORT_BYTES, parseChapterCsv } from "@sortitionusa/accounts/chapters/csvImport";
import {
  contactsAsCsv,
  MAX_CONTACT_IMPORT_BYTES,
  parseContactCsv,
  type ImportedContact,
} from "@sortitionusa/accounts/accounts/contactCsv";
import { applyContactImport, planContactImport } from "@sortitionusa/accounts/accounts/contactImport";
import { CHAPTER_POSITIONS, getUserRoles, grantRole, listRolesOf } from "@sortitionusa/accounts/db/roles";
import { setTitlesStatements } from "@sortitionusa/accounts/db/titles";
import { isGlobalAdmin } from "@sortitionusa/accounts/rbac/authorize";
import type { CapabilityRequirement } from "@sortitionusa/accounts/rbac/capabilities";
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
import { tellChapterAdminsLater, tellOfGrantLater } from "@sortitionusa/accounts/accounts/chapterNotice";
import { ACCOUNTS_SUBDOMAIN } from "../lib/chapters";
import {
  addTeamRole as createTeamRole,
  assignTeamRole,
  createTeam,
  listTeamPeople,
  listTeamRoles,
  MAX_TEAM_DESCRIPTION_LENGTH,
  MAX_TEAM_NAME_LENGTH,
  MAX_TEAM_ROLE_HOLDERS,
  MAX_TEAM_ROLE_NAME_LENGTH,
  removeTeamRole as deleteTeamRole,
  removeTeamRoleHolding,
  setUserTeams,
  teamRoleTag,
  updateTeam,
  updateTeamRole,
} from "@sortitionusa/accounts/db/teams";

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
      published: false,
    });
    return { success: true as const, chapterId: chapter.id };
  },
});

/** An uploaded file's text, refused for no file, or for one larger than `max` with `tooLarge`. */
async function uploadedText(file: File, max: number, tooLarge: string): Promise<string> {
  if (file.size === 0)
    throw new ActionError({ code: "BAD_REQUEST", message: "Choose a CSV file to upload." });
  if (file.size > max) throw new ActionError({ code: "BAD_REQUEST", message: tooLarge });
  return file.text();
}

/**
 * What the chapter sheet's import asks for: importing, and the authority behind what the sheet
 * does — open chapters, set their level, place and links, and make chairs, which is granting a
 * role (packages/accounts' chapters/chapterImport.ts). A chapter it opens takes the sheet's clock
 * as part of being opened, as one added by hand does; a chair it names gets the names the sheet
 * gives them only where their account has none (fillUserNames).
 */
const CHAPTER_IMPORT = [
  "global.chapters.import",
  "global.chapters.create",
  "chapter.level.edit",
  "chapter.location.edit",
  "chapter.links.edit",
  "global.chapters.roles.grant",
  "chapter.cochairs.assign",
] as const satisfies CapabilityRequirement;

export const importChapters = defineGlobalAction(CHAPTER_IMPORT, {
  input: z.object({ file: z.instanceof(File) }),
  handler: async (input, context) => {
    const parsed = parseChapterCsv(
      await uploadedText(input.file, MAX_IMPORT_BYTES, "That file is too large to be the chapter sheet."),
    );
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

const CONTACTS_TOO_LARGE = "That file is too large to be a contacts export.";

/** The contacts a file or a confirmation holds, read by parseContactCsv's rules, or why not. */
function readContacts(text: string): { contacts: ImportedContact[]; warnings: string[] } {
  if (text.length > MAX_CONTACT_IMPORT_BYTES) {
    throw new ActionError({ code: "BAD_REQUEST", message: CONTACTS_TOO_LARGE });
  }
  const parsed = parseContactCsv(text);
  if (!parsed.ok) throw new ActionError({ code: "BAD_REQUEST", message: parsed.errors.join(" ") });
  return parsed;
}

/**
 * What importing Squarespace's contacts export would do, writing nothing. It
 * answers with the contacts too, as the smallest file that reads back into
 * them, for the confirmation to send to importContacts: so what is applied is
 * what was previewed, without uploading the export again.
 */
export const previewContacts = defineGlobalAction("global.members.import", {
  input: z.object({ file: z.instanceof(File) }),
  handler: async (input, context) => {
    const { contacts, warnings } = readContacts(
      await uploadedText(input.file, MAX_CONTACT_IMPORT_BYTES, CONTACTS_TOO_LARGE),
    );
    const plan = await planContactImport(db(context), contacts);
    return { success: true as const, plan, warnings, contacts: contactsAsCsv(contacts) };
  },
});

export const importContacts = defineGlobalAction("global.members.import", {
  input: z.object({ contacts: z.string() }),
  handler: async (input, context) => {
    const { contacts } = readContacts(input.contacts);
    const applied = await applyContactImport(db(context), contacts, context.locals.user!.id);
    return { success: true as const, ...applied };
  },
});

export const reactivateChapter = defineGlobalAction("global.chapters.reactivate", {
  input: z.object({ chapterId: z.string() }),
  handler: async (input, context) => {
    await setChapterStatus(db(context), input.chapterId, "active");
    return { success: true as const };
  },
});

export const publishChapter = defineGlobalAction("global.chapters.publish", {
  input: z.object({ chapterId: z.string() }),
  handler: async (input, context) => {
    await makeChapterPublic(db(context), input.chapterId);
    return { success: true as const };
  },
});

/** A global role granted by address, to an account made for it if there is none. */
async function grantGlobal(context: ActionAPIContext, email: string, role: "admin" | "librarian") {
  const database = db(context);
  const target = await findOrCreateUser(database, email);
  await grantRole(database, target.id, null, role, context.locals.user!.id);
  return { success: true as const };
}

export const grantGlobalRole = defineGlobalAction("global.admins.grant", {
  input: z.object({ email: z.email() }),
  handler: (input, context) => grantGlobal(context, input.email, "admin"),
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

// A librarian reviews the library's suggestions (/admin/library) and does nothing else, so naming
// one and taking it away are one capability, unlike global admin's.
export const grantLibrarian = defineGlobalAction("global.librarians.assign", {
  input: z.object({ email: z.email() }),
  handler: (input, context) => grantGlobal(context, input.email, "librarian"),
});

export const revokeLibrarian = defineGlobalAction("global.librarians.assign", {
  input: z.object({ userId: z.string() }),
  handler: async (input, context) => {
    await revokeRoleEndingSessions(logoutScope(context), input.userId, null, "librarian");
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

// -- Teams, from /admin/teams ------------------------------------------------

const TEAM_NAME = z.string().trim().min(1, "A team needs a name.").max(MAX_TEAM_NAME_LENGTH);
// Blank arrives as null, and clearing a description has to be allowed.
const TEAM_DESCRIPTION = z
  .string()
  .max(MAX_TEAM_DESCRIPTION_LENGTH)
  .nullish()
  .transform((v) => (v ?? "").trim());
const ROLE_NAME = z.string().trim().min(1, "A role needs a name.").max(MAX_TEAM_ROLE_NAME_LENGTH);
// Blank is no limit.
const MAX_HOLDERS = z
  .union([z.literal(""), z.coerce.number().int().min(1).max(MAX_TEAM_ROLE_HOLDERS)])
  .nullish()
  .transform((v) => (typeof v === "number" ? v : null));

export const addTeam = defineGlobalAction("global.teams.edit", {
  input: z.object({ name: TEAM_NAME, description: TEAM_DESCRIPTION }),
  handler: async (input, context) => {
    const teamId = await createTeam(db(context), input);
    return { success: true as const, teamId };
  },
});

/**
 * Saves a team from /admin/teams, all of it in one form: its name and what it is for, as members
 * read it on /members/volunteer; each role's name and limit, and the roles ticked to
 * remove; and a new role, if one is named. Only what changed is written. A refused change, such as
 * a limit below who holds the role, stops the save there and says why.
 */
export const saveTeam = defineGlobalAction("global.teams.edit", {
  input: z.object({
    team: z.string(),
    name: TEAM_NAME,
    description: TEAM_DESCRIPTION,
    roleId: z.array(z.string()).optional().default([]),
    // A lead's name is sent as it stands, and isn't changed.
    roleName: z.array(ROLE_NAME).optional().default([]),
    roleMax: z.array(MAX_HOLDERS).optional().default([]),
    removeRole: z.array(z.string()).optional().default([]),
    newRoleName: z
      .string()
      .max(MAX_TEAM_ROLE_NAME_LENGTH)
      .nullish()
      .transform((v) => (v ?? "").trim()),
    newRoleMax: MAX_HOLDERS,
  }),
  handler: async (input, context) => {
    if (input.roleId.length !== input.roleName.length || input.roleId.length !== input.roleMax.length) {
      throw new ActionError({ code: "BAD_REQUEST", message: "Reload the page and try again." });
    }
    const database = db(context);
    if (!(await updateTeam(database, input.team, input))) {
      throw new ActionError({ code: "NOT_FOUND", message: "That team no longer exists." });
    }
    const current = new Map(
      (await listTeamRoles(database))
        .filter((role) => role.team_id === input.team)
        .map((role) => [role.id, role]),
    );
    const removing = new Set(input.removeRole);
    for (const roleId of removing) {
      if (current.has(roleId)) await deleteTeamRole(database, roleId);
    }
    for (const [i, roleId] of input.roleId.entries()) {
      const role = current.get(roleId);
      const name = input.roleName[i]!;
      const maxHolders = input.roleMax[i]!;
      if (!role || removing.has(roleId) || (role.name === name && role.max_holders === maxHolders)) continue;
      await updateTeamRole(database, roleId, { name, maxHolders });
    }
    if (input.newRoleName) {
      await createTeamRole(database, input.team, { name: input.newRoleName, maxHolders: input.newRoleMax });
    }
    return { success: true as const, teamId: input.team };
  },
});

/** Gives someone a team role they offered to take, or takes it away or declines the offer. */
export const decideTeamRole = defineGlobalAction("global.teams.roles.assign", {
  input: z.object({
    team: z.string(),
    userId: z.string(),
    roleId: z.string(),
    decision: z.enum(["assign", "remove"]),
  }),
  handler: async (input, context) => {
    const database = db(context);
    if (input.decision === "remove") {
      await removeTeamRoleHolding(database, input.userId, input.roleId);
    } else if (
      !(await assignTeamRole(database, {
        userId: input.userId,
        roleId: input.roleId,
        assignedBy: context.locals.user!.id,
      }))
    ) {
      throw new ActionError({
        code: "CONFLICT",
        message: "As many people hold that role as it allows. Unassign someone, or raise its limit.",
      });
    }
    return { success: true as const, teamId: input.team };
  },
});

// -- One person's roles, from /admin/people ------------------------------------

/**
 * Saves one member's teams from the people page: the teams they volunteer for, and the team roles
 * they hold, each ticked one given them and each unticked one taken away. An offer left unticked
 * stays an offer, for the teams page to decide. A role already as full as its limit allows is
 * skipped and named, and the rest is saved.
 */
export const setMemberTeams = defineGlobalAction("global.teams.roles.assign", {
  input: z.object({
    userId: z.string(),
    volunteer: z.array(z.string()).optional().default([]),
    role: z.array(z.string()).optional().default([]),
  }),
  handler: async (input, context) => {
    const database = db(context);
    const [{ holdings }, roles] = await Promise.all([
      listTeamPeople(database, { viewer: "admin", userIds: [input.userId] }),
      listTeamRoles(database),
    ]);
    const held = new Set(holdings.filter((h) => h.assigned_at).map((h) => h.role_id));
    const wanted = new Set(input.role);
    await setUserTeams(database, input.userId, input.volunteer);
    await Promise.all(
      [...held]
        .filter((roleId) => !wanted.has(roleId))
        .map((roleId) => removeTeamRoleHolding(database, input.userId, roleId)),
    );
    const full: string[] = [];
    for (const roleId of wanted) {
      if (held.has(roleId)) continue;
      const given = await assignTeamRole(database, {
        userId: input.userId,
        roleId,
        assignedBy: context.locals.user!.id,
      });
      const role = roles.find((r) => r.id === roleId);
      if (!given && role) full.push(teamRoleTag(role.team_id, role.name));
    }
    if (full.length) {
      throw new ActionError({
        code: "CONFLICT",
        message: `Saved, except ${full.join(", ")}: as many people hold ${full.length === 1 ? "it" : "each"} as it allows.`,
      });
    }
    return { success: true as const };
  },
});

/** Where a member stands in a chapter, or `none` to take them out of it. */
const CHAPTER_CHOICE = z.enum([...CHAPTER_POSITIONS, "none"]);

/**
 * Saves one member's chapters from the people page: their position in each chapter they're in,
 * as chapters' own members page sets it, or none to take them out; and a chapter to add them to.
 */
export const setMemberChapters = defineGlobalAction(
  ["global.chapters.roles.grant", "global.chapters.roles.revoke", "chapter.cochairs.assign"],
  {
    input: z.object({
      userId: z.string(),
      chapterId: z.array(z.string()).optional().default([]),
      position: z.array(CHAPTER_CHOICE).optional().default([]),
      addChapterId: z
        .string()
        .nullish()
        .transform((v) => v || null),
      addPosition: z.enum(CHAPTER_POSITIONS).nullish(),
    }),
    handler: async (input, context) => {
      if (input.chapterId.length !== input.position.length) {
        throw new ActionError({ code: "BAD_REQUEST", message: "Reload the page and try again." });
      }
      const database = db(context);
      const by = context.locals.user!;
      const scope = logoutScope(context);
      const { positions } = await listRolesOf(database, [input.userId]);
      const now = new Map(positions.map((held) => [held.chapter_id, held]));
      const changes = input.chapterId
        .map((chapterId, i) => ({ chapterId, choice: input.position[i]!, was: now.get(chapterId) }))
        .filter((change) => change.was && change.was.position !== change.choice);

      for (const { chapterId, choice, was } of changes) {
        if (choice === "none") {
          await removeFromChapterEndingSessions(scope, input.userId, chapterId);
          continue;
        }
        const set = await setPositionEndingSessions(scope, {
          userId: input.userId,
          chapterId,
          position: choice,
          grantedBy: by.id,
        });
        if (!set) {
          throw new ActionError({ code: "CONFLICT", message: `They're no longer in ${was!.chapter_name}.` });
        }
        if (set.raised && choice !== "member") {
          tellChapterAdminsLater(noticeScope(context), {
            chapterId,
            memberId: input.userId,
            change: { kind: "promoted", by, role: choice },
          });
        }
      }

      if (input.addChapterId && input.addPosition) {
        if (now.has(input.addChapterId)) {
          throw new ActionError({ code: "CONFLICT", message: "They're in that chapter already." });
        }
        // One grant, of the position itself, so the chapter's admins hear what they were made.
        const role = input.addPosition;
        const { chapterGrant } = await grantRole(database, input.userId, input.addChapterId, role, by.id);
        tellOfGrantLater(noticeScope(context), {
          chapterId: input.addChapterId,
          memberId: input.userId,
          by,
          role,
          written: chapterGrant,
        });
      }
      return { success: true as const };
    },
  },
);

/**
 * Saves what a member is to Sortition USA itself, from the people page: whether they're a global
 * admin, and the titles they hold, each ticked one given them and each unticked one taken away.
 */
export const setMemberRoles = defineGlobalAction(
  ["global.admins.grant", "global.admins.revoke", "global.titles.assign"],
  {
    input: z.object({
      userId: z.string(),
      admin: z.coerce.boolean().optional().default(false),
      title: z.array(z.string()).optional().default([]),
    }),
    handler: async (input, context) => {
      const database = db(context);
      const by = context.locals.user!;
      const admin = isGlobalAdmin(await getUserRoles(database, input.userId));
      if (admin && !input.admin && input.userId === by.id) {
        throw new ActionError({
          code: "FORBIDDEN",
          message: "You can't revoke your own global admin. Another global admin can.",
        });
      }
      if (input.admin && !admin) await grantRole(database, input.userId, null, "admin", by.id);
      // Asked only of an admin, as it ends their wiki sessions too.
      if (admin && !input.admin) {
        await revokeRoleEndingSessions(logoutScope(context), input.userId, null, "admin");
      }
      await database.batch(
        setTitlesStatements(database, { userId: input.userId, titleIds: input.title, assignedBy: by.id }),
      );
      return { success: true as const };
    },
  },
);
