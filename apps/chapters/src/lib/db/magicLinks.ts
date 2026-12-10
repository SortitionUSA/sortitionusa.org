import type { MagicLinkPurpose, MagicLinkTokenRow } from "@sortitionusa/accounts/db/types";

const TOKEN_TTL_MINUTES = 15;
const THROTTLE_WINDOW_MINUTES = 15;
const THROTTLE_MAX_UNCONSUMED = 3;

export async function countRecentUnconsumedTokens(
  db: D1Database,
  email: string,
  purpose: MagicLinkPurpose,
): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) as count FROM magic_link_tokens
       WHERE email = ? AND purpose = ? AND consumed_at IS NULL
         AND created_at > datetime('now', ?)`,
    )
    .bind(email.toLowerCase(), purpose, `-${THROTTLE_WINDOW_MINUTES} minutes`)
    .first<{ count: number }>();
  return row?.count ?? 0;
}

export function isThrottled(count: number): boolean {
  return count >= THROTTLE_MAX_UNCONSUMED;
}

export async function createMagicLinkToken(
  db: D1Database,
  hashedToken: string,
  email: string,
  purpose: MagicLinkPurpose,
  chapterId: string | null,
  returnChapterId: string | null,
  returnSite: MagicLinkTokenRow["return_site"],
  returnPath: string | null,
  acceptsMarketing = false,
): Promise<void> {
  // Expiry is computed SQL-side. A JS `toISOString()` value ("...T10:15:00.000Z")
  // does NOT compare correctly against SQLite's `datetime('now')`
  // ("... 10:15:00") — the 'T' sorts above the space, so an expired token
  // reads as still-valid for the rest of the UTC day.
  await db
    .prepare(
      `INSERT INTO magic_link_tokens
         (id, email, purpose, chapter_id, return_chapter_id, return_site, return_path, accepts_marketing, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?))`,
    )
    .bind(
      hashedToken,
      email.toLowerCase(),
      purpose,
      chapterId,
      returnChapterId,
      returnSite,
      returnPath,
      acceptsMarketing ? 1 : 0,
      `+${TOKEN_TTL_MINUTES} minutes`,
    )
    .run();
}

/**
 * Reads a live token without claiming it, so a redemption that still needs a
 * confirmation step can say *which account* the link belongs to before
 * burning the token. Applies exactly the same validity conditions as
 * consumeMagicLinkToken(), so a peek can never surface a token the consume
 * would reject.
 */
export async function peekMagicLinkToken(
  db: D1Database,
  hashedToken: string,
): Promise<MagicLinkTokenRow | null> {
  const row = await db
    .prepare(
      `SELECT * FROM magic_link_tokens
       WHERE id = ? AND consumed_at IS NULL AND expires_at > datetime('now')`,
    )
    .bind(hashedToken)
    .first<MagicLinkTokenRow>();
  return row ?? null;
}

/**
 * Atomically claims the token: the UPDATE itself enforces unconsumed +
 * unexpired, so two racing requests (e.g. a mail scanner prefetching the
 * link while the user clicks it) can never both mint a session.
 */
export async function consumeMagicLinkToken(
  db: D1Database,
  hashedToken: string,
): Promise<MagicLinkTokenRow | null> {
  const row = await db
    .prepare(
      `UPDATE magic_link_tokens
       SET consumed_at = datetime('now')
       WHERE id = ? AND consumed_at IS NULL AND expires_at > datetime('now')
       RETURNING *`,
    )
    .bind(hashedToken)
    .first<MagicLinkTokenRow>();
  return row ?? null;
}
