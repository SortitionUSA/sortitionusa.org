import { ActionError, type ActionAPIContext } from "astro:actions";
import { z } from "astro:schema";
import { db, defineUserAction, peopleMedia } from "./_shared";
import { MAX_DISPLAY_NAME_LENGTH, cleanBio, cleanNamePart } from "@sortitionusa/accounts/accounts/profile";
import {
  setUserNotifyChapterChanges,
  setUserPhotoKey,
  setUserProfile,
} from "@sortitionusa/accounts/db/users";
import { setUserTeams } from "@sortitionusa/accounts/db/teams";
import { discardUserPhoto, storeUserPhoto } from "../lib/r2/upload";

// Cleared fields arrive as null (Astro maps a blank form field to null), and
// clearing a name has to be allowed — otherwise the only way out of a name
// you regret is asking an admin to edit the database.
const namePart = z.string().nullish().transform(cleanNamePart);
const displayName = z
  .string()
  .max(MAX_DISPLAY_NAME_LENGTH)
  .nullish()
  .transform((v) => (v ?? "").trim());

// Driven by the plain <form method="POST"> in src/pages/account.astro;
// defineUserAction pins `accept: "form"`.

export const updateProfile = defineUserAction({
  input: z.object({
    firstName: namePart,
    lastName: namePart,
    displayName,
    // Whether you're shown in your chapters' lists of members. An unticked
    // checkbox and a form without one post the same nothing, so the form says
    // it asked (showOnAboutAsked) and only then does absent mean no — a page
    // loaded before the checkbox existed, saved after, mustn't opt anyone out.
    showOnAbout: z.coerce.boolean().optional().default(false),
    showOnAboutAsked: z.coerce.boolean().optional().default(false),
    // Absent from a form loaded before the field existed, which then keeps the stored bio.
    bio: z
      .string()
      .nullish()
      .transform((v) => (v === undefined ? undefined : cleanBio(v))),
  }),
  handler: async (input, context, user) => {
    const showOnAbout = input.showOnAboutAsked ? input.showOnAbout : undefined;
    // `user.id` comes from the session, never from the form: this action has
    // no capability check precisely because it can only ever touch the caller
    // — see defineUserAction.
    await setUserProfile(db(context), user.id, { ...input, showOnAbout });
    // Echoed back because the page that renders next can't see it: this
    // middleware loaded `locals.user` before Astro's action middleware ran,
    // so the row in locals still holds the pre-save name.
    return {
      success: true as const,
      firstName: input.firstName,
      lastName: input.lastName,
      displayName: input.displayName,
      showOnAbout,
      bio: input.bio,
    };
  },
});

/**
 * The volunteer teams you've offered to help on, from /account. Its own form, which always renders
 * every team's checkbox, so a team left unticked is one you're not on.
 */
export const updateTeams = defineUserAction({
  input: z.object({ team: z.array(z.string()).optional().default([]) }),
  handler: async (input, context, user) => {
    await setUserTeams(db(context), user.id, input.team);
    return { success: true as const, teams: input.team };
  },
});

/**
 * Whether you're emailed of changes to the people of chapters you administer
 * (chapterNotice.ts), from /account. Its own form, which always renders the
 * checkbox, so an unticked one is the answer no.
 */
export const updateNotifications = defineUserAction({
  input: z.object({ notifyChapterChanges: z.coerce.boolean().optional().default(false) }),
  handler: async (input, context, user) => {
    await setUserNotifyChapterChanges(db(context), user.id, input.notifyChapterChanges);
    return { success: true as const, notifyChapterChanges: input.notifyChapterChanges };
  },
});

/**
 * Your photo, from /account: stored under a fresh key and recorded, and only
 * then is the one it replaces discarded — after the response, since nobody
 * waits on it — so a failed write never leaves the account pointing at a
 * deleted photo.
 */
export const updatePhoto = defineUserAction({
  input: z.object({ photo: z.instanceof(File) }),
  handler: async (input, context, user) => {
    if (input.photo.size === 0) {
      throw new ActionError({ code: "BAD_REQUEST", message: "Choose a photo to upload." });
    }
    const stored = await storeUserPhoto(peopleMedia(context), input.photo);
    if (!stored.ok) throw new ActionError({ code: "BAD_REQUEST", message: stored.error });
    try {
      return await replacePhoto(context, user.id, stored.key);
    } catch (error) {
      // Unrecorded, it is nobody's photo, and would be served to anyone with its URL.
      await discardUserPhoto(peopleMedia(context), stored.key);
      throw error;
    }
  },
});

/** Removing your photo, from /account: your initials show instead. */
export const removePhoto = defineUserAction({
  input: z.object({}),
  handler: (_input, context, user) => replacePhoto(context, user.id, null),
});

/** Records the account's new photo key, discards the one it replaced, and answers what /account renders. */
async function replacePhoto(context: ActionAPIContext, userId: string, key: string | null) {
  const previous = await setUserPhotoKey(db(context), userId, key);
  context.locals.cfContext.waitUntil(discardUserPhoto(peopleMedia(context), previous));
  return { success: true as const, photo_key: key };
}
