import type { SessionRow } from "./types";
import { parseStoredUtc } from "../time/stored";

export const SESSION_TTL_DAYS = 30;
const SLIDING_REFRESH_THRESHOLD_MS = 24 * 60 * 60 * 1000; // 1 day

export async function createSessionRecord(
  db: D1Database,
  userId: string,
  host: string,
  hashedToken: string,
): Promise<SessionRow> {
  const id = hashedToken;
  // Expiry computed SQL-side — see the note in ./magicLinks.ts.
  const row = await db
    .prepare(
      `INSERT INTO sessions (id, user_id, host, expires_at)
       VALUES (?, ?, ?, datetime('now', ?))
       RETURNING *`,
    )
    .bind(id, userId, host, `+${SESSION_TTL_DAYS} days`)
    .first<SessionRow>();
  if (!row) throw new Error("failed to create session");
  return row;
}

export async function getValidSession(
  db: D1Database,
  hashedToken: string,
  host: string,
): Promise<SessionRow | null> {
  const row = await db
    .prepare("SELECT * FROM sessions WHERE id = ? AND host = ? AND expires_at > datetime('now')")
    .bind(hashedToken, host)
    .first<SessionRow>();
  return row ?? null;
}

export function needsSlidingRefresh(session: SessionRow): boolean {
  const lastSeenUtcMs = parseStoredUtc(session.last_seen_at).getTime();
  return Date.now() - lastSeenUtcMs > SLIDING_REFRESH_THRESHOLD_MS;
}

export async function refreshSession(db: D1Database, sessionId: string): Promise<void> {
  await db
    .prepare(
      `UPDATE sessions
       SET last_seen_at = datetime('now'), expires_at = datetime('now', ?)
       WHERE id = ?`,
    )
    .bind(`+${SESSION_TTL_DAYS} days`, sessionId)
    .run();
}

export async function deleteSession(db: D1Database, hashedToken: string): Promise<void> {
  await db.prepare("DELETE FROM sessions WHERE id = ?").bind(hashedToken).run();
}

/**
 * Ends every session this user holds, on every host.
 *
 * Logging out has to be global once chapters inherit their sessions from the
 * accounts host (../auth/alignment.ts): a chapter-only logout would be
 * undone by the next visit, which would silently align itself back into a
 * session. Deleting the rows also makes it a real revocation rather than a
 * cookie deletion — every request revalidates against this table, so the
 * sessions still holding a cookie elsewhere stop working immediately instead
 * of whenever their subdomain is next visited.
 */
export async function deleteAllSessionsForUser(db: D1Database, userId: string): Promise<void> {
  await deleteAllSessionsForUserStatement(db, userId).run();
}

/** deleteAllSessionsForUser, as a statement to batch with other writes. */
export function deleteAllSessionsForUserStatement(db: D1Database, userId: string): D1PreparedStatement {
  return db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId);
}
