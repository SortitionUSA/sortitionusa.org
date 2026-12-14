import { z } from "astro:schema";
import { db, defineMemberAction } from "./_shared";
import { offerTeamRole, removeTeamRoleHolding, setVolunteering } from "@sortitionusa/accounts/db/teams";

/**
 * A member's own teams, from /members/volunteer: volunteering for a team, which anyone may do at
 * once, and offering to take one of its roles, which a global admin assigns or declines on
 * /admin/teams. Each writes only the signed-in member's own rows.
 */

export const volunteer = defineMemberAction({
  input: z.object({ team: z.string(), volunteering: z.coerce.boolean().optional().default(false) }),
  handler: async (input, context, user) => {
    await setVolunteering(db(context), user.id, input.team, input.volunteering);
    return { success: true as const };
  },
});

/** Offers to take a team role, or withdraws the offer, or steps down from a role held. */
export const offerRole = defineMemberAction({
  input: z.object({ roleId: z.string(), offering: z.coerce.boolean().optional().default(false) }),
  handler: async (input, context, user) => {
    const database = db(context);
    if (input.offering) await offerTeamRole(database, user.id, input.roleId);
    else await removeTeamRoleHolding(database, user.id, input.roleId);
    return { success: true as const };
  },
});
