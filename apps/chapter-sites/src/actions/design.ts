import { defineAction } from "astro:actions";
import { z } from "astro:schema";
import { bucket, db, requireChapterCapability } from "./_shared";
import { updateChapterDesign } from "../lib/db/chapters";
import { replaceChapterPhoto } from "../lib/r2/upload";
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
    meetingLocationContent: z
      .string()
      .max(8000)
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

    let groupPhotoKey: string | undefined;
    if (input.photo && input.photo.size > 0) {
      groupPhotoKey = await replaceChapterPhoto(
        bucket(context),
        chapter.slug,
        input.photo,
        chapter.group_photo_key,
      );
    }

    await updateChapterDesign(database, chapter.id, {
      description: input.description,
      meetingLocationContent: input.meetingLocationContent,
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
