import type { TitleRow } from "./types";

/** Every title, in the order the leadership page names them. */
export async function listTitles(db: D1Database): Promise<TitleRow[]> {
  const { results } = await db.prepare("SELECT id, name FROM titles ORDER BY position").all<TitleRow>();
  return results;
}

/** Someone holding a title. */
export interface HeldTitle extends TitleRow {
  user_id: string;
}

/** The titles each of `userIds` holds, in titles' order. */
export async function listTitlesOf(db: D1Database, userIds: readonly string[]): Promise<HeldTitle[]> {
  if (userIds.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT user_titles.user_id AS user_id, titles.id AS id, titles.name AS name
       FROM user_titles JOIN titles ON titles.id = user_titles.title_id
       WHERE user_titles.user_id IN (${userIds.map(() => "?").join(", ")})
       ORDER BY titles.position`,
    )
    .bind(...userIds)
    .all<HeldTitle>();
  return results;
}

/**
 * The statements that make `titleIds` the titles someone holds, for one batch. One they keep
 * keeps who gave it and when; an id naming no title is skipped; and only a national member is
 * given any, as a condition of the write, since ending a membership takes them all away.
 */
export function setTitlesStatements(
  db: D1Database,
  change: { userId: string; titleIds: readonly string[]; assignedBy: string },
): D1PreparedStatement[] {
  const ids = JSON.stringify(change.titleIds);
  return [
    db
      .prepare(
        "DELETE FROM user_titles WHERE user_id = ? AND title_id NOT IN (SELECT value FROM json_each(?))",
      )
      .bind(change.userId, ids),
    db
      .prepare(
        `INSERT INTO user_titles (user_id, title_id, assigned_by)
         SELECT ?1, titles.id, ?3 FROM titles
         WHERE titles.id IN (SELECT value FROM json_each(?2))
           AND EXISTS (SELECT 1 FROM user_roles WHERE user_id = ?1 AND chapter_id IS NULL AND role = 'member')
         ON CONFLICT DO NOTHING`,
      )
      .bind(change.userId, ids, change.assignedBy),
  ];
}

/** Takes every title from someone: part of revoking their membership. */
export function giveUpTitlesStatement(db: D1Database, userId: string): D1PreparedStatement {
  return db.prepare("DELETE FROM user_titles WHERE user_id = ?").bind(userId);
}
