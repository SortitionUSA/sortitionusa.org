import { ActionError } from "astro:actions";
import { z } from "astro:schema";
import { bucket, db, defineChapterAction, defineChapterUpdateAction } from "./_shared";
import { setChapterStatus, stateChapterTaken, updateChapterDesign } from "@sortitionusa/accounts/db/chapters";
import {
  CHAPTER_LINK_KINDS,
  MAX_LINK_LABEL_LENGTH,
  MAX_LINK_URL_LENGTH,
  normalizeLinkUrl,
  parseChapterLinkSubmission,
  type ChapterLinkKind,
  type ChapterLinkSubmission,
} from "@sortitionusa/accounts/chapters/links";
import {
  parseRichText,
  richTextLength,
  richTextToPlainText,
  serializeRichText,
  submittedRichText,
} from "@sortitionusa/astro/richtext/document";
import { MAX_MEMBERSHIP_LENGTH } from "@sortitionusa/accounts/chapters/membershipText";
import { parseResourceSubmission } from "@sortitionusa/accounts/chapters/resources";
import {
  CHAPTER_STATE_CODES,
  MAX_LOCALITY_LENGTH,
  stateTimezone,
} from "@sortitionusa/accounts/chapters/states";
import { CHAPTER_LEVEL_KEYS } from "@sortitionusa/accounts/chapters/levels";
import { relocationProblem } from "@sortitionusa/accounts/chapters/reservedSlugs";
import { designChanges } from "../lib/chapters/designChanges";
import { isChapterAddress } from "../lib/chapters/address";
import { storeChapterFavicon, storeChapterLogo } from "../lib/r2/upload";
import { BRAND_PALETTE } from "../theme/palette";
import { CHAPTER_TIMEZONE_IDS } from "../lib/time/timezones";

/*
 * The admin page's sections, each a form and an action of its own, so saving
 * one can't write over what someone else changed in another.
 *
 * `chapter.design.view` is the floor for each: being able to open the form at
 * all. What each field needs is decided per field, against what the save
 * actually changes (designChanges, checked by defineChapterUpdateAction).
 */

const ACCENT_KEYS = BRAND_PALETTE.map((c) => c.key) as [string, ...string[]];

/** A text field, where a blank one arrives as null and means "". */
const text = (max: number) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((v) => (v ?? "").trim());

/**
 * A <RichTextArea>, as it is stored: a document from the editor, or plain text
 * from a browser running no script. Its limit counts the words alone.
 */
const richText = (max: number) =>
  z
    .string()
    .nullish()
    .transform((value, context) => {
      const parsed = parseRichText(value ?? "");
      if (parsed.ok && richTextLength(parsed.doc) <= max) {
        return value?.startsWith("{") ? serializeRichText(parsed.doc) : richTextToPlainText(parsed.doc);
      }
      context.addIssue({
        code: "custom",
        message: parsed.ok ? `must be ${max} characters at most` : parsed.error,
      });
      return z.NEVER;
    });

/**
 * A control only some readers are shown: absent, it leaves what is stored
 * alone. A value forged into it differs from what is stored, so the diff asks
 * for the capability that would have shown it.
 */
const offered = <T extends [string, ...string[]]>(values: T) =>
  z
    .enum(values)
    .nullish()
    .transform((v) => v ?? undefined);

export const saveBasics = defineChapterUpdateAction("chapter.design.view", {
  input: z.object({
    displayName: z
      .string()
      .trim()
      .max(200)
      .nullish()
      .transform((v) => v ?? undefined),
    logo: z.instanceof(File).optional(),
    removeLogo: z.coerce.boolean().optional().default(false),
    favicon: z.instanceof(File).optional(),
    removeFavicon: z.coerce.boolean().optional().default(false),
    level: offered(CHAPTER_LEVEL_KEYS),
    website: text(MAX_LINK_URL_LENGTH),
    // Present only with the location fields, whose own blanks are answers: ""
    // for a state is "not on the map".
    scope: offered(["state", "local"]),
    stateCode: z
      .enum(CHAPTER_STATE_CODES)
      .nullish()
      .transform((v) => v ?? ""),
    locality: text(MAX_LOCALITY_LENGTH),
  }),
  changes: (input, chapter) => {
    const website = input.website === "" ? "" : normalizeLinkUrl(input.website);
    if (website === null) {
      throw new ActionError({
        code: "BAD_REQUEST",
        message: "The website must be a web address starting with https://.",
      });
    }
    const location = input.scope
      ? {
          scope: input.scope as "state" | "local",
          stateCode: input.stateCode,
          locality: input.scope === "local" ? input.locality : "",
        }
      : undefined;
    if (location?.scope === "state" && !location.stateCode) {
      throw new ActionError({ code: "BAD_REQUEST", message: "A state chapter needs a state." });
    }
    // The subdomain can't change, so it decides what the chapter can become.
    const relocating =
      location && (location.scope !== chapter.scope || location.stateCode !== chapter.state_code);
    const relocation = relocating ? relocationProblem(chapter.slug, location) : null;
    if (relocation) throw new ActionError({ code: "BAD_REQUEST", message: relocation });
    // A chapter still on its old state's clock takes its new one's; one whose
    // admins chose a clock keeps it.
    const moved = location && location.stateCode !== chapter.state_code;
    const timezone =
      moved && chapter.timezone === stateTimezone(chapter.state_code)
        ? stateTimezone(location.stateCode)
        : undefined;
    return designChanges(chapter, {
      displayName: input.displayName || undefined,
      website,
      level: input.level,
      ...location,
      timezone,
      changingImages:
        input.removeLogo || input.removeFavicon || Boolean(input.logo?.size) || Boolean(input.favicon?.size),
    });
  },
  handler: async (input, context, chapter, update) => {
    const database = db(context);
    const stateCode = update.stateCode ?? chapter.state_code;
    if ((update.scope ?? chapter.scope) === "state" && (update.scope || update.stateCode)) {
      const taken = await stateChapterTaken(database, stateCode, chapter.id);
      if (taken) throw new ActionError({ code: "CONFLICT", message: taken });
    }

    // After the check, never before: an upload is a write to the bucket. The
    // keys are the only things written that the form didn't submit.
    const media = bucket(context);
    const stored: string[] = [];
    const store = async (
      save: typeof storeChapterLogo,
      file: File | undefined,
      remove: boolean,
    ): Promise<string | null | undefined> => {
      if (!file?.size) return remove ? null : undefined;
      const result = await save(media, chapter.slug, file);
      if (!result.ok) {
        // The save is refused whole, so an image already stored by it goes too.
        await Promise.all(stored.map((key) => media.delete(key)));
        throw new ActionError({ code: "BAD_REQUEST", message: result.error });
      }
      stored.push(result.key);
      return result.key;
    };
    const logoKey = await store(storeChapterLogo, input.logo, input.removeLogo);
    const faviconKey = await store(storeChapterFavicon, input.favicon, input.removeFavicon);
    await updateChapterDesign(database, chapter.id, { ...update, logoKey, faviconKey });
    // Last, so a failed write leaves the chapter with images that still exist.
    if (logoKey !== undefined && chapter.logo_key) await media.delete(chapter.logo_key);
    if (faviconKey !== undefined && chapter.favicon_key) await media.delete(chapter.favicon_key);
    return { success: true as const };
  },
});

export const saveDetails = defineChapterUpdateAction("chapter.design.view", {
  input: z.object({ description: richText(4000), membership: richText(MAX_MEMBERSHIP_LENGTH) }),
  changes: ({ description, membership }, chapter) =>
    designChanges(chapter, {
      description: submittedRichText(description, chapter.description),
      membership: submittedRichText(membership, chapter.membership),
    }),
  handler: async (_input, context, chapter, update) => {
    await updateChapterDesign(db(context), chapter.id, update);
    return { success: true as const };
  },
});

const linkMembersOnlyField = () => z.coerce.boolean().optional().default(false);

type LinkFieldShape = {
  [K in ChapterLinkKind as `link_${K}_url`]: ReturnType<typeof text>;
} & {
  [K in ChapterLinkKind as `link_${K}_members_only`]: ReturnType<typeof linkMembersOnlyField>;
};

/**
 * Every link kind's fields, flattened because Astro's form parsing has no
 * notion of nested objects: `link_<kind>_url` and `link_<kind>_members_only`,
 * plus `link_custom_label` for the one kind that names itself. The URL is
 * only length-checked here; whether it is one we will render is
 * parseChapterLinkSubmission's call.
 */
const linkFields = Object.fromEntries(
  CHAPTER_LINK_KINDS.flatMap((kind) => [
    [`link_${kind}_url`, text(MAX_LINK_URL_LENGTH)],
    [`link_${kind}_members_only`, linkMembersOnlyField()],
  ]),
) as LinkFieldShape;

type LinkInput = { [K in ChapterLinkKind as `link_${K}_url`]: string } & {
  [K in ChapterLinkKind as `link_${K}_members_only`]: boolean;
} & { link_custom_label: string };

function readLinkSubmission(input: LinkInput): Record<ChapterLinkKind, ChapterLinkSubmission> {
  return Object.fromEntries(
    CHAPTER_LINK_KINDS.map((kind) => [
      kind,
      {
        url: input[`link_${kind}_url`],
        label: kind === "custom" ? input.link_custom_label : "",
        membersOnly: input[`link_${kind}_members_only`],
      },
    ]),
  ) as Record<ChapterLinkKind, ChapterLinkSubmission>;
}

export const saveSocials = defineChapterUpdateAction("chapter.design.view", {
  input: z.object({ ...linkFields, link_custom_label: text(MAX_LINK_LABEL_LENGTH) }),
  changes: (input, chapter) => {
    const parsed = parseChapterLinkSubmission(readLinkSubmission(input));
    if (!parsed.ok) throw new ActionError({ code: "BAD_REQUEST", message: parsed.error });
    return designChanges(chapter, { links: parsed.links });
  },
  handler: async (_input, context, chapter, update) => {
    await updateChapterDesign(db(context), chapter.id, update);
    return { success: true as const };
  },
});

export const saveResources = defineChapterUpdateAction("chapter.design.view", {
  // One row each, in order; which rows make a resource is parseResourceSubmission's.
  input: z.object({
    resourceUrl: z.array(z.string()).max(100),
    resourceDescription: z.array(z.string()).max(100),
  }),
  changes: (input, chapter) => {
    const parsed = parseResourceSubmission(input.resourceUrl, input.resourceDescription);
    if (!parsed.ok) throw new ActionError({ code: "BAD_REQUEST", message: parsed.error });
    return designChanges(chapter, { resources: parsed.resources });
  },
  handler: async (_input, context, chapter, update) => {
    await updateChapterDesign(db(context), chapter.id, update);
    return { success: true as const };
  },
});

export const saveOther = defineChapterUpdateAction("chapter.design.view", {
  input: z.object({
    // Nobody signs up by themselves: the chapter's admins add people on its Members page.
    invitationOnly: z.coerce.boolean().optional().default(false),
    requiresApproval: z.coerce.boolean().optional().default(false),
    // The column has no CHECK constraint, so this enum is the whole of the
    // validation: an id ICU doesn't know throws a RangeError inside
    // Intl.DateTimeFormat, and every read of it happens during a page render.
    timezone: z.enum(CHAPTER_TIMEZONE_IDS),
    themeAccentKey: z.enum(ACCENT_KEYS),
  }),
  changes: ({ invitationOnly, ...input }, chapter) =>
    designChanges(chapter, { ...input, acceptingMembers: !invitationOnly }),
  handler: async (_input, context, chapter, update) => {
    await updateChapterDesign(db(context), chapter.id, update);
    return { success: true as const };
  },
});

/**
 * Deletes the chapter, once its address is typed out in full. It is closed
 * rather than erased, so the global admin can reactivate it from the main
 * website's chapters page: its site stops answering, and its people and pages are kept.
 */
export const remove = defineChapterAction("global.chapters.remove", {
  input: z.object({ address: text(300) }),
  handler: async (input, context, chapter) => {
    if (!isChapterAddress(input.address, context.locals.origins.chapter(chapter.slug))) {
      throw new ActionError({
        code: "BAD_REQUEST",
        message: "That isn't this chapter's address, so nothing was deleted.",
      });
    }
    await setChapterStatus(db(context), chapter.id, "removed");
    return { success: true as const };
  },
});
