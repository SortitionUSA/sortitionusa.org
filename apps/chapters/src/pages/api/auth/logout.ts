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
 *
 * The main website's static pages log out here too, on the accounts host, from
 * a script: they hold no session of their own to end, and this is where the
 * one to end is. That POST is JSON, which `checkOrigin` leaves to CORS: the
 * browser asks first (OPTIONS, below), and only the website's origin is told
 * yes. The origin is checked here as well, for every POST: this host's own, or
 * the website's. A request with no Origin isn't a browser's, so it carries
 * nobody's cookie to end.
 */
const corsFor = (website: string) => ({
  "Access-Control-Allow-Origin": website,
  "Access-Control-Allow-Credentials": "true",
  Vary: "Origin",
});

/** The browser's question before the website's JSON POST: yes for the website, and no one else. */
export const OPTIONS: APIRoute = ({ locals, request }) => {
  const website = locals.origins.website();
  if (request.headers.get("origin") !== website) return new Response(null, { status: 403 });
  return new Response(null, {
    status: 204,
    headers: {
      ...corsFor(website),
      "Access-Control-Allow-Methods": "POST",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
};

export const POST: APIRoute = async ({ cookies, locals, request }) => {
  const origin = request.headers.get("origin");
  const website = locals.origins.website();
  if (origin && origin !== new URL(request.url).origin && origin !== website) {
    return new Response("Forbidden", { status: 403 });
  }
  const cors: Record<string, string> = origin === website ? corsFor(website) : {};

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
      headers: { Location: `${globalOrigin}/api/auth/logged-out?${params}`, ...cors },
    });
  }

  stampGlobalAuthEvent(cookies, request.headers.get("host") ?? "", env.ROOT_DOMAIN);
  return new Response(null, { status: 302, headers: { Location: "/", ...cors } });
};
