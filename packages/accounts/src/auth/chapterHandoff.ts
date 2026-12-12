import type { Cookies } from "./cookieOptions";
import { issueSsoHandoff, type HandoffTarget } from "./sso";
import { setHandoffNonce } from "./handoffNonce";

/** The request a handoff is minted from. */
export interface HandoffFrom {
  db: D1Database;
  cookies: Cookies;
  /** This request's Host header: the nonce cookie is scoped from it. */
  host: string;
  rootDomain: string;
}

/**
 * A site's /api/auth/sso, carrying `params`: where every answer from the
 * accounts host to a site goes, a handoff's token or alignment's state alike.
 */
export function ssoUrl(origin: string, params: Record<string, string>): string {
  return `${origin}/api/auth/sso?${new URLSearchParams(params)}`;
}

/**
 * Where to send a browser just signed in to land signed in on `origin`, the
 * site `target` names: a handoff minted for it (apps/chapters' docs/auth.md),
 * or null when this account may not go there. Every handoff is minted here,
 * so the token, the nonce cookie that makes it redeemable only in this
 * browser, and the URL that carries them are built one way. `extra` rides
 * along in the query: alignment's ticket (./alignment.ts).
 */
export async function handoffUrl(
  from: HandoffFrom,
  userId: string,
  target: HandoffTarget,
  origin: string,
  path: string,
  extra: Record<string, string> = {},
): Promise<string | null> {
  const issued = await issueSsoHandoff(from.db, userId, target);
  if (!issued) return null;

  setHandoffNonce(from.cookies, issued.nonce, from.host, from.rootDomain, issued.hashedToken);
  return ssoUrl(origin, { ...extra, token: issued.token, return: path });
}
