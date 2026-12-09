import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { destroyAllSessions, destroySession } from "@sortitionusa/accounts/auth/session";
import { stampAlignment, stampGlobalAuthEvent } from "@sortitionusa/accounts/auth/alignment";

/**
 * Logging out ends every session this user holds, everywhere — see
 * deleteAllSessionsForUser(). A chapter-scoped logout would not survive the
 * next page load: alignment would see the accounts host still signed in and put
 * the session straight back.
 *
 * The mutation happens here, on a POST that `security.checkOrigin` covers,
 * rather than on the accounts host. Sending the browser there to *perform* the
 * logout would mean a GET that ends a session, i.e. an `<img src>` away from
 * logout CSRF. The hop to the accounts host afterwards only stamps the hint, so
 * it stays safely idempotent — and the accounts host's own now-dead cookie is
 * cleared by loadSession() on that same request.
 */
export const POST: APIRoute = async ({ cookies, locals, request }) => {
  const user = locals.user;
  if (user) {
    await destroyAllSessions(env.DB, cookies, user.id);
  } else {
    // No session to revoke, but a stale cookie might still be sitting here.
    await destroySession(env.DB, cookies);
  }

  if (locals.tenant.kind === "chapter") {
    stampAlignment(cookies);
    const globalOrigin = locals.origins.global();
    const params = new URLSearchParams({ chapter: locals.tenant.chapter.slug });
    return new Response(null, {
      status: 302,
      headers: { Location: `${globalOrigin}/api/auth/logged-out?${params}` },
    });
  }

  stampGlobalAuthEvent(cookies, request.headers.get("host") ?? "", env.ROOT_DOMAIN);
  return new Response(null, { status: 302, headers: { Location: "/" } });
};
