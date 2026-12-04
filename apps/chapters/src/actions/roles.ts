import { z } from "astro:schema";
import { db, defineChapterAction, logoutScope, requireChapterCapability, requireUser } from "./_shared";
import { revokeRoleEndingSessions } from "../lib/oidc/backchannelLogout";
import { grantRole } from "../lib/db/roles";
import { findOrCreateUser } from "../lib/db/users";
import { decideMembershipRequest, denyRefusedApproval } from "../lib/db/membership";
import { BlockedEmailError } from "../lib/accounts/blocks";

const ROLE_ENUM = z.enum(["admin", "coordinator", "editor", "member"]);

// These are driven by plain <form method="POST"> in
// src/pages/admin/roles.astro; defineChapterAction pins `accept: "form"`.

export const grant = defineChapterAction("chapter.roles.grant", {
  input: z.object({ email: z.email(), role: ROLE_ENUM }),
  handler: async (input, context, chapter) => {
    const database = db(context);
    const target = await findOrCreateUser(database, input.email);
    await grantRole(database, target.id, chapter.id, input.role, context.locals.user!.id);
    return { success: true as const };
  },
});

export const revoke = defineChapterAction("chapter.roles.revoke", {
  input: z.object({ userId: z.string(), role: ROLE_ENUM }),
  handler: async (input, context, chapter) => {
    await revokeRoleEndingSessions(logoutScope(context), input.userId, chapter.id, input.role);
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
    if (input.decision === "approved") {
      requireChapterCapability(context, "chapter.roles.grant");
    }
    // Scoped to this chapter: without it, an admin of one chapter could
    // decide another chapter's pending request by guessing its id.
    const request = await decideMembershipRequest(
      database,
      input.requestId,
      chapter.id,
      input.decision,
      user.id,
    );
    if (request && input.decision === "approved") {
      try {
        await grantRole(database, request.user_id, chapter.id, "member", user.id);
      } catch (error) {
        if (error instanceof BlockedEmailError) await denyRefusedApproval(database, request.id);
        throw error;
      }
    }
    return { success: true as const };
  },
});
