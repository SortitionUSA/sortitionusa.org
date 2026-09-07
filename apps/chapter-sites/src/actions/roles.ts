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

export const revoke = defineChapterAction("chapter.roles.grant", {
  input: z.object({ userId: z.string(), role: ROLE_ENUM }),
  handler: async (input, context, chapter) => {
    await revokeRole(db(context), input.userId, chapter.id, input.role);
    return { success: true as const };
  },
});

export const decideMembership = defineChapterAction("chapter.roles.grant", {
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
