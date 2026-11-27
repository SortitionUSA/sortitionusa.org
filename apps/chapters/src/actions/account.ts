import { z } from "astro:schema";
import { db, defineUserAction } from "./_shared";
import { MAX_DISPLAY_NAME_LENGTH } from "../lib/accounts/profile";
import { setUserDisplayName } from "../lib/db/users";

// Driven by the plain <form method="POST"> in src/pages/account.astro;
// defineUserAction pins `accept: "form"`.

export const updateProfile = defineUserAction({
  input: z.object({
    // Cleared fields arrive as null (Astro maps a blank form field to null),
    // and clearing your name has to be allowed — otherwise the only way out
    // of a name you regret is asking an admin to edit the database.
    displayName: z
      .string()
      .max(MAX_DISPLAY_NAME_LENGTH)
      .nullish()
      .transform((v) => (v ?? "").trim()),
  }),
  handler: async (input, context, user) => {
    // `user.id` comes from the session, never from the form: this action has
    // no capability check precisely because it can only ever touch the caller
    // — see defineUserAction.
    await setUserDisplayName(db(context), user.id, input.displayName);
    // Echoed back because the page that renders next can't see it: this
    // middleware loaded `locals.user` before Astro's action middleware ran,
    // so the row in locals still holds the pre-save name.
    return { success: true as const, displayName: input.displayName };
  },
});
