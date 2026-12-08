import type { APIRoute } from "astro";

/**
 * Whether this browser is signed in, for the main website's header to choose
 * between a Login link and the member menu. The website can't tell for itself:
 * the session cookie is host-only to the accounts host (docs/auth.md).
 *
 * Only reachable on the accounts host, where sessions begin, and readable only
 * by the website's origin (`WEBSITE_ORIGIN`): CORS admits that one origin,
 * with credentials, and no other page can read the answer. The answer is a
 * yes or no and nothing about who, so a menu is all it can ever decide.
 *
 * The cookie reaches this request because the website and the accounts host are
 * the same site (sortitionusa.org); a branch preview's website, on another
 * site, always hears "no".
 */
export const GET: APIRoute = ({ locals, request }) => {
  if (locals.tenant.kind !== "global") return new Response("Not found", { status: 404 });

  const headers = new Headers({
    "Content-Type": "application/json",
    // Signing in or out changes the answer, and no cache may hold one browser's for another.
    "Cache-Control": "no-store",
    Vary: "Origin",
  });
  const website = locals.origins.website();
  if (request.headers.get("origin") === website) {
    headers.set("Access-Control-Allow-Origin", website);
    headers.set("Access-Control-Allow-Credentials", "true");
  }

  return new Response(JSON.stringify({ signedIn: locals.user !== null }), { headers });
};
