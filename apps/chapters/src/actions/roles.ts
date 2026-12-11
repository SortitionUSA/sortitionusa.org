import { ActionError } from "astro:actions";
import { z } from "astro:schema";
import {
  db,
  defineChapterAction,
  logoutScope,
  noticeScope,
  requireChapterCapability,
  requireUser,
} from "./_shared";
import {
  removeFromChapterEndingSessions,
  setPositionEndingSessions,
} from "@sortitionusa/accounts/oidc/backchannelLogout";
import { cochairUserIds, readCochair } from "@sortitionusa/accounts/chapters/cochairs";
import { updateChapterDesign } from "@sortitionusa/accounts/db/chapters";
import {
  CHAPTER_MEMBER_PAGE_SIZE,
  CHAPTER_POSITIONS,
  getChapterPositions,
  grantRole,
  isChapterMember,
} from "@sortitionusa/accounts/db/roles";
import { isGlobalAdmin } from "@sortitionusa/accounts/rbac/authorize";
import { findOrCreateUser } from "@sortitionusa/accounts/db/users";
import { approveMembershipRequest, denyMembershipRequest } from "@sortitionusa/accounts/db/membership";
import { tellChapterAdminsLater, tellOfGrantLater } from "@sortitionusa/accounts/accounts/chapterNotice";

// These are driven by plain <form method="POST"> in src/pages/members.astro;
// defineChapterAction pins `accept: "form"`.

/** Adds someone to the chapter by address. Chairs are chosen among its people, with setPositions. */
export const grant = defineChapterAction("chapter.roles.grant", {
  input: z.object({ email: z.email(), role: z.enum(["admin", "editor", "member"]) }),
  handler: async (input, context, chapter) => {
    const database = db(context);
    const target = await findOrCreateUser(database, input.email);
    // They hold one role here, so a second grant beside it is a change to
    // make where the first can be seen.
    if (await isChapterMember(database, chapter.id, target.id)) {
      throw new ActionError({
        code: "CONFLICT",
        message: "They're in this chapter already. Change their role in the list.",
      });
    }
    const by = requireUser(context);
    const { chapterGrant } = await grantRole(database, target.id, chapter.id, input.role, by.id);
    tellOfGrantLater(noticeScope(context), {
      chapterId: chapter.id,
      memberId: target.id,
      by,
      role: input.role,
      written: chapterGrant,
    });
    return { success: true as const };
  },
});

/**
 * Saves the Members page's roles: each of the chapter's people listed there
 * made a chair, an admin, an editor or a member, one role in place of whatever
 * they held. Only the rows whose role changed are written, chairs given up
 * before any taken, so swapping the two in one save finds a free seat. Each
 * change takes away as well as gives, so it needs both capabilities, and
 * `chapter.cochairs.assign` when either side of it is a chair. A refused
 * change stops the save there, and says whose it was.
 */
export const setPositions = defineChapterAction(["chapter.roles.grant", "chapter.roles.revoke"], {
  input: z.object({
    userId: z.array(z.string()).max(CHAPTER_MEMBER_PAGE_SIZE),
    position: z.array(z.enum(CHAPTER_POSITIONS)).max(CHAPTER_MEMBER_PAGE_SIZE),
  }),
  handler: async (input, context, chapter) => {
    const by = requireUser(context);
    if (input.userId.length !== input.position.length) {
      throw new ActionError({ code: "BAD_REQUEST", message: "Reload the page and try again." });
    }
    const now = await getChapterPositions(db(context), chapter.id, input.userId);
    const changes = input.userId
      .map((userId, index) => ({ userId, position: input.position[index]!, was: now.get(userId) }))
      .filter((change) => change.was && change.was !== change.position)
      .sort((a, b) => Number(a.position === "chair") - Number(b.position === "chair"));

    for (const { userId, position } of changes) {
      // A coordinator keeps the role they were given before it was retired, but nobody new gets it.
      if (position === "coordinator") {
        throw new ActionError({ code: "BAD_REQUEST", message: "Nobody can be made a coordinator now." });
      }
      if (position === "chair" || cochairUserIds(chapter).includes(userId)) {
        requireChapterCapability(context, "chapter.cochairs.assign");
      }
      const staysAdmin = position === "chair" || position === "admin";
      if (userId === by.id && !staysAdmin && !isGlobalAdmin(context.locals.roles)) {
        throw new ActionError({
          code: "FORBIDDEN",
          message: "You can't stop being an admin yourself. Another admin can do it.",
        });
      }
      const set = await setPositionEndingSessions(logoutScope(context), {
        userId,
        chapterId: chapter.id,
        position,
        grantedBy: by.id,
      });
      if (!set) {
        throw new ActionError({
          code: "CONFLICT",
          message:
            position === "chair"
              ? "A chapter has two chairs at most. Change one's role first."
              : "Someone listed is no longer in this chapter.",
        });
      }
      if (set.raised && position !== "member") {
        tellChapterAdminsLater(noticeScope(context), {
          chapterId: chapter.id,
          memberId: userId,
          change: { kind: "promoted", by, role: position },
        });
      }
    }
    return { success: true as const, changed: changes.length };
  },
});

/** Stops naming a chair who was typed in by name, with no account here to change the role of. */
export const removeNamedChair = defineChapterAction("chapter.cochairs.assign", {
  input: z.object({ slot: z.coerce.number().pipe(z.union([z.literal(1), z.literal(2)])) }),
  handler: async (input, context, chapter) => {
    if (readCochair(chapter, input.slot).kind === "text") {
      await updateChapterDesign(db(context), chapter.id, { cochairs: { [input.slot]: { kind: "none" } } });
    }
    return { success: true as const };
  },
});

/**
 * Takes someone out of the chapter: every role they hold in it, from the
 * Members page. Leaving a chapter isn't leaving Sortition USA, so their
 * national membership stays; ending that is the global admin's. Not your
 * own: an admin removing themselves can't come back to undo it.
 */
export const removeMember = defineChapterAction("chapter.roles.revoke", {
  input: z.object({ userId: z.string() }),
  handler: async (input, context, chapter) => {
    if (input.userId === requireUser(context).id) {
      throw new ActionError({
        code: "FORBIDDEN",
        message: "You can't remove yourself from the chapter. Another admin can.",
      });
    }
    await removeFromChapterEndingSessions(logoutScope(context), input.userId, chapter.id);
    return { success: true as const };
  },
});

// Settling a request is the floor; approving one does a second thing, and
// carries a second capability. An approval grants the applicant the `member`
// role, which is a role grant like any other — an account trusted to clear
// the queue but not to hand out roles may turn a request down, and may not
// admit anyone. Checked on the branch that grants rather than up front, so
// that "may deny" doesn't quietly require "may grant".
export const decideMembership = defineChapterAction("chapter.membership.requests.decide", {
  input: z.object({ requestId: z.string(), decision: z.enum(["approved", "denied"]) }),
  handler: async (input, context, chapter) => {
    const database = db(context);
    const user = requireUser(context);
    // Scoped to this chapter: without it, an admin of one chapter could
    // decide another chapter's pending request by guessing its id. An
    // approval grants in the same batch; a blocked applicant's is recorded as
    // a denial, and refused.
    if (input.decision === "approved") {
      requireChapterCapability(context, "chapter.roles.grant");
      const approved = await approveMembershipRequest(database, input.requestId, chapter.id, user.id);
      if (approved?.chapterGrant === "new-member") {
        tellChapterAdminsLater(noticeScope(context), {
          chapterId: chapter.id,
          memberId: approved.request.user_id,
          change: { kind: "approved", by: user },
        });
      }
    } else {
      await denyMembershipRequest(database, input.requestId, chapter.id, user.id);
    }
    return { success: true as const };
  },
});
