import { ActionError, type ActionAPIContext } from "astro:actions";
import { z } from "astro:schema";
import { env } from "cloudflare:workers";
import { MAX_DISPLAY_NAME_LENGTH, cleanBio, cleanNamePart } from "@sortitionusa/accounts/accounts/profile";
import { discardUserPhoto, storeUserPhoto } from "@sortitionusa/accounts/accounts/storePhoto";
import { VISIBILITIES } from "@sortitionusa/accounts/accounts/visibility";
import { offeredLeadership } from "@sortitionusa/accounts/db/leadership";
import {
  setUserNotifications,
  setUserPhotoKey,
  setUserPrivacy,
  setUserProfile,
} from "@sortitionusa/accounts/db/users";
import { readAbout, saveMemberSurvey } from "@sortitionusa/accounts/db/memberSurveys";
import { isGlobalAdmin } from "@sortitionusa/accounts/rbac/authorize";
import { db, defineUserAction } from "./_shared";

// What /account's forms do, each to the caller's own account: `user.id` is the session's, and
// no input names another.

// A cleared field arrives as null, and clearing a name has to be allowed: otherwise the only way
// out of a name you regret is asking an admin to edit the database.
const namePart = z.string().nullish().transform(cleanNamePart);
const visibility = z.enum(VISIBILITIES);

const checkbox = z.coerce.boolean().optional().default(false);

export const updateProfile = defineUserAction({
  input: z.object({
    firstName: namePart,
    lastName: namePart,
    displayName: z
      .string()
      .max(MAX_DISPLAY_NAME_LENGTH)
      .nullish()
      .transform((v) => (v ?? "").trim()),
    bio: z.string().nullish().transform(cleanBio),
  }),
  handler: async (input, context, user) => {
    await setUserProfile(db(context), user.id, {
      firstName: input.firstName,
      lastName: input.lastName,
      displayName: input.displayName,
      bio: input.bio,
    });
  },
});

/**
 * What you say about yourself, as /join's welcome first asked it. Read as the welcome reads it, so
 * one list decides what each answer may be.
 */
export const updateAbout = defineUserAction({
  input: z.instanceof(FormData),
  handler: (form, context, user) => saveMemberSurvey(db(context), user.id, readAbout(form)),
});

/**
 * Who sees your image, handle and bio, and whether you're among the about page's leadership. Its
 * form leaves the checkbox out only for someone with no place there who hasn't said yes, so an
 * absent one is the answer no, as it is unless all three are public (offeredLeadership), when the
 * form disables it. What else it takes to be there is asked when the page is read (packages/
 * accounts' db/leadership.ts), so the choice can be made before or after the rest.
 */
export const updatePrivacy = defineUserAction({
  input: z.object({
    photoVisibility: visibility,
    handleVisibility: visibility,
    bioVisibility: visibility,
    showOnLeadership: checkbox,
  }),
  handler: (input, context, user) =>
    setUserPrivacy(db(context), user.id, {
      photo: input.photoVisibility,
      handle: input.handleVisibility,
      bio: input.bioVisibility,
      showOnLeadership:
        input.showOnLeadership &&
        offeredLeadership([input.photoVisibility, input.handleVisibility, input.bioVisibility]),
    }),
});

/**
 * What you're emailed of: someone joining a chapter you administer or being given a role in it
 * (chapterNotice.ts), and, for a global admin, who alone is asked, an offer to take a team role
 * (teamNotice.ts). An unticked checkbox is absent, and the answer no.
 */
export const updateNotifications = defineUserAction({
  input: z.object({
    notifyJoined: checkbox,
    notifyGivenRole: checkbox,
    notifyTeamOffers: checkbox,
  }),
  handler: (input, context, user) =>
    setUserNotifications(db(context), user.id, {
      joined: input.notifyJoined,
      givenRole: input.notifyGivenRole,
      teamOffers: isGlobalAdmin(context.locals.roles) ? input.notifyTeamOffers : undefined,
    }),
});

/**
 * Your photo: stored under a fresh key and recorded, and only then is the one it replaces
 * discarded — after the response, since nobody waits on it — so a failed write never leaves the
 * account pointing at a deleted photo.
 */
export const updatePhoto = defineUserAction({
  input: z.object({ photo: z.instanceof(File) }),
  handler: async (input, context, user) => {
    if (input.photo.size === 0) {
      throw new ActionError({ code: "BAD_REQUEST", message: "Choose an image to upload." });
    }
    const stored = await storeUserPhoto(env.PEOPLE_MEDIA, input.photo);
    if (!stored.ok) throw new ActionError({ code: "BAD_REQUEST", message: stored.error });
    try {
      await replacePhoto(context, user.id, stored.key);
    } catch (error) {
      // Unrecorded, it is nobody's photo, and would be served to anyone with its URL.
      await discardUserPhoto(env.PEOPLE_MEDIA, stored.key);
      throw error;
    }
  },
});

/** Removing your photo. */
export const removePhoto = defineUserAction({
  input: z.object({}),
  handler: (_input, context, user) => replacePhoto(context, user.id, null),
});

/** Records the account's new photo key, and discards the one it replaced. */
async function replacePhoto(context: ActionAPIContext, userId: string, key: string | null): Promise<void> {
  const previous = await setUserPhotoKey(db(context), userId, key);
  context.locals.cfContext.waitUntil(discardUserPhoto(env.PEOPLE_MEDIA, previous));
}
