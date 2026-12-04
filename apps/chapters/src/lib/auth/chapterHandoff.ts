import { env } from "cloudflare:workers";
import type { AstroCookies } from "astro";
import { getChapterById } from "../db/chapters";
import { issueSsoHandoff } from "./sso";
import { setHandoffNonce } from "./handoffNonce";

/**
 * Where to send a browser just signed in, or just given a role, to land
 * signed in on a chapter: a handoff minted for it (docs/auth.md).
 *
 * The alignment the chapter would perform on its own gets there too, but only
 * for news it hasn't seen, by a stamp a second wide — so not for a role given
 * a moment after the chapter last looked and found none. A chapter that has
 * gone away, or that this account may not be in, gives null, and the caller
 * leaves the visitor where it would have anyway.
 */
export async function chapterHandoffUrl(
  context: { cookies: AstroCookies; request: Request; locals: App.Locals },
  userId: string,
  chapterId: string,
  path: string,
): Promise<string | null> {
  const chapter = await getChapterById(env.DB, chapterId);
  if (!chapter || chapter.status !== "active") return null;

  const issued = await issueSsoHandoff(env.DB, userId, chapter.id);
  if (!issued) return null;

  const host = context.request.headers.get("host") ?? "";
  setHandoffNonce(context.cookies, issued.nonce, host, env.ROOT_DOMAIN, issued.hashedToken);

  const origin = context.locals.origins.chapter(chapter.slug);
  return `${origin}/api/auth/sso?${new URLSearchParams({ token: issued.token, return: path })}`;
}
