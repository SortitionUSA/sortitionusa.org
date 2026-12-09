import { env } from "cloudflare:workers";
import { z } from "astro:schema";
import { db, defineUserAction, noticeScope } from "./_shared";
import { MAX_DISPLAY_NAME_LENGTH, cleanNamePart, fullName } from "@sortitionusa/accounts/accounts/profile";
import { setUserProfile } from "@sortitionusa/accounts/db/users";
import { joinAsMember, joinableChapter } from "@sortitionusa/accounts/accounts/join";
import { syncContactLater } from "@sortitionusa/accounts/squarespace/contacts";
import { tellChapterAdminsLater } from "@sortitionusa/accounts/accounts/newMemberNotice";

// Cleared fields arrive as null (Astro maps a blank form field to null), as on chapters' /account.
const namePart = z.string().nullish().transform(cleanNamePart);
const displayName = z
  .string()
  .max(MAX_DISPLAY_NAME_LENGTH)
  .nullish()
  .transform((v) => (v ?? "").trim());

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
    const { awaitingApproval, joinedChapter } = await joinAsMember(database, user.id, chapter);
    // Their mailing-list contact gets the names it was made without.
    syncContactLater(context.locals.cfContext, env, user.id);
    if (chapter && joinedChapter) {
      tellChapterAdminsLater(noticeScope(context), {
        chapterId: chapter.id,
        memberId: user.id,
        how: { kind: "joined" },
      });
    }
    return {
      joined: true as const,
      chapterId: chapter?.id ?? null,
      chapterSlug: chapter?.slug ?? null,
      awaitingApproval,
    };
  },
});
