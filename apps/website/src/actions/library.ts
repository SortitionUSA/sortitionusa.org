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
  videoOf,
} from "../lib/library";
import { videoSeconds, videoThumbnail } from "../lib/videoDetails";
import { cleanText } from "../lib/form";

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
const itemFields = z.object({
  kind: z.enum(LIBRARY_KINDS),
  title: z.string().trim().min(1, "Give it a title.").max(MAX_TITLE_LENGTH),
  url: z.string().trim().min(1, "Give a link to it."),
  // Asked of a video or podcast alone, and optional where a video's service gives it.
  duration: z
    .string()
    .nullish()
    .transform((value) => value ?? ""),
  description: z
    .string()
    .transform(cleanText)
    .pipe(z.string().min(1, "Say what it is.").max(MAX_DESCRIPTION_LENGTH)),
  // Asked of every kind but an article.
  image: z.instanceof(File).nullish(),
});

type ItemFields = (typeof itemFields)["_output"];

/** The link to store: https only, as a chapter's links are, since it is an href, and a player's source, on a public page. */
function linkOf(input: ItemFields): string {
  const url = normalizeLinkUrl(input.url);
  if (!url) throw badRequest("Give the item's full link, starting https://.");
  return url;
}

/** How long the item runs, or null for a kind that has no length. */
async function durationOf(input: ItemFields, url: string): Promise<number | null> {
  if (!TIMED_KINDS.includes(input.kind)) return null;
  const video = input.kind === "video" && videoOf(url) !== null;
  // Its service's word over what was typed, which stands in when the service gives none.
  const seconds =
    (video ? await videoSeconds(url, env.YOUTUBE_API_KEY) : null) ?? parseDuration(input.duration);
  if (seconds !== null) return seconds;
  const asked = "Give its length in minutes and seconds, like 27:54, or with hours, like 1:04:35.";
  throw badRequest(
    video && !input.duration.trim() ? `We couldn't look up how long that video runs. ${asked}` : asked,
  );
}

async function storeImage(image: File): Promise<string> {
  const stored = await storePhoto(env.PEOPLE_MEDIA, image, newLibraryImageKey, MAX_LIBRARY_IMAGE_BYTES);
  if (!stored.ok) throw badRequest(stored.error);
  return stored.key;
}

/** The key of the item's image: the one chosen, else the one it has, else its video's thumbnail. */
async function imageKeyFor(
  input: ItemFields,
  url: string,
  held: string | null = null,
): Promise<string | null> {
  if (!PICTURED_KINDS.includes(input.kind)) return null;
  if (input.image?.size) return storeImage(input.image);
  if (held) return held;
  const thumbnail = input.kind === "video" ? await videoThumbnail(url) : null;
  if (!thumbnail) throw badRequest("Choose an image.");
  return storeImage(thumbnail);
}

/** Only ever under library/, which the table's CHECK holds a key to as well: nobody else's media. */
async function deleteImage(key: string | null | undefined): Promise<void> {
  if (key && isLibraryImageKey(key)) await env.PEOPLE_MEDIA.delete(key);
}

export const suggest = defineMemberAction({
  input: itemFields,
  handler: async (input, context, user) => {
    // Asked first so a member at the limit has nothing looked up or stored; the insert asks again.
    const database = db(context);
    if ((await waitingFrom(database, user.id)) >= MAX_WAITING_SUGGESTIONS) throw tooMany();
    const url = linkOf(input);
    const duration = await durationOf(input, url);
    const imageKey = await imageKeyFor(input, url);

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

/** The position after a kind's listed items, in SQL; `kind` is SQL too, never a value. */
const afterKind = (kind: "library_items.kind" | "?1") =>
  `(SELECT COALESCE(MAX(position), 0) + 1 FROM library_items AS listed
    WHERE listed.kind = ${kind} AND listed.status = 'approved')`;

/** Lists a suggestion, after the kind's other items. */
export const approve = defineGlobalAction("global.library.review", {
  input: z.object({ id: z.string().min(1) }),
  handler: async (input, context) => {
    await db(context)
      .prepare(
        `UPDATE library_items
         SET status = 'approved', reviewed_by = ?, reviewed_at = datetime('now'),
             position = ${afterKind("library_items.kind")}
         WHERE id = ? AND status = 'pending'`,
      )
      .bind(context.locals.user!.id, input.id)
      .run();
    return { success: true as const };
  },
});

/** Changes anything about an item, waiting or listed. One listed as another kind goes after that kind's items. */
export const edit = defineGlobalAction("global.library.review", {
  input: itemFields.extend({ id: z.string().min(1), version: z.string() }),
  handler: async (input, context) => {
    const url = linkOf(input);
    const duration = await durationOf(input, url);
    const database = db(context);
    const item = await database
      .prepare("SELECT image_key FROM library_items WHERE id = ?")
      .bind(input.id)
      .first<{ image_key: string | null }>();
    if (!item)
      throw new ActionError({ code: "NOT_FOUND", message: "That item is no longer in the library." });

    const imageKey = await imageKeyFor(input, url, item.image_key);
    // Only while the item is as the form was opened on it, so one edit can't undo another it never
    // saw, nor delete an image the other has kept.
    let written = 0;
    try {
      const result = await database
        .prepare(
          `UPDATE library_items
           SET kind = ?1, title = ?2, url = ?3, description = ?4, duration_seconds = ?5, image_key = ?6,
               position = CASE WHEN status = 'approved' AND kind <> ?1
                 THEN ${afterKind("?1")}
                 ELSE position END
           WHERE id = ?7 AND ${LIBRARY_VERSION} = ?8`,
        )
        .bind(input.kind, input.title, url, input.description, duration, imageKey, input.id, input.version)
        .run();
      written = result.meta.changes;
    } finally {
      if (written === 0 && imageKey !== item.image_key) await deleteImage(imageKey);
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

/** Deletes an item, if it is still `status`, and its image; false if there was none to delete. */
async function discard(database: D1Database, id: string, status: "pending" | "approved"): Promise<boolean> {
  const gone = await database
    .prepare("DELETE FROM library_items WHERE id = ? AND status = ? RETURNING image_key")
    .bind(id, status)
    .first<{ image_key: string | null }>();
  await deleteImage(gone?.image_key);
  return gone !== null;
}

/** Declines a suggestion, unless another librarian has listed it since the page was opened. */
export const decline = defineGlobalAction("global.library.review", {
  input: z.object({ id: z.string().min(1) }),
  handler: async (input, context) => {
    if (!(await discard(db(context), input.id, "pending")))
      throw new ActionError({
        code: "CONFLICT",
        message: "Someone else has already reviewed that suggestion, so it wasn't declined.",
      });
    return { success: true as const };
  },
});

/** Takes a listed item down. */
export const remove = defineGlobalAction("global.library.review", {
  input: z.object({ id: z.string().min(1) }),
  handler: async (input, context) => {
    await discard(db(context), input.id, "approved");
    return { success: true as const };
  },
});
