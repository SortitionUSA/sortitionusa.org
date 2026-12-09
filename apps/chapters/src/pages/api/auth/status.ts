import type { APIRoute } from "astro";
import { personOf } from "@sortitionusa/accounts/accounts/photos";

/**
 * Whether this browser is signed in, and as whom, for the main website's
 * header: a Login link, or the member menu and the account menu, which names
 * who is signed in as every other site's header does — their public name and
 * photo, and their address. The website can't tell for itself: the session
 * cookie is host-only to the accounts host (docs/auth.md).
 *
 * Only reachable on the accounts host, where sessions begin, and readable only
 * by the website's origin (`WEBSITE_ORIGIN`): CORS admits that one origin,
 * with credentials, and no other page can read the answer. It says no more
 * than the website's own admin pages show the same person about themselves.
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

  const { user } = locals;
  // The photo's path is the website's too: it serves account photos at the same /photos/.
  const body = user
    ? { signedIn: true, account: { email: user.email, ...personOf(user) } }
    : { signedIn: false };
  return new Response(JSON.stringify(body), { headers });
};
