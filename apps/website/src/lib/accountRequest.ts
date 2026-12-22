import { env } from "cloudflare:workers";
import type { APIContext, MiddlewareNext } from "astro";
import { loadSession } from "@sortitionusa/accounts/auth/session";
import { alignmentRedirect } from "@sortitionusa/accounts/auth/alignment";
import { WEBSITE_DESTINATION } from "@sortitionusa/accounts/auth/sso";
import { withSecurityHeaders } from "@sortitionusa/accounts/http/securityHeaders";
import { getUserRoles } from "@sortitionusa/accounts/db/roles";
import { accountsOrigin, siblingCspSource } from "./accounts";
import { TURNSTILE_ORIGIN } from "./turnstile";
import { GOOGLE_CALENDAR_ORIGIN } from "./calendar";
import { SENDER_SOURCES } from "./invite";

/**
 * Whether a request is one we can send to the accounts host and back without the visitor
 * losing anything: a top-level page load, as chapters reads it (apps/chapters'
 * src/middleware.ts). A redirect drops a POST body, and an API or action request isn't a page.
 */
function isPageLoad(request: Request, url: URL, path: string): boolean {
  if (request.method !== "GET") return false;
  if (!request.headers.get("accept")?.includes("text/html")) return false;
  if (url.searchParams.has("_action")) return false;
  return !path.startsWith("/api/") && !path.startsWith("/_actions/");
}

async function route(context: APIContext, next: MiddlewareNext, path: string): Promise<Response> {
  const { locals, request, cookies, url } = context;

  const loaded = await loadSession(env.DB, cookies, request.headers.get("host") ?? "", {
    waitUntil: (promise) => locals.cfContext.waitUntil(promise),
  });
  locals.user = loaded?.user ?? null;
  locals.roles = loaded ? await getUserRoles(env.DB, loaded.user.id) : [];

  // Nothing calls an action over RPC — the forms submit through `?_action=` — so to someone
  // signed out the route is surface that would only confirm an action's name.
  if (path.startsWith("/_actions/") && !locals.user) return new Response("Not found", { status: 404 });

  // Follow the accounts host, as a chapter does (packages/accounts' auth/alignment.ts): when it
  // has signed someone in or out since this site last looked, go and ask it who, if anyone, is
  // signed in. A session here only ever comes from that round trip.
  if (isPageLoad(request, url, path)) {
    const location = alignmentRedirect({
      cookies,
      hasSession: locals.user !== null,
      admin: path.startsWith("/admin"),
      accountsOrigin: accountsOrigin(),
      destination: WEBSITE_DESTINATION,
      returnTo: `${url.pathname}${url.search}`,
    });
    if (location) return context.redirect(location, 302);
  }

  const response = await next();
  // A page's door (./signedIn.ts) refuses in plain text; a visitor is shown the error page.
  return response.status === 403 && isPageLoad(request, url, path) ? next("/403") : response;
}

/**
 * An account page's request (src/middleware.ts): its session loaded, aligned with the accounts
 * host, and answered under the headers chapters' pages are (packages/accounts'
 * http/securityHeaders.ts). `form-action` admits the accounts host and the chapters, since
 * logging out and becoming a member answer a POST with a redirect to one, and on /invite the
 * email services an invite opens, which its POST redirects to without a script.
 */
export async function accountRequest(
  context: APIContext,
  next: MiddlewareNext,
  path: string,
): Promise<Response> {
  const response = withSecurityHeaders(await route(context, next, path), {
    formAction: path === "/invite" ? `${siblingCspSource()} ${SENDER_SOURCES}` : siblingCspSource(),
    // The site's header asks the accounts host whether anyone is signed in, to pick its menu
    // (src/components/Header.astro), on /join as on every other page.
    connect: accountsOrigin(),
    // Joining and inviting are checked by Turnstile (packages/accounts' http/securityHeaders.ts,
    // `script`), and the members' home embeds the organization's Google calendar.
    ...((path === "/join" || path === "/invite") && { script: TURNSTILE_ORIGIN, frame: TURNSTILE_ORIGIN }),
    ...(path === "/members" && { frame: GOOGLE_CALENDAR_ORIGIN }),
  });
  // What someone signed in is shown is theirs alone.
  if (!response.headers.has("Cache-Control")) response.headers.set("Cache-Control", "private, no-store");
  return response;
}
