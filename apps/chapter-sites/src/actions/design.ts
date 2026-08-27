import { ActionError, defineAction } from "astro:actions";
import { z } from "astro:schema";
import { bucket, db, requireChapterCapability } from "./_shared";
import { updateChapterDesign } from "../lib/db/chapters";
import { replaceChapterPhoto } from "../lib/r2/upload";
import {
  MAX_DOC_JSON_BYTES,
  parseRichTextDoc,
  parseRichTextJson,
  plainTextToRichTextDoc,
} from "../lib/richtext/schema";
import { richTextToPlainText } from "../lib/richtext/render";
import { BRAND_PALETTE } from "../theme/palette";
import { CHAPTER_TIMEZONE_IDS } from "../lib/time/timezones";

const ACCENT_KEYS = BRAND_PALETTE.map((c) => c.key) as [string, ...string[]];

/**
 * Whether the fallback textarea came back unchanged from what we rendered
 * into it.
 *
 * Newlines have to be normalized first: browsers serialize textarea contents
 * with CRLF line breaks, while the document we flattened into it uses LF. A
 * plain `===` therefore reports "edited" for every multi-line location, which
 * would defeat the point of this check entirely.
 */
function sameText(submitted: string, stored: string): boolean {
  const normalize = (v: string) => v.replace(/\r\n?/g, "\n").trim();
  return normalize(submitted) === normalize(stored);
}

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
    // Appended by the editor when it mounts. Its presence is the only
    // reliable way to tell "editor is running and the document is empty"
    // from "the editor never loaded" — an empty hidden field and an absent
    // one both arrive here as an empty string.
    richTextEditorActive: z
      .string()
      .nullish()
      .transform((v) => v === "1"),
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

    // `undefined` leaves the stored document untouched — see below for why
    // that matters more than it looks.
    let meetingLocationDoc: string | undefined;

    if (input.richTextEditorActive) {
      const parsed = parseRichTextJson(input.meetingLocationDoc);
      if (!parsed.ok) {
        throw new ActionError({
          code: "BAD_REQUEST",
          message: `Meeting location content was rejected: ${parsed.error}`,
        });
      }
      meetingLocationDoc = JSON.stringify(parsed.doc);
    } else {
      // No JS, or the editor script failed to load. The textarea was seeded
      // with a *flattened* rendering of the stored document, so writing it
      // back unconditionally would destroy every heading, list and link the
      // moment someone saves after changing only the accent colour. Only
      // take it when it differs from what we rendered into it.
      const stored = parseRichTextJson(chapter.meeting_location_doc);
      const storedText = stored.ok ? richTextToPlainText(stored.doc) : "";
      // Unchanged leaves meetingLocationDoc undefined, so the stored document
      // is left exactly as it is.
      if (!sameText(input.meetingLocationText, storedText)) {
        // Validate the converted document the same way the read path will.
        // Skipping this lets the write path accept content every reader then
        // rejects: the input cap counts characters while parseInline caps
        // text-node length, so a long enough paragraph would save cleanly and
        // afterwards render as nothing, with no error anywhere.
        const parsed = parseRichTextDoc(plainTextToRichTextDoc(input.meetingLocationText));
        if (!parsed.ok) {
          throw new ActionError({
            code: "BAD_REQUEST",
            message: `Meeting location content was rejected: ${parsed.error}`,
          });
        }
        meetingLocationDoc = JSON.stringify(parsed.doc);
      }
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
      // Always re-serialized from the parsed document above, never echoed
      // from the input; omitted entirely when the location wasn't edited.
      ...(meetingLocationDoc !== undefined ? { meetingLocationDoc } : {}),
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
