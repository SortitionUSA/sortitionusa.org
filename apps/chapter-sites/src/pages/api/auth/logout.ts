import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { destroyAllSessions, destroySession } from "../../../lib/auth/session";
import { stampChapterAlignment, stampGlobalAuthEvent } from "../../../lib/auth/alignment";
import { globalHostname, siblingOrigin } from "../../../lib/tenant/urls";

/**
 * Logging out ends every session this user holds, everywhere — see
 * deleteAllSessionsForUser(). A chapter-scoped logout would not survive the
 * next page load: alignment would see the global host still signed in and put
 * the session straight back.
 *
 * The mutation happens here, on a POST that `security.checkOrigin` covers,
 * rather than on the global host. Sending the browser there to *perform* the
 * logout would mean a GET that ends a session, i.e. an `<img src>` away from
 * logout CSRF. The hop to the global host afterwards only stamps the hint, so
 * it stays safely idempotent — and the global host's own now-dead cookie is
 * cleared by loadSession() on that same request.
 */
export const POST: APIRoute = async ({ cookies, locals, url, request }) => {
  const user = locals.user;
  if (user) {
    await destroyAllSessions(env.DB, cookies, user.id);
  } else {
    // No session to revoke, but a stale cookie might still be sitting here.
    await destroySession(env.DB, cookies);
  }

  if (locals.tenant.kind === "chapter") {
    stampChapterAlignment(cookies);
    const globalOrigin = siblingOrigin(url, globalHostname(env.GLOBAL_ADMIN_SUBDOMAIN, env.ROOT_DOMAIN));
    const params = new URLSearchParams({ chapter: locals.tenant.chapter.slug });
    return new Response(null, {
      status: 302,
      headers: { Location: `${globalOrigin}/api/auth/logged-out?${params}` },
    });
  }

  stampGlobalAuthEvent(cookies, request.headers.get("host") ?? "", env.ROOT_DOMAIN);
  return new Response(null, { status: 302, headers: { Location: "/" } });
};
