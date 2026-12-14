import type { SsoHandoffTokenRow } from "./types";

/** Where a handoff signs the browser in: one chapter's site, or the main website (migration 0028). */
export type HandoffTarget = { kind: "chapter"; chapterId: string } | { kind: "website" };

const HANDOFF_TTL_SECONDS = 60;

export async function createSsoHandoffToken(
  db: D1Database,
  hashedToken: string,
  userId: string,
  target: HandoffTarget,
  hashedNonce: string,
): Promise<void> {
  // Expiry computed SQL-side so it compares correctly against
  // `datetime('now')` — see the note in ./magicLinks.ts. Getting this wrong
  // is worst here: these tokens mint a session on another subdomain, so a
  // 60-second TTL silently becoming a full-day TTL turns a leaked handoff
  // URL (Referer, history, proxy log) into a late account takeover.
  await db
    .prepare(
      `INSERT INTO sso_handoff_tokens (id, user_id, target_chapter_id, target_site, browser_nonce, expires_at)
       VALUES (?, ?, ?, ?, ?, datetime('now', ?))`,
    )
    .bind(
      hashedToken,
      userId,
      target.kind === "chapter" ? target.chapterId : null,
      target.kind === "website" ? "website" : null,
      hashedNonce,
      `+${HANDOFF_TTL_SECONDS} seconds`,
    )
    .run();
}

/**
 * Reads a live token without claiming it, so a redemption that still needs a
 * confirmation step can say *who* it would log the browser in as before
 * burning the token. Applies exactly the same validity conditions as
 * consumeSsoHandoffToken() — including the browser-nonce match — so a peek
 * can never surface a token the consume would reject.
 */
export async function peekSsoHandoffToken(
  db: D1Database,
  hashedToken: string,
  hashedNonce: string,
): Promise<SsoHandoffTokenRow | null> {
  const row = await db
    .prepare(
      `SELECT * FROM sso_handoff_tokens
       WHERE id = ? AND browser_nonce = ? AND consumed_at IS NULL AND expires_at > datetime('now')`,
    )
    .bind(hashedToken, hashedNonce)
    .first<SsoHandoffTokenRow>();
  return row ?? null;
}

/**
 * Atomically claims the token — see consumeMagicLinkToken().
 *
 * `browser_nonce` is part of the WHERE clause rather than a follow-up check
 * so a request presenting the wrong nonce leaves the row untouched: a forced
 * click from someone else's browser must not be able to burn a token the
 * legitimate browser is about to redeem. Rows predating the nonce column hold
 * NULL, which no comparison matches, so they are rejected too.
 */
export async function consumeSsoHandoffToken(
  db: D1Database,
  hashedToken: string,
  hashedNonce: string,
): Promise<SsoHandoffTokenRow | null> {
  const row = await db
    .prepare(
      `UPDATE sso_handoff_tokens
       SET consumed_at = datetime('now')
       WHERE id = ? AND browser_nonce = ? AND consumed_at IS NULL AND expires_at > datetime('now')
       RETURNING *`,
    )
    .bind(hashedToken, hashedNonce)
    .first<SsoHandoffTokenRow>();
  return row ?? null;
}
