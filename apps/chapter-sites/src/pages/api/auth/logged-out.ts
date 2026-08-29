import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { getChapterBySlug } from "../../../lib/db/chapters";
import { stampGlobalAuthEvent } from "../../../lib/auth/alignment";
import { chapterHostname, siblingOrigin } from "../../../lib/tenant/urls";

/**
 * The global host's half of a logout that started on a chapter.
 *
 * Deliberately does nothing but stamp: the sessions are already gone (the
 * chapter's POST deleted every row for the user), and this host's own cookie
 * is cleared by loadSession() when it fails to validate. That's what makes it
 * safe as a GET — the worst a forged request can do is provoke one alignment
 * round trip in the browser it's aimed at.
 *
 * Stamping is not optional, though: without it every chapter would keep
 * thinking it was in step and would never notice the logout.
 */
export const GET: APIRoute = async ({ locals, url, cookies, request }) => {
  if (locals.tenant.kind !== "global") return new Response("Not found", { status: 404 });

  stampGlobalAuthEvent(cookies, request.headers.get("host") ?? "", env.ROOT_DOMAIN);

  const slug = url.searchParams.get("chapter");
  const chapter = slug ? await getChapterBySlug(env.DB, slug) : null;
  const target =
    chapter && chapter.status === "active"
      ? `${siblingOrigin(url, chapterHostname(chapter.slug, env.ROOT_DOMAIN))}/`
      : "/";

  return new Response(null, { status: 302, headers: { Location: target } });
};
