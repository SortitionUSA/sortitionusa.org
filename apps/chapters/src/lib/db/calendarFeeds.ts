import type { CalendarFeedTokenRow } from "@sortitionusa/accounts/db/types";

/**
 * The personal calendar-feed URLs a chapter has handed out.
 *
 * Raw tokens never reach here: callers hash first, the way every other token
 * table in this app is written to. See migration 0009.
 */

/**
 * Replaces this person's feed token for this chapter with a new one.
 *
 * One statement rather than delete-then-insert. The unique index on
 * (user_id, chapter_id) makes the upsert atomic, so two regenerate clicks
 * racing each other leave exactly one live URL rather than a constraint error
 * or — the outcome that actually matters — two URLs the owner only knows
 * about one of.
 *
 * `last_used_at` resets to NULL because it describes the new token, which
 * nothing has fetched yet. Carrying the old one across would tell the owner
 * their fresh URL was already in use somewhere.
 */
export async function upsertCalendarFeedToken(
  db: D1Database,
  userId: string,
  chapterId: string,
  hashedToken: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO calendar_feed_tokens (id, user_id, chapter_id)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id, chapter_id)
       DO UPDATE SET id = excluded.id, created_at = datetime('now'), last_used_at = NULL`,
    )
    .bind(hashedToken, userId, chapterId)
    .run();
}

export async function getCalendarFeedToken(
  db: D1Database,
  hashedToken: string,
): Promise<CalendarFeedTokenRow | null> {
  return db
    .prepare("SELECT * FROM calendar_feed_tokens WHERE id = ?")
    .bind(hashedToken)
    .first<CalendarFeedTokenRow>();
}

/**
 * This person's token for this chapter — enough to tell "you have a feed"
 * from "you don't", which is all the page can say: the URL itself is
 * unrecoverable from the hash stored here.
 */
export async function findCalendarFeedTokenFor(
  db: D1Database,
  userId: string,
  chapterId: string,
): Promise<CalendarFeedTokenRow | null> {
  return db
    .prepare("SELECT * FROM calendar_feed_tokens WHERE user_id = ? AND chapter_id = ?")
    .bind(userId, chapterId)
    .first<CalendarFeedTokenRow>();
}

export async function deleteCalendarFeedToken(
  db: D1Database,
  userId: string,
  chapterId: string,
): Promise<void> {
  await db
    .prepare("DELETE FROM calendar_feed_tokens WHERE user_id = ? AND chapter_id = ?")
    .bind(userId, chapterId)
    .run();
}

/**
 * Records that a calendar client just fetched this feed.
 *
 * Computed SQL-side like every other timestamp here: a JS `toISOString()`
 * bound into the column would disagree with the `datetime('now')` that wrote
 * `created_at` about what "now" means, and the page prints the two together.
 */
export async function touchCalendarFeedToken(db: D1Database, hashedToken: string): Promise<void> {
  await db
    .prepare("UPDATE calendar_feed_tokens SET last_used_at = datetime('now') WHERE id = ?")
    .bind(hashedToken)
    .run();
}
