/**
 * A sign-up on the main website's /join that hasn't reached the end of its questionnaire
 * (migration 0036): what lets a later sign-in carry on with it. Each query is scoped to one user
 * id, from a session or the link that just signed them in.
 */

export interface UnfinishedJoin {
  /** The chapter it was for, by slug; null for none, or one deleted since. */
  chapterSlug: string | null;
  awaitingApproval: boolean;
}

/** Records a sign-up as started, or starts it again: the latest one's chapter is the one resumed. */
export async function startJoin(db: D1Database, userId: string, chapterId: string | null): Promise<void> {
  await db
    .prepare(
      `INSERT INTO join_progress (user_id, chapter_id) VALUES (?, ?)
       ON CONFLICT(user_id) DO UPDATE SET chapter_id = excluded.chapter_id, started_at = datetime('now')`,
    )
    .bind(userId, chapterId)
    .run();
}

/**
 * A national member's unfinished join; null for anyone else, so a membership revoked since
 * resumes nothing for /join to refuse.
 */
export async function getUnfinishedJoin(db: D1Database, userId: string): Promise<UnfinishedJoin | null> {
  const row = await db
    .prepare(
      `SELECT chapters.slug AS chapter_slug,
              EXISTS (SELECT 1 FROM membership_requests
                      WHERE membership_requests.user_id = join_progress.user_id
                        AND membership_requests.chapter_id = join_progress.chapter_id
                        AND membership_requests.status = 'pending') AS awaiting_approval
       FROM join_progress
       LEFT JOIN chapters ON chapters.id = join_progress.chapter_id
       WHERE join_progress.user_id = ?
         AND EXISTS (SELECT 1 FROM user_roles
                     WHERE user_roles.user_id = join_progress.user_id
                       AND user_roles.chapter_id IS NULL AND user_roles.role = 'member')`,
    )
    .bind(userId)
    .first<{ chapter_slug: string | null; awaiting_approval: number }>();
  return row && { chapterSlug: row.chapter_slug, awaitingApproval: row.awaiting_approval === 1 };
}

/** Ends a join: its questionnaire answered or skipped, or the membership revoked (../accounts/revoke.ts). */
export function finishJoinStatement(db: D1Database, userId: string): D1PreparedStatement {
  return db.prepare("DELETE FROM join_progress WHERE user_id = ?").bind(userId);
}

export async function finishJoin(db: D1Database, userId: string): Promise<void> {
  await finishJoinStatement(db, userId).run();
}
