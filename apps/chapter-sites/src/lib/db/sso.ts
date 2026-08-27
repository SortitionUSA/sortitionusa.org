import type { SsoHandoffTokenRow } from "./types";

const HANDOFF_TTL_SECONDS = 60;

export async function createSsoHandoffToken(
  db: D1Database,
  hashedToken: string,
  userId: string,
  targetChapterId: string,
): Promise<void> {
  // Expiry computed SQL-side so it compares correctly against
  // `datetime('now')` — see the note in ./magicLinks.ts. Getting this wrong
  // is worst here: these tokens mint a session on another subdomain, so a
  // 60-second TTL silently becoming a full-day TTL turns a leaked handoff
  // URL (Referer, history, proxy log) into a late account takeover.
  await db
    .prepare(
      `INSERT INTO sso_handoff_tokens (id, user_id, target_chapter_id, expires_at)
       VALUES (?, ?, ?, datetime('now', ?))`,
    )
    .bind(hashedToken, userId, targetChapterId, `+${HANDOFF_TTL_SECONDS} seconds`)
    .run();
}

/** Atomically claims the token — see consumeMagicLinkToken(). */
export async function consumeSsoHandoffToken(
  db: D1Database,
  hashedToken: string,
): Promise<SsoHandoffTokenRow | null> {
  const row = await db
    .prepare(
      `UPDATE sso_handoff_tokens
       SET consumed_at = datetime('now')
       WHERE id = ? AND consumed_at IS NULL AND expires_at > datetime('now')
       RETURNING *`,
    )
    .bind(hashedToken)
    .first<SsoHandoffTokenRow>();
  return row ?? null;
}
