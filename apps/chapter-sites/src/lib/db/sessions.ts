import type { SessionRow } from "./types";

const SESSION_TTL_DAYS = 30;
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
  // SQLite emits "YYYY-MM-DD HH:MM:SS" with no zone; V8 parses that as
  // *local* time. Workers run at UTC, but tests and local dev may not, so
  // normalize to an explicit UTC instant before comparing.
  const lastSeenUtcMs = Date.parse(`${session.last_seen_at.replace(" ", "T")}Z`);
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
