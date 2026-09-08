import { z } from "astro:schema";
import { db, defineChapterAction, requireUser } from "./_shared";
import { grantRole, revokeRole } from "../lib/db/roles";
import { findOrCreateUser } from "../lib/db/users";
import { decideMembershipRequest } from "../lib/db/membership";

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
    await revokeRole(db(context), input.userId, chapter.id, input.role);
    return { success: true as const };
  },
});

// Approving a request does two things: it settles the request, and it grants
// the applicant the `member` role. Both are named, because the second is a
// role grant like any other — an account that may triage the queue but not
// hand out roles has no business admitting anyone. Denial takes the same pair
// rather than a lesser check: which way the decision goes is the caller's
// input, and deciding what a request is worth is one authority either way.
const DECIDE_MEMBERSHIP_CAPABILITIES = ["chapter.membership.requests.decide", "chapter.roles.grant"] as const;

export const decideMembership = defineChapterAction(DECIDE_MEMBERSHIP_CAPABILITIES, {
  input: z.object({ requestId: z.string(), decision: z.enum(["approved", "denied"]) }),
  handler: async (input, context, chapter) => {
    const database = db(context);
    const user = requireUser(context);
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
      await grantRole(database, request.user_id, chapter.id, "member", user.id);
    }
    return { success: true as const };
  },
});
