import { getUserRoles } from "../db/roles";
import {
  consumeSsoHandoffToken,
  createSsoHandoffToken,
  peekSsoHandoffToken,
  type HandoffTarget,
} from "../db/sso";
import type { SsoHandoffTokenRow } from "../db/types";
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

export type { HandoffTarget };

/**
 * How the main website names itself to the accounts host, where a chapter
 * gives its slug: `?site=website` on /login, /api/auth/align and
 * /api/auth/logged-out.
 */
export const WEBSITE_SITE = "website";
export const WEBSITE_DESTINATION = { site: WEBSITE_SITE } as const;

/**
 * Whether `userId` may be signed in at `target` at all.
 *
 * A chapter takes a global admin or someone holding a role there. The website
 * takes any account: what a session there opens is decided page by page, by
 * the same capability checks every host asks (`/join` is for anyone signed
 * in, `/admin` for whoever holds its capabilities), so the session itself
 * grants nothing a capability doesn't.
 */
async function mayEnter(db: D1Database, userId: string, target: HandoffTarget): Promise<boolean> {
  if (target.kind === "website") return true;
  const roles = await getUserRoles(db, userId);
  return isGlobalAdmin(roles) || roles.some((r) => r.chapter_id === target.chapterId);
}

/**
 * Mints a short-lived, single-use handoff token for `userId` to establish a
 * session on `target`'s host, without sharing a cookie across subdomains.
 * Refuses, with null, an account that may not be there (mayEnter).
 *
 * The returned nonce must be handed to the browser as a cookie; redemption
 * requires it back. That's what keeps the handoff URL from working as a
 * standalone bearer credential in *any* browser it's opened in.
 */
export async function issueSsoHandoff(
  db: D1Database,
  userId: string,
  target: HandoffTarget,
): Promise<IssuedHandoff | null> {
  if (!(await mayEnter(db, userId, target))) return null;

  const rawToken = generateToken();
  const rawNonce = generateToken();
  const hashed = await hashToken(rawToken);
  const hashedNonce = await hashToken(rawNonce);
  await createSsoHandoffToken(db, hashed, userId, target, hashedNonce);
  return { token: rawToken, nonce: rawNonce, hashedToken: hashed };
}

/** Who a handoff signs in, when it was minted for the destination redeeming it. */
export interface ConsumedHandoff {
  userId: string;
}

function sameTarget(a: HandoffTarget, b: HandoffTarget): boolean {
  return a.kind === "website" ? b.kind === "website" : b.kind === "chapter" && a.chapterId === b.chapterId;
}

/**
 * The token's account, if the row names exactly one destination and it is
 * `here`: a token minted for one destination signs nobody in at another.
 */
function consumed(row: SsoHandoffTokenRow | null, here: HandoffTarget): ConsumedHandoff | null {
  if (!row) return null;
  const target: HandoffTarget | null =
    row.target_chapter_id !== null && row.target_site === null
      ? { kind: "chapter", chapterId: row.target_chapter_id }
      : row.target_chapter_id === null && row.target_site === "website"
        ? { kind: "website" }
        : null;
  return target && sameTarget(target, here) ? { userId: row.user_id } : null;
}

/** Who this token would log the browser in as at `here`, without consuming it. */
export async function peekSsoHandoff(
  db: D1Database,
  hashedToken: string,
  rawNonce: string,
  here: HandoffTarget,
): Promise<ConsumedHandoff | null> {
  return consumed(await peekSsoHandoffToken(db, hashedToken, await hashToken(rawNonce)), here);
}

export async function redeemSsoHandoff(
  db: D1Database,
  hashedToken: string,
  rawNonce: string,
  here: HandoffTarget,
): Promise<ConsumedHandoff | null> {
  return consumed(await consumeSsoHandoffToken(db, hashedToken, await hashToken(rawNonce)), here);
}
