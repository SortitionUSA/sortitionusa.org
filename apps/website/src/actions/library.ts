import { env } from "cloudflare:workers";
import { ActionError } from "astro:actions";
import { z } from "astro:schema";
import { storePhoto } from "@sortitionusa/accounts/accounts/storePhoto";
import { normalizeLinkUrl } from "@sortitionusa/accounts/chapters/links";
import { newId } from "@sortitionusa/accounts/ids";
import { db, defineGlobalAction, defineMemberAction } from "./_shared";
import {
  LIBRARY_KINDS,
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
 * a suggestion or taking an item away, declined or listed.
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

export const suggest = defineMemberAction({
  input: z.object({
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
  }),
  handler: async (input, context, user) => {
    // https only, as a chapter's links are: it is an href, and a player's source, on a public page.
    const url = normalizeLinkUrl(input.url);
    if (!url)
      throw new ActionError({
        code: "BAD_REQUEST",
        message: "Give the item's full link, starting https://.",
      });
    const timed = TIMED_KINDS.includes(input.kind);
    const duration = timed ? parseDuration(input.duration) : null;
    if (timed && duration === null)
      throw new ActionError({
        code: "BAD_REQUEST",
        message: "Give its length in minutes and seconds, like 27:54, or with hours, like 1:04:35.",
      });
    const image = PICTURED_KINDS.includes(input.kind) ? input.image : null;
    if (PICTURED_KINDS.includes(input.kind) && !image?.size)
      throw new ActionError({ code: "BAD_REQUEST", message: "Choose an image." });

    // Asked first so a member at the limit isn't made to upload for nothing; the insert asks again.
    const database = db(context);
    if ((await waitingFrom(database, user.id)) >= MAX_WAITING_SUGGESTIONS) throw tooMany();

    let imageKey: string | null = null;
    if (image) {
      const stored = await storePhoto(env.PEOPLE_MEDIA, image, newLibraryImageKey, MAX_LIBRARY_IMAGE_BYTES);
      if (!stored.ok) throw new ActionError({ code: "BAD_REQUEST", message: stored.error });
      imageKey = stored.key;
    }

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
      if (written === 0 && imageKey) await env.PEOPLE_MEDIA.delete(imageKey);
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

/** Declines a suggestion, or takes a listed item down: either way the item and its image go. */
export const remove = defineGlobalAction("global.library.review", {
  input: z.object({ id: z.string().min(1) }),
  handler: async (input, context) => {
    const removed = await db(context)
      .prepare("DELETE FROM library_items WHERE id = ? RETURNING image_key")
      .bind(input.id)
      .first<{ image_key: string | null }>();
    // Only ever under library/, which the table's CHECK holds it to as well: nobody else's media.
    if (removed?.image_key && isLibraryImageKey(removed.image_key))
      await env.PEOPLE_MEDIA.delete(removed.image_key);
    return { success: true as const };
  },
});
