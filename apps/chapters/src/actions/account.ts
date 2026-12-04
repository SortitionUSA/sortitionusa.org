import { env } from "cloudflare:workers";
import { z } from "astro:schema";
import { db, defineUserAction } from "./_shared";
import { MAX_DISPLAY_NAME_LENGTH, cleanNamePart, fullName } from "../lib/accounts/profile";
import { setUserProfile } from "../lib/db/users";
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
  }),
  handler: async (input, context, user) => {
    // `user.id` comes from the session, never from the form: this action has
    // no capability check precisely because it can only ever touch the caller
    // — see defineUserAction.
    await setUserProfile(db(context), user.id, input);
    // Echoed back because the page that renders next can't see it: this
    // middleware loaded `locals.user` before Astro's action middleware ran,
    // so the row in locals still holds the pre-save name.
    return {
      success: true as const,
      firstName: input.firstName,
      lastName: input.lastName,
      displayName: input.displayName,
    };
  },
});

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
