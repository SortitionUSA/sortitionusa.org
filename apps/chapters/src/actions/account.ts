import { env } from "cloudflare:workers";
import { ActionError, type ActionAPIContext } from "astro:actions";
import { z } from "astro:schema";
import { db, defineUserAction, peopleMedia } from "./_shared";
import { MAX_DISPLAY_NAME_LENGTH, cleanNamePart, fullName } from "../lib/accounts/profile";
import { setUserPhotoKey, setUserProfile } from "../lib/db/users";
import { discardUserPhoto, storeUserPhoto } from "../lib/r2/upload";
import { joinAsMember, joinableChapter } from "../lib/accounts/join";
import { syncContactLater } from "../lib/squarespace/contacts";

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
    // Whether you're shown among your chapters' members on About. An unticked
    // checkbox and a form without one post the same nothing, so the form says
    // it asked (showOnAboutAsked) and only then does absent mean no — a page
    // loaded before the checkbox existed, saved after, mustn't opt anyone out.
    showOnAbout: z.coerce.boolean().optional().default(false),
    showOnAboutAsked: z.coerce.boolean().optional().default(false),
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
    };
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

/**
 * Becoming a member, from /join: the person's names, then national
 * membership and the chapter they signed up from, if it can still be joined.
 * First and last name are required; the public name, left blank, is made
 * from them — the page's script does the same as they type.
 */
export const becomeMember = defineUserAction({
  input: z.object({
    firstName: namePart,
    lastName: namePart,
    displayName,
    chapter: z
      .string()
      .nullish()
      .transform((v) => v ?? ""),
  }),
  handler: async (input, context, user) => {
    // Refused here rather than by the schema, so the page gets back what was
    // typed to show again: a blank name passes the browser's `required` as
    // spaces.
    const missing = !input.firstName
      ? "Enter your first name."
      : !input.lastName
        ? "Enter your last name."
        : null;
    if (missing) return { joined: false as const, message: missing, values: input };

    const database = db(context);
    const chapter = await joinableChapter(database, input.chapter);
    const name = { firstName: input.firstName, lastName: input.lastName };
    const displayName = (input.displayName || fullName(name.firstName, name.lastName)).slice(
      0,
      MAX_DISPLAY_NAME_LENGTH,
    );
    await setUserProfile(database, user.id, { ...name, displayName });
    const { awaitingApproval } = await joinAsMember(database, user.id, chapter);
    // Their mailing-list contact gets the names it was made without.
    syncContactLater(context.locals.cfContext, env, user.id);
    return {
      joined: true as const,
      chapterId: chapter?.id ?? null,
      chapterSlug: chapter?.slug ?? null,
      awaitingApproval,
    };
  },
});
