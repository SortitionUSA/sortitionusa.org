import type { Cookies } from "./cookieOptions";
import { getChapterById } from "../db/chapters";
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

/**
 * handoffUrl, for a chapter: where to send a browser just signed in, or just
 * given a role, to land signed in on it.
 *
 * The alignment the chapter would perform on its own gets there too, but only
 * for news it hasn't seen, by a stamp a second wide — so not for a role given
 * a moment after the chapter last looked and found none. A chapter that has
 * gone away, or that this account may not be in, gives null, and the caller
 * leaves the visitor where it would have anyway.
 */
export async function chapterHandoffUrl(
  from: HandoffFrom,
  userId: string,
  chapterId: string,
  /** Where a chapter's own site is, by its slug, as this host reaches it. */
  chapterOrigin: (slug: string) => string,
  path: string,
): Promise<string | null> {
  const chapter = await getChapterById(from.db, chapterId);
  if (!chapter || chapter.status !== "active") return null;
  return handoffUrl(
    from,
    userId,
    { kind: "chapter", chapterId: chapter.id },
    chapterOrigin(chapter.slug),
    path,
  );
}
