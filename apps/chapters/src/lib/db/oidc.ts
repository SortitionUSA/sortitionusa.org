import type { OidcAuthorizationCodeRow } from "./types";

/** Long enough for the wiki's server to trade it in after the browser's redirect, and no longer. */
const CODE_TTL_SECONDS = 60;

export async function createOidcAuthorizationCode(
  db: D1Database,
  hashedCode: string,
  input: {
    userId: string;
    clientId: string;
    redirectUri: string;
    codeChallenge: string;
    nonce: string | null;
  },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO oidc_authorization_codes (id, user_id, client_id, redirect_uri, code_challenge, nonce, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now', ?))`,
    )
    .bind(
      hashedCode,
      input.userId,
      input.clientId,
      input.redirectUri,
      input.codeChallenge,
      input.nonce,
      `+${CODE_TTL_SECONDS} seconds`,
    )
    .run();
}

/**
 * Claims a code for the client and redirect URI it was issued to. One UPDATE
 * enforces all of it — unconsumed, unexpired, this client, this URI — so two
 * racing redemptions can never both succeed, and a code presented by anyone
 * else is spent without being answered. PKCE is checked by the caller against
 * the row this returns: the challenge is stored, not something to match on.
 */
export async function consumeOidcAuthorizationCode(
  db: D1Database,
  hashedCode: string,
  clientId: string,
  redirectUri: string,
): Promise<OidcAuthorizationCodeRow | null> {
  const row = await db
    .prepare(
      `UPDATE oidc_authorization_codes
       SET consumed_at = datetime('now')
       WHERE id = ? AND client_id = ? AND redirect_uri = ?
         AND consumed_at IS NULL AND expires_at > datetime('now')
       RETURNING *`,
    )
    .bind(hashedCode, clientId, redirectUri)
    .first<OidcAuthorizationCodeRow>();
  return row ?? null;
}

/** Records that someone has signed in to a client; see 0022_oidc_client_sign_ins.sql. */
export async function recordOidcSignIn(db: D1Database, userId: string, clientId: string): Promise<void> {
  await db
    .prepare("INSERT INTO oidc_client_sign_ins (user_id, client_id) VALUES (?, ?) ON CONFLICT DO NOTHING")
    .bind(userId, clientId)
    .run();
}

/** Those of `userIds` who have ever signed in to the client. */
export async function filterSignedInTo(
  db: D1Database,
  clientId: string,
  userIds: string[],
): Promise<string[]> {
  if (userIds.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT user_id FROM oidc_client_sign_ins
       WHERE client_id = ? AND user_id IN (${userIds.map(() => "?").join(", ")})`,
    )
    .bind(clientId, ...userIds)
    .all<{ user_id: string }>();
  return results.map((row) => row.user_id);
}
