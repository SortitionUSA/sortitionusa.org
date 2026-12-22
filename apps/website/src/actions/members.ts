import { ActionError } from "astro:actions";
import { z } from "astro:schema";
import { db, defineMemberAction, noticeScope } from "./_shared";
import { tellOfTeamOfferLater } from "@sortitionusa/accounts/accounts/teamNotice";
import { offerTeamRole, removeTeamRoleHolding, setVolunteering } from "@sortitionusa/accounts/db/teams";
import { setItemChecked } from "@sortitionusa/accounts/db/memberProgress";
import { CHECKLIST_LABELS } from "../lib/memberChecklist";

/**
 * A member's own teams, from /members/volunteer's checkboxes: volunteering for a team, which anyone
 * may do at once, and then offering to take one of its roles, which a global admin assigns or
 * declines on /admin/teams, and is emailed of. Each writes only the signed-in member's own rows.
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
    if (!input.offering) {
      await removeTeamRoleHolding(database, user.id, input.roleId);
    } else if (!(await offerTeamRole(database, user.id, input.roleId))) {
      throw new ActionError({
        code: "CONFLICT",
        message: "Volunteer for the team first, and take one of its roles at a time.",
      });
    } else {
      tellOfTeamOfferLater(
        { ...noticeScope(context), teamsUrl: new URL("/admin/teams", context.url).href },
        { userId: user.id, roleId: input.roleId },
      );
    }
    return { success: true as const };
  },
});

/**
 * Ticks off one of a member's first steps or chapter guide steps, or unticks it, from the members'
 * home and the chapter start guide (src/lib/memberChecklist.ts lists them). An id the site doesn't
 * list is refused, so nothing but those lists is stored.
 */
export const checkItem = defineMemberAction({
  input: z.object({ item: z.string(), checked: z.coerce.boolean().optional().default(false) }),
  handler: async (input, context, user) => {
    if (!CHECKLIST_LABELS.has(input.item)) {
      throw new ActionError({ code: "BAD_REQUEST", message: "That isn't on the checklist." });
    }
    await setItemChecked(db(context), user.id, input.item, input.checked);
    return { success: true as const };
  },
});
