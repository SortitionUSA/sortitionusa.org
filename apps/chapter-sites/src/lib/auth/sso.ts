import { getUserRoles } from "../db/roles";
import { consumeSsoHandoffToken, createSsoHandoffToken } from "../db/sso";
import { isGlobalAdmin } from "../rbac/authorize";
import { generateToken, hashToken } from "./tokens";

/**
 * Mints a short-lived, single-use handoff token for `userId` to establish a
 * session on `targetChapterId`'s subdomain, without sharing a cookie across
 * subdomains. Caller is responsible for checking the user is actually allowed
 * on the target chapter (or is a global admin) before calling this — done
 * here too, defensively, since it's cheap.
 */
export async function issueSsoHandoff(
  db: D1Database,
  userId: string,
  targetChapterId: string,
): Promise<string | null> {
  const roles = await getUserRoles(db, userId);
  const allowed = isGlobalAdmin(roles) || roles.some((r) => r.chapter_id === targetChapterId);
  if (!allowed) return null;

  const rawToken = generateToken();
  const hashed = await hashToken(rawToken);
  await createSsoHandoffToken(db, hashed, userId, targetChapterId);
  return rawToken;
}

export interface ConsumedHandoff {
  userId: string;
  targetChapterId: string | null;
}

export async function redeemSsoHandoff(db: D1Database, rawToken: string): Promise<ConsumedHandoff | null> {
  const hashed = await hashToken(rawToken);
  const row = await consumeSsoHandoffToken(db, hashed);
  if (!row) return null;
  return { userId: row.user_id, targetChapterId: row.target_chapter_id };
}
