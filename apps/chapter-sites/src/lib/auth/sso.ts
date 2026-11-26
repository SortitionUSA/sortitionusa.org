import { getUserRoles } from "../db/roles";
import { consumeSsoHandoffToken, createSsoHandoffToken, peekSsoHandoffToken } from "../db/sso";
import { isGlobalAdmin } from "../rbac/authorize";
import { generateToken, hashToken } from "./tokens";

export interface IssuedHandoff {
  /** Goes in the redirect URL. */
  token: string;
  /** Goes in a cookie on the minting browser — see ./handoffNonce.ts. */
  nonce: string;
  /** Names that cookie. The redeeming side re-derives it from the URL token. */
  hashedToken: string;
}

/**
 * Mints a short-lived, single-use handoff token for `userId` to establish a
 * session on `targetChapterId`'s subdomain, without sharing a cookie across
 * subdomains. Caller is responsible for checking the user is actually allowed
 * on the target chapter (or is a global admin) before calling this — done
 * here too, defensively, since it's cheap.
 *
 * The returned nonce must be handed to the browser as a cookie; redemption
 * requires it back. That's what keeps the handoff URL from working as a
 * standalone bearer credential in *any* browser it's opened in.
 */
export async function issueSsoHandoff(
  db: D1Database,
  userId: string,
  targetChapterId: string,
): Promise<IssuedHandoff | null> {
  const roles = await getUserRoles(db, userId);
  const allowed = isGlobalAdmin(roles) || roles.some((r) => r.chapter_id === targetChapterId);
  if (!allowed) return null;

  const rawToken = generateToken();
  const rawNonce = generateToken();
  const hashed = await hashToken(rawToken);
  const hashedNonce = await hashToken(rawNonce);
  await createSsoHandoffToken(db, hashed, userId, targetChapterId, hashedNonce);
  return { token: rawToken, nonce: rawNonce, hashedToken: hashed };
}

export interface ConsumedHandoff {
  userId: string;
  targetChapterId: string | null;
}

/** Who this token would log the browser in as, without consuming it. */
export async function peekSsoHandoff(
  db: D1Database,
  rawToken: string,
  rawNonce: string,
): Promise<ConsumedHandoff | null> {
  const row = await peekSsoHandoffToken(db, await hashToken(rawToken), await hashToken(rawNonce));
  if (!row) return null;
  return { userId: row.user_id, targetChapterId: row.target_chapter_id };
}

export async function redeemSsoHandoff(
  db: D1Database,
  rawToken: string,
  rawNonce: string,
): Promise<ConsumedHandoff | null> {
  const row = await consumeSsoHandoffToken(db, await hashToken(rawToken), await hashToken(rawNonce));
  if (!row) return null;
  return { userId: row.user_id, targetChapterId: row.target_chapter_id };
}
