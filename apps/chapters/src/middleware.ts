import { env } from "cloudflare:workers";
import type { APIContext, MiddlewareNext } from "astro";
import { defineMiddleware } from "astro:middleware";
import { getUserRoles } from "./lib/db/roles";
import { loadSession } from "./lib/auth/session";
import { isServableHost, resolveTenant, tenantSlug } from "./lib/tenant/resolve";
import { hasChapterAccess } from "./lib/rbac/authorize";
import {
  ADMIN_ALIGNMENT_MAX_AGE_SECONDS,
  DEFAULT_ALIGNMENT_MAX_AGE_SECONDS,
  issueAlignmentTicket,
  nowStamp,
  readAlignmentStamp,
  readHintStamp,
  shouldAlign,
  stampChapterAlignment,
} from "./lib/auth/alignment";
import { embedParentOrigins, tenantCspSource, tenantOrigins } from "./lib/tenant/urls";
import { requiresChapterAccess } from "./lib/chapters/publicPages";
import { canonicalPath } from "./lib/tenant/paths";

/** The one page another site may frame — see embedParentOrigins(). */
const EMBED_PATH = "/embed/chapters";

const GLOBAL_PAGE_PATHS = new Set([
  "/",
  "/login",
  "/signup",
  "/admin",
  "/admin/chapters",
  "/admin/roles",
  EMBED_PATH,
]);

/** Who may frame a response: `frame-ancestors`, source by source. */
const SAME_ORIGIN_ONLY: readonly string[] = ["'self'"];

/**
 * Whether a request is one we can send somewhere else and back without the
 * visitor losing anything.
 *
 * Only top-level page loads qualify. A redirect drops a POST body, so
 * bouncing a form submission would silently discard it; API, media and action
 * requests are either sub-resources of a page that will align on its own or
 * things a redirect would break. Anything not accepting HTML is a fetch, a
 * feed reader or a crawler asking for bytes, not a browser we can navigate.
 */
function isAlignableRequest(request: Request, url: URL): boolean {
  if (request.method !== "GET") return false;
  if (!request.headers.get("accept")?.includes("text/html")) return false;
  if (url.searchParams.has("_action")) return false;
  return !["/api/", "/media/", "/_astro/", "/_image"].some((prefix) => url.pathname.startsWith(prefix));
}

/**
 * The app-wide Content-Security-Policy.
 *
 * Every directive here is enforceable because the app has nothing to grant an
 * exception to: no inline `<script>` (the one that existed passed its data
 * through a `data-` attribute instead — see src/lib/richtext/editor.client.ts),
 * no inline event handlers, no third-party origin but the one chapter pages
 * frame (see frame-src below), and no `<style>` blocks in the served HTML
 * (`build.inlineStylesheets: "never"` keeps Astro's CSS in
 * files under /_astro/). So `script-src 'self'` is the real thing rather than
 * the usual 'unsafe-inline' that makes a policy decorative — an injected
 * `<script>` or `onerror=` doesn't execute.
 *
 * Nonces would buy nothing on top of this. A nonce exists to distinguish the
 * inline scripts you wrote from the ones an attacker injected; with zero
 * inline scripts there's nothing to distinguish, and Astro (7.2) has no nonce
 * plumbing anyway — its own CSP support emits build-time hashes in a <meta>
 * tag, which can't cover a script whose contents vary per request.
 *
 * `style-src-attr 'unsafe-inline'` is the one concession: the pages use
 * `style="..."` attributes and ProseMirror sets more at runtime, and no nonce
 * or hash can cover a style *attribute*. It's scoped to attributes so
 * `style-src` still refuses inline `<style>` elements, and style injection
 * without script injection is a defacement/exfil-by-CSS risk, not code
 * execution — the directive that matters for XSS is script-src.
 *
 * frame-ancestors closes the two gaps `SameSite=Lax` alone leaves. Lax is what
 * currently keeps a framed page harmless — the session cookie isn't sent
 * cross-site, so an embedded copy of /admin renders logged-out — but that's a
 * side effect of a cookie attribute, not a framing decision: widening the
 * cookie to `SameSite=None` for any reason would silently make every
 * authenticated page clickjackable. Lax also treats sibling subdomains as
 * same-site, so it wouldn't stop one chapter's subdomain framing another's
 * admin; CSP `'self'` is per-origin and does stop that.
 *
 * The chapters embed is the one page framed from elsewhere, and its parent
 * is the organization's site at the root domain — same-site, so Lax *does*
 * send the session into that frame. That is why the exception is one page,
 * chosen in route() below, rather than a wider policy.
 *
 * The skins (packages/skins) name Google Fonts families, and a skin's
 * stylesheet imports them from Google: style-src admits that one stylesheet
 * host and font-src the one host it serves the files from. Neither can run
 * script, so script-src stays 'self' alone.
 *
 * frame-src names the one thing a chapter page now embeds: its own linked
 * Google Calendar (src/lib/events/googleCalendar.ts). Scoped to that exact
 * host rather than widened generally, the same way form-action is widened
 * only to this app's own tenants and no further.
 */
function contentSecurityPolicy(tenantSource: string, frameAncestors: readonly string[]): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    "style-src-attr 'unsafe-inline'",
    "img-src 'self'",
    "font-src 'self' https://fonts.gstatic.com",
    "connect-src 'self'",
    "frame-src https://calendar.google.com",
    `frame-ancestors ${frameAncestors.join(" ")}`,
    // A `<base>` injected into a page would silently repoint every relative
    // form action and link, including the login POST.
    "base-uri 'none'",
    "object-src 'none'",
    // Our own tenants as well as 'self', because logging in and out answer a
    // POST with a redirect to a sibling host — see tenantCspSource().
    `form-action 'self' ${tenantSource}`,
  ].join("; ");
}

function securityHeaders(tenantSource: string, frameAncestors: readonly string[]): Record<string, string> {
  const sameOriginOnly = frameAncestors.join(" ") === SAME_ORIGIN_ONLY.join(" ");
  return {
    "Content-Security-Policy": contentSecurityPolicy(tenantSource, frameAncestors),
    // Legacy companion for anything that predates frame-ancestors support.
    // It has no way to name another origin, so a page another site may frame
    // goes without it: SAMEORIGIN there would refuse the one parent the
    // policy admits, in any browser that still reads it.
    ...(sameOriginOnly ? { "X-Frame-Options": "SAMEORIGIN" } : {}),
    // Uploads are served back from our own origin (src/pages/media), so a file
    // whose bytes a browser might re-interpret as HTML must never be sniffed.
    // The media route sets this itself too; here it covers everything else.
    "X-Content-Type-Options": "nosniff",
    // Magic-link and handoff URLs carry live tokens. strict-origin keeps the
    // full URL from leaving the origin, while still sending an Origin on our
    // own POSTs — "no-referrer" makes browsers send `Origin: null`, which
    // Astro's checkOrigin then rejects.
    "Referrer-Policy": "strict-origin-when-cross-origin",
    // None of these are used anywhere in the app.
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    // Severs window.opener for anything we open or that opens us, so a popup
    // can't navigate an authenticated tab.
    "Cross-Origin-Opener-Policy": "same-origin",
    // No Strict-Transport-Security here: it's set at the Cloudflare edge, which
    // covers the whole zone rather than just what this Worker answers.
  };
}

/**
 * Applies the app-wide security headers to every response.
 *
 * A route that sets a header itself owns it and is not downgraded here — see
 * src/lib/auth/accountSwitch.ts, which sets a stricter policy of its own. Note
 * that this is per header, not per directive: a route that sets its own
 * `Content-Security-Policy` replaces the whole policy above, so it has to
 * restate everything it still wants.
 */
function withSecurityHeaders(
  response: Response,
  tenantSource: string,
  frameAncestors: readonly string[],
): Response {
  // Headers on responses this Worker didn't build itself (static assets
  // served via the ASSETS binding) are immutable in the Workers runtime, so
  // copy rather than mutate in place. Null-body statuses stay null-bodied.
  const headers = new Headers(response.headers);

  for (const [name, value] of Object.entries(securityHeaders(tenantSource, frameAncestors))) {
    if (!headers.has(name)) headers.set(name, value);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/** Every return path funnels through onRequest's single wrapper below, so a
 * new branch added here can't quietly ship without the security headers.
 *
 * "Every response this middleware produces" is not the same as every response
 * the Worker produces: Astro puts its own internal middleware ahead of this
 * one (`internalMiddlewares.unshift(createOriginCheckMiddleware())`), and that
 * returns its 403 without ever calling next(), as do framework-rendered error
 * pages. Those responses go out without these headers. They carry no
 * authenticated content — a plain-text 403 and error pages — so the gap is
 * cosmetic, but it is a gap, and it can't be closed from user middleware. */
async function route(
  context: APIContext,
  next: MiddlewareNext,
  framing: { ancestors: readonly string[] },
): Promise<Response> {
  const { locals, request, cookies, url } = context;
  const db = env.DB;

  // /global/* is only ever an internal rewrite target, reached via next(path),
  // which doesn't re-enter this middleware.
  if (url.pathname === "/global" || url.pathname.startsWith("/global/")) {
    return new Response("Not found", { status: 404 });
  }

  const host = request.headers.get("host") ?? "";
  // Hostnames nobody routed here get nothing at all — not a tenant, not the
  // tenant-unavailable page. A deployed Worker also answers on Cloudflare's
  // own preview URL for each version, where ROOT_DOMAIN still names
  // production and every cross-tenant redirect would walk the visitor back
  // out to it. See isServableHost().
  if (!isServableHost(host, env.ROOT_DOMAIN)) {
    return new Response("Not found", { status: 404 });
  }

  // Dev/test-only escape hatch so Playwright can exercise different chapters
  // and the global tenant without real DNS. `ENABLE_DEV_TENANT_HEADER` is
  // never set in the deployed Worker's config — only passed via `--var` when
  // launching `wrangler dev` for e2e tests — so this header is inert (and
  // therefore not a host-header spoofing vector) in production.
  const devOverrideSlug =
    env.ENABLE_DEV_TENANT_HEADER === "true"
      ? (request.headers.get("x-dev-chapter-slug") ?? undefined)
      : undefined;
  const slug = devOverrideSlug ?? tenantSlug(host, env.ROOT_DOMAIN, env.PREVIEW_HOST_PREFIX);
  const tenant = await resolveTenant(db, slug, env.GLOBAL_ADMIN_SUBDOMAIN);
  locals.tenant = tenant;
  locals.origins = tenantOrigins(url, {
    rootDomain: env.ROOT_DOMAIN,
    globalSubdomain: env.GLOBAL_ADMIN_SUBDOMAIN,
    previewPrefix: env.PREVIEW_HOST_PREFIX,
  });

  const loaded = await loadSession(db, cookies, host, { waitUntil: (p) => locals.cfContext.waitUntil(p) });
  locals.user = loaded?.user ?? null;
  locals.roles = loaded ? await getUserRoles(db, loaded.user.id) : [];

  // Don't expose the names of actions to anonymous users. Astro validates an
  // action's input before its handler runs, so a 400 would confirm the action
  // exists before any capability check gets to speak; 404 matches what an
  // unknown name returns. Nothing in the app calls actions over RPC — the
  // forms all submit through `?_action=` — so this route is dead surface.
  if (url.pathname.startsWith("/_actions/") && !locals.user) {
    return new Response("Not found", { status: 404 });
  }

  // Rewrites go through `next(path)` rather than `context.rewrite(path)`:
  // rewrite() restarts the pipeline from the top, which skips Astro's
  // downstream action middleware entirely — every global-admin form POST
  // would re-render the page without ever running its action. next(path)
  // reroutes while continuing the existing chain.
  //
  // The query string has to be carried across too, or Astro loses its
  // `?_action=` marker (and flags like `?sent=1` on the login page).
  if (tenant.kind === "not_found") {
    return next("/tenant-unavailable");
  }

  if (tenant.kind === "global") {
    // Only these top-level pages have a src/pages/global/* counterpart to
    // remap to. Everything else (api/*, media/*, _actions/*, ...) is shared
    // infrastructure that already branches on locals.tenant.kind itself and
    // must pass through untouched.
    // Canonicalized for the same reason the chapter gate is: /admin and
    // /admin/ are one route to Astro and two strings to a Set. Missing the
    // table isn't a hole here — the path falls through to the chapter route of
    // the same name, which 404s on a host that has no chapter, and a
    // capability asked with no chapter in scope admits only a global admin
    // (src/lib/rbac/authorize.ts). It is a global admin typing their own
    // admin URL with a trailing slash and being told it doesn't exist.
    const globalPath = canonicalPath(url.pathname);
    if (GLOBAL_PAGE_PATHS.has(globalPath)) {
      // Decided here, on the canonical path of a request the global host is
      // answering, and nowhere looser: the embed is framable because it
      // carries nothing a click could be tricked into but asking for a
      // sign-in link (see src/pages/global/embed/chapters.astro). A chapter
      // page, or any other global one, keeps 'self'.
      if (globalPath === EMBED_PATH) {
        framing.ancestors = [...SAME_ORIGIN_ONLY, ...embedParentOrigins(env.ROOT_DOMAIN)];
      }
      const basePath = globalPath === "/" ? "/global" : `/global${globalPath}`;
      return next(`${basePath}${url.search}`);
    }
    return next();
  }

  // Bring this chapter into step with the global host if anything has
  // happened there since it last looked — see src/lib/auth/alignment.ts. The
  // stamp is written before leaving, so an alignment that fails, is refused,
  // or never comes back still counts as tried and can't loop.
  if (isAlignableRequest(request, url)) {
    const align = shouldAlign({
      hint: readHintStamp(cookies),
      chapterStamp: readAlignmentStamp(cookies),
      hasSession: locals.user !== null,
      maxAgeSeconds: url.pathname.startsWith("/admin")
        ? ADMIN_ALIGNMENT_MAX_AGE_SECONDS
        : DEFAULT_ALIGNMENT_MAX_AGE_SECONDS,
      now: nowStamp(),
    });

    if (align) {
      stampChapterAlignment(cookies);
      const params = new URLSearchParams({
        chapter: tenant.chapter.slug,
        return: `${url.pathname}${url.search}`,
        ticket: issueAlignmentTicket(cookies),
      });
      const globalOrigin = locals.origins.global();
      return context.redirect(`${globalOrigin}/api/auth/align?${params}`, 302);
    }
  }

  // Default-deny: on a members-only chapter every page is closed to a
  // non-member except the handful that are how someone stops being anonymous.
  // Asked the other way round — a list of pages to close — the rule reads the
  // same and behaves as its opposite, because a page nobody listed is public.
  // See src/lib/chapters/publicPages.ts.
  if (tenant.chapter.visibility === "members_only" && requiresChapterAccess(url.pathname)) {
    if (!hasChapterAccess(locals.roles, tenant.chapter.id)) {
      return context.redirect("/login");
    }
  }

  return next();
}

export const onRequest = defineMiddleware(async (context, next) => {
  // A prerendered route is a file built once and served as a static asset,
  // which never reaches the Worker, so it has no tenant, session or headers
  // to give it. This runs only at build time: at request time no route is
  // prerendered.
  if (context.isPrerendered) return next();
  const tenantSource = tenantCspSource(context.url, env.ROOT_DOMAIN);
  const framing = { ancestors: SAME_ORIGIN_ONLY };
  const response = await route(context, next, framing);
  return withSecurityHeaders(response, tenantSource, framing.ancestors);
});
