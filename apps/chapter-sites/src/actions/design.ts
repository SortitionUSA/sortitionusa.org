import { ActionError, defineAction } from "astro:actions";
import { z } from "astro:schema";
import { bucket, db, requireChapterCapability } from "./_shared";
import { updateChapterDesign } from "../lib/db/chapters";
import { replaceChapterPhoto } from "../lib/r2/upload";
import { MAX_DOC_JSON_BYTES, parseRichTextJson, plainTextToRichTextDoc } from "../lib/richtext/schema";
import { BRAND_PALETTE } from "../theme/palette";
import { CHAPTER_TIMEZONE_IDS } from "../lib/time/timezones";

const ACCENT_KEYS = BRAND_PALETTE.map((c) => c.key) as [string, ...string[]];

export const updateSettings = defineAction({
  accept: "form",
  input: z.object({
    // An emptied textarea arrives as null (Astro maps a blank form field to
    // null unless the outermost validator is .optional()), so accept null
    // and normalize — otherwise clearing a field fails validation and the
    // whole save silently does nothing.
    description: z
      .string()
      .max(4000)
      .nullish()
      .transform((v) => v ?? ""),
    // Rich text arrives as a JSON document, not HTML. It is validated against
    // the allow-list in src/lib/richtext/schema.ts below and re-serialized
    // from the parsed result, so only recognized nodes are ever stored.
    meetingLocationDoc: z
      .string()
      .max(MAX_DOC_JSON_BYTES)
      .nullish()
      .transform((v) => v ?? ""),
    // No-JS fallback: the editor disables this field once it loads, so only
    // one of the two ever reaches us. Plain text is converted server-side,
    // which escapes any markup it happens to contain.
    meetingLocationText: z
      .string()
      .max(MAX_DOC_JSON_BYTES)
      .nullish()
      .transform((v) => v ?? ""),
    acceptingMembers: z.coerce.boolean().optional().default(false),
    requiresApproval: z.coerce.boolean().optional().default(false),
    restrictToMembers: z.coerce.boolean().optional().default(false),
    themeAccentKey: z.enum(ACCENT_KEYS),
    // The column has no CHECK constraint, so this enum is the whole of the
    // validation: an id ICU doesn't know throws a RangeError inside
    // Intl.DateTimeFormat, and every read of it happens during a page render.
    timezone: z.enum(CHAPTER_TIMEZONE_IDS),
    photo: z.instanceof(File).optional(),
  }),
  handler: async (input, context) => {
    const chapter = requireChapterCapability(context, "chapter.content.edit");
    const database = db(context);

    // Prefer the editor's document; fall back to plain text when JS is off.
    const parsedDoc = input.meetingLocationDoc.trim()
      ? parseRichTextJson(input.meetingLocationDoc)
      : ({ ok: true, doc: plainTextToRichTextDoc(input.meetingLocationText) } as const);
    if (!parsedDoc.ok) {
      throw new ActionError({
        code: "BAD_REQUEST",
        message: `Meeting location content was rejected: ${parsedDoc.error}`,
      });
    }

    let groupPhotoKey: string | undefined;
    if (input.photo && input.photo.size > 0) {
      const uploaded = await replaceChapterPhoto(
        bucket(context),
        chapter.slug,
        input.photo,
        chapter.group_photo_key,
      );
      if (!uploaded.ok) {
        throw new ActionError({ code: "BAD_REQUEST", message: uploaded.error });
      }
      groupPhotoKey = uploaded.key;
    }

    await updateChapterDesign(database, chapter.id, {
      description: input.description,
      // Re-serialize from the parsed document rather than echoing the input.
      meetingLocationDoc: JSON.stringify(parsedDoc.doc),
      acceptingMembers: input.acceptingMembers,
      requiresApproval: input.requiresApproval,
      visibility: input.restrictToMembers ? "members_only" : "public",
      themeAccentKey: input.themeAccentKey,
      timezone: input.timezone,
      ...(groupPhotoKey ? { groupPhotoKey } : {}),
    });

    return { success: true as const };
  },
});
