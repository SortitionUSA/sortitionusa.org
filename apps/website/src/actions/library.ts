import { env } from "cloudflare:workers";
import { ActionError } from "astro:actions";
import { z } from "astro:schema";
import { storePhoto } from "@sortitionusa/accounts/accounts/storePhoto";
import { normalizeLinkUrl } from "@sortitionusa/accounts/chapters/links";
import { newId } from "@sortitionusa/accounts/ids";
import { db, defineGlobalAction, defineMemberAction } from "./_shared";
import {
  LIBRARY_KINDS,
  LIBRARY_VERSION,
  MAX_DESCRIPTION_LENGTH,
  MAX_LIBRARY_IMAGE_BYTES,
  MAX_TITLE_LENGTH,
  PICTURED_KINDS,
  TIMED_KINDS,
  isLibraryImageKey,
  newLibraryImageKey,
  parseDuration,
} from "../lib/library";

/**
 * The library's items (src/lib/library.ts): a member suggesting one, and a librarian approving
 * a suggestion, editing an item, or taking one away, declined or listed.
 */

/** How many of a member's suggestions may wait for review at once, so one member can't fill the queue. */
const MAX_WAITING_SUGGESTIONS = 10;

async function waitingFrom(database: D1Database, userId: string): Promise<number> {
  const row = await database
    .prepare("SELECT COUNT(*) AS n FROM library_items WHERE submitted_by = ? AND status = 'pending'")
    .bind(userId)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

const tooMany = () =>
  new ActionError({
    code: "TOO_MANY_REQUESTS",
    message: `You have ${MAX_WAITING_SUGGESTIONS} suggestions waiting already. Suggest more once a librarian has reviewed them.`,
  });

const badRequest = (message: string) => new ActionError({ code: "BAD_REQUEST", message });

/** What an item is made of, as LibraryFields.astro asks for it. */
const ITEM_FIELDS = {
  kind: z.enum(LIBRARY_KINDS),
  title: z.string().trim().min(1, "Give it a title.").max(MAX_TITLE_LENGTH),
  url: z.string().trim().min(1, "Give a link to it."),
  // Asked of a video or podcast alone, so an article's or book's comes back empty.
  duration: z
    .string()
    .nullish()
    .transform((value) => value ?? ""),
  description: z.string().trim().min(1, "Say what it is.").max(MAX_DESCRIPTION_LENGTH),
  // Asked of every kind but an article.
  image: z.instanceof(File).nullish(),
};
const itemFields = z.object(ITEM_FIELDS);

/** The link and length to store, and the image to upload if one was chosen, or an error for the form. */
function checkItem(input: (typeof itemFields)["_output"]) {
  // https only, as a chapter's links are: it is an href, and a player's source, on a public page.
  const url = normalizeLinkUrl(input.url);
  if (!url) throw badRequest("Give the item's full link, starting https://.");
  const timed = TIMED_KINDS.includes(input.kind);
  const duration = timed ? parseDuration(input.duration) : null;
  if (timed && duration === null)
    throw badRequest("Give its length in minutes and seconds, like 27:54, or with hours, like 1:04:35.");
  const pictured = PICTURED_KINDS.includes(input.kind);
  return { url, duration, pictured, upload: pictured && input.image?.size ? input.image : null };
}

async function storeImage(image: File): Promise<string> {
  const stored = await storePhoto(env.PEOPLE_MEDIA, image, newLibraryImageKey, MAX_LIBRARY_IMAGE_BYTES);
  if (!stored.ok) throw badRequest(stored.error);
  return stored.key;
}

/** Only ever under library/, which the table's CHECK holds a key to as well: nobody else's media. */
async function deleteImage(key: string | null | undefined): Promise<void> {
  if (key && isLibraryImageKey(key)) await env.PEOPLE_MEDIA.delete(key);
}

export const suggest = defineMemberAction({
  input: itemFields,
  handler: async (input, context, user) => {
    const { url, duration, pictured, upload } = checkItem(input);
    if (pictured && !upload) throw badRequest("Choose an image.");

    // Asked first so a member at the limit isn't made to upload for nothing; the insert asks again.
    const database = db(context);
    if ((await waitingFrom(database, user.id)) >= MAX_WAITING_SUGGESTIONS) throw tooMany();

    const imageKey = upload && (await storeImage(upload));

    // The limit is a condition of the insert, so two suggestions at once can't both slip under it.
    let written = 0;
    try {
      const result = await database
        .prepare(
          `INSERT INTO library_items (id, kind, title, url, description, image_key, duration_seconds, submitted_by)
           SELECT ?, ?, ?, ?, ?, ?, ?, ?
           WHERE (SELECT COUNT(*) FROM library_items WHERE submitted_by = ? AND status = 'pending') < ?`,
        )
        .bind(
          newId(),
          input.kind,
          input.title,
          url,
          input.description,
          imageKey,
          duration,
          user.id,
          user.id,
          MAX_WAITING_SUGGESTIONS,
        )
        .run();
      written = result.meta.changes;
    } finally {
      // Unrecorded, the upload is nobody's, and nothing would ever delete it.
      if (written === 0) await deleteImage(imageKey);
    }
    if (written === 0) throw tooMany();
    return { success: true as const };
  },
});

/** Lists a suggestion, after the kind's other items. */
export const approve = defineGlobalAction("global.library.review", {
  input: z.object({ id: z.string().min(1) }),
  handler: async (input, context) => {
    await db(context)
      .prepare(
        `UPDATE library_items
         SET status = 'approved', reviewed_by = ?, reviewed_at = datetime('now'),
             position = (SELECT COALESCE(MAX(position), 0) + 1 FROM library_items AS listed
                         WHERE listed.kind = library_items.kind AND listed.status = 'approved')
         WHERE id = ? AND status = 'pending'`,
      )
      .bind(context.locals.user!.id, input.id)
      .run();
    return { success: true as const };
  },
});

/** Changes anything about an item, waiting or listed. One listed as another kind goes after that kind's items. */
export const edit = defineGlobalAction("global.library.review", {
  input: z.object({ id: z.string().min(1), version: z.string(), ...ITEM_FIELDS }),
  handler: async (input, context) => {
    const { url, duration, pictured, upload } = checkItem(input);
    const database = db(context);
    const item = await database
      .prepare("SELECT image_key FROM library_items WHERE id = ?")
      .bind(input.id)
      .first<{ image_key: string | null }>();
    if (!item)
      throw new ActionError({ code: "NOT_FOUND", message: "That item is no longer in the library." });
    if (pictured && !upload && !item.image_key) throw badRequest("Choose an image.");

    const uploaded = upload && (await storeImage(upload));
    const imageKey = pictured ? (uploaded ?? item.image_key) : null;
    // Only while the item is as the form was opened on it, so one edit can't undo another it never
    // saw, nor delete an image the other has kept.
    let written = 0;
    try {
      const result = await database
        .prepare(
          `UPDATE library_items
           SET kind = ?1, title = ?2, url = ?3, description = ?4, duration_seconds = ?5, image_key = ?6,
               position = CASE WHEN status = 'approved' AND kind <> ?1
                 THEN (SELECT COALESCE(MAX(position), 0) + 1 FROM library_items AS listed
                       WHERE listed.kind = ?1 AND listed.status = 'approved')
                 ELSE position END
           WHERE id = ?7 AND ${LIBRARY_VERSION} = ?8`,
        )
        .bind(input.kind, input.title, url, input.description, duration, imageKey, input.id, input.version)
        .run();
      written = result.meta.changes;
    } finally {
      if (written === 0) await deleteImage(uploaded);
    }
    if (written === 0)
      throw new ActionError({
        code: "CONFLICT",
        message:
          "Someone else has changed this item since you opened it. Copy anything you want to keep, then cancel and edit it again.",
      });
    if (item.image_key !== imageKey) await deleteImage(item.image_key);
    return { success: true as const };
  },
});

/** Declines a suggestion, or takes a listed item down: either way the item and its image go. */
export const remove = defineGlobalAction("global.library.review", {
  input: z.object({ id: z.string().min(1) }),
  handler: async (input, context) => {
    const removed = await db(context)
      .prepare("DELETE FROM library_items WHERE id = ? RETURNING image_key")
      .bind(input.id)
      .first<{ image_key: string | null }>();
    await deleteImage(removed?.image_key);
    return { success: true as const };
  },
});
