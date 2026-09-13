import { ActionError } from "astro:actions";
import { z } from "astro:schema";
import { bucket, db, defineChapterUpdateAction } from "./_shared";
import { updateChapterDesign } from "../lib/db/chapters";
import { isChapterMember } from "../lib/db/roles";
import {
  COCHAIR_SLOTS,
  MAX_COCHAIR_NAME_LENGTH,
  MAX_GOAL_LENGTH,
  type ChapterCochair,
  type CochairSlot,
} from "../lib/chapters/cochairs";
import { designChanges } from "../lib/chapters/designChanges";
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
import { CHAPTER_STATE_CODES } from "../lib/map/states";
import { CHAPTER_LEVEL_KEYS } from "../lib/chapters/levels";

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

/**
 * One co-chair slot as three form fields: which form the slot takes, plus the
 * value for each form. Both values are always submitted — the radio decides
 * which one is read — so switching a slot back and forth doesn't lose what
 * was typed in the other half before the save.
 */
const cochairFields = () => ({
  kind: z.enum(["none", "member", "text"]).nullish().default("none"),
  userId: z
    .string()
    .max(100)
    .nullish()
    .transform((v) => v ?? ""),
  name: z
    .string()
    .max(MAX_COCHAIR_NAME_LENGTH)
    .nullish()
    .transform((v) => (v ?? "").trim()),
});

/**
 * The floor: being able to open the form at all.
 *
 * What each field of it needs is decided per field, against what the save
 * actually changes: `changes` below declares the mapping, and
 * defineChapterUpdateAction checks every capability it names before this
 * handler runs. Requiring the union here instead would mean an account
 * allowed to edit the description could not save one until it was also
 * trusted with the chapter's visibility, because the form posts every field
 * either way.
 *
 * A view capability is the right floor for a write because this form is the
 * only way to reach the action: a caller who may not open it is refused here,
 * before a diff is computed against a chapter's stored row, rather than
 * discovering field by field that they may change nothing.
 */
export const updateSettings = defineChapterUpdateAction("chapter.design.view", {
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
    // "" is a member of the enum — it is the "not on the map" option, not an
    // absent field — but a <select> whose chosen option has an empty value
    // still arrives as null, so nullish/transform is needed all the same.
    stateCode: z
      .enum(CHAPTER_STATE_CODES)
      .nullish()
      .transform((v) => v ?? ""),
    // Absent, not blank, is the meaningful case here: the Design form renders
    // this as a <select> only for a reader holding chapter.level.edit, and as
    // plain text for everyone else. Every option it can submit has a
    // non-empty value ('unassessed' is a real level, not ""), so a null here
    // means the control was never rendered — and `undefined` carries that
    // through to `changes`, which then leaves the column alone. A caller who
    // forges one anyway is not a problem: a forged value differs from what is
    // stored, so the diff asks for chapter.level.edit and refuses them.
    level: z
      .enum(CHAPTER_LEVEL_KEYS)
      .nullish()
      .transform((v) => v ?? undefined),
    goal: z
      .string()
      .max(MAX_GOAL_LENGTH)
      .nullish()
      .transform((v) => (v ?? "").trim()),
    // Flattened rather than nested: this is a plain form POST, and Astro's
    // FormData parsing has no notion of nested objects.
    cochair1Kind: cochairFields().kind,
    cochair1UserId: cochairFields().userId,
    cochair1Name: cochairFields().name,
    cochair2Kind: cochairFields().kind,
    cochair2UserId: cochairFields().userId,
    cochair2Name: cochairFields().name,
    photo: z.instanceof(File).optional(),
  }),
  /**
   * What this submission is asking the chapter to become, field by field,
   * each against the capability that changing it needs.
   *
   * Pure on purpose: defineChapterUpdateAction runs this to work out what the
   * save needs permission for, which is necessarily before it knows the
   * caller has it. Anything with an effect — checking a co-chair against the
   * roster, putting a photo in the bucket — belongs in the handler, on the
   * far side of the check.
   */
  changes: (input, chapter) => {
    // What each slot is being asked to become. Read out of the form only —
    // the ids are not checked against anything yet, because nothing has been
    // authorized yet and a lookup is a question about a real person.
    const slots = COCHAIR_SLOTS.reduce<Record<CochairSlot, ChapterCochair>>(
      (acc, slot) => {
        const kind = slot === 1 ? input.cochair1Kind : input.cochair2Kind;
        const userId = slot === 1 ? input.cochair1UserId : input.cochair2UserId;
        const name = slot === 1 ? input.cochair1Name : input.cochair2Name;

        if (kind === "member" && userId !== "") {
          acc[slot] = { kind: "member", userId };
        } else if (kind === "text" && name !== "") {
          acc[slot] = { kind: "text", name };
        } else {
          // Covers "none" as well as a form that chose a kind but left its
          // value blank: an empty slot is the honest reading of both, and the
          // db layer clears the other half either way.
          acc[slot] = { kind: "none" };
        }
        return acc;
      },
      { 1: { kind: "none" }, 2: { kind: "none" } },
    );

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

    return designChanges(chapter, {
      description: input.description,
      meetingLocationDoc,
      acceptingMembers: input.acceptingMembers,
      requiresApproval: input.requiresApproval,
      visibility: input.restrictToMembers ? "members_only" : "public",
      themeAccentKey: input.themeAccentKey,
      timezone: input.timezone,
      stateCode: input.stateCode,
      level: input.level,
      goal: input.goal,
      cochairs: slots,
      replacingPhoto: Boolean(input.photo && input.photo.size > 0),
    });
  },
  handler: async (input, context, chapter, update) => {
    const database = db(context);

    // A `member` slot is the only field on this form that names another
    // *person*, so the id is checked against this chapter's role grants
    // before it is stored — a forged id can at most name someone who already
    // holds a role here. Without this check a chapter admin could paste any
    // user id and publish that account as their co-chair.
    //
    // The check follows the write, which the pair moves as one: `update`
    // carries both slots or neither, so either slot moving re-checks both,
    // and a save that leaves the co-chairs alone checks nothing because it
    // stores nothing. The cost of that is a co-chair who has since lost their
    // role blocking the next save that touches the other slot; the id being
    // stored is checked at the moment it is stored, every time, which is the
    // half worth keeping.
    for (const slot of COCHAIR_SLOTS) {
      const cochair = update.cochairs?.[slot];
      if (cochair?.kind !== "member") continue;
      if (!(await isChapterMember(database, chapter.id, cochair.userId))) {
        throw new ActionError({
          code: "BAD_REQUEST",
          message: "A co-chair must be someone with a role in this chapter.",
        });
      }
    }

    // After the check, never before: an upload is a write to the bucket, and
    // a caller without chapter.photo.manage must not be able to spend one.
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

    // `update` is what the wrapper cleared, and the only thing written: build
    // an object out of `input` here instead and the per-field check has been
    // walked around. The photo key is the one addition, and it is the result
    // of the upload the `chapter.photo.manage` effect authorized — not a
    // field the form submitted.
    await updateChapterDesign(database, chapter.id, {
      ...update,
      ...(groupPhotoKey ? { groupPhotoKey } : {}),
    });

    return { success: true as const };
  },
});
