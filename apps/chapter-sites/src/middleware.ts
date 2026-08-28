import { env } from "cloudflare:workers";
import type { APIContext, MiddlewareNext } from "astro";
import { defineMiddleware } from "astro:middleware";
import { getUserRoles } from "./lib/db/roles";
import { loadSession } from "./lib/auth/session";
import { resolveTenant } from "./lib/tenant/resolve";
import { hasChapterAccess } from "./lib/rbac/authorize";

const GLOBAL_PAGE_PATHS = new Set(["/", "/login", "/chapters", "/roles"]);

/**
 * The app-wide Content-Security-Policy.
 *
 * Every directive here is enforceable because the app has nothing to grant an
 * exception to: no inline `<script>` (the one that existed passed its data
 * through a `data-` attribute instead — see src/lib/richtext/editor.client.ts),
 * no inline event handlers, no third-party origins, and no `<style>` blocks in
 * the served HTML (`build.inlineStylesheets: "never"` keeps Astro's CSS in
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
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "style-src-attr 'unsafe-inline'",
  "img-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  // Nothing here embeds anything, and nothing should embed us cross-origin.
  "frame-src 'none'",
  "frame-ancestors 'self'",
  // A `<base>` injected into a page would silently repoint every relative
  // form action and link, including the login POST.
  "base-uri 'none'",
  "object-src 'none'",
  // Every mutation is a same-origin form POST, so a form injected into a page
  // can't ship what the user types to another origin.
  "form-action 'self'",
].join("; ");

const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy": CONTENT_SECURITY_POLICY,
  // Legacy companion for anything that predates frame-ancestors support.
  "X-Frame-Options": "SAMEORIGIN",
  // Uploads are served back from our own origin (src/pages/media), so a file
  // whose bytes a browser might re-interpret as HTML must never be sniffed.
  // The media route sets this itself too; here it covers everything else.
  "X-Content-Type-Options": "nosniff",
  // Magic-link and handoff URLs carry live tokens. Same-origin keeps the full
  // URL from leaving the origin, while still sending an Origin on our own
  // POSTs — "no-referrer" makes browsers send `Origin: null`, which Astro's
  // checkOrigin then rejects.
  "Referrer-Policy": "strict-origin-when-cross-origin",
  // None of these are used anywhere in the app.
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  // Severs window.opener for anything we open or that opens us, so a popup
  // can't navigate an authenticated tab.
  "Cross-Origin-Opener-Policy": "same-origin",
  // No Strict-Transport-Security here: it's set at the Cloudflare edge, which
  // covers the whole zone rather than just what this Worker answers.
};

/**
 * Applies the app-wide security headers to every response.
 *
 * A route that sets a header itself owns it and is not downgraded here — see
 * src/lib/auth/accountSwitch.ts, which sets a stricter policy of its own. Note
 * that this is per header, not per directive: a route that sets its own
 * `Content-Security-Policy` replaces the whole policy above, so it has to
 * restate everything it still wants.
 */
function withSecurityHeaders(response: Response): Response {
  // Headers on responses this Worker didn't build itself (static assets
  // served via the ASSETS binding) are immutable in the Workers runtime, so
  // copy rather than mutate in place. Null-body statuses stay null-bodied.
  const headers = new Headers(response.headers);

  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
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
async function route(context: APIContext, next: MiddlewareNext): Promise<Response> {
  const { locals, request, cookies, url } = context;
  const db = env.DB;

  // /global/* is only ever an internal rewrite target, reached via next(path),
  // which doesn't re-enter this middleware.
  if (url.pathname === "/global" || url.pathname.startsWith("/global/")) {
    return new Response("Not found", { status: 404 });
  }

  const host = request.headers.get("host") ?? "";
  // Dev/test-only escape hatch so Playwright can exercise different chapters
  // and the global tenant without real DNS. `ENABLE_DEV_TENANT_HEADER` is
  // never set in the deployed Worker's config — only passed via `--var` when
  // launching `wrangler dev` for e2e tests — so this header is inert (and
  // therefore not a host-header spoofing vector) in production.
  const devOverrideSlug =
    env.ENABLE_DEV_TENANT_HEADER === "true"
      ? (request.headers.get("x-dev-chapter-slug") ?? undefined)
      : undefined;
  const tenant = await resolveTenant(db, host, env.ROOT_DOMAIN, env.GLOBAL_ADMIN_SUBDOMAIN, devOverrideSlug);
  locals.tenant = tenant;

  const loaded = await loadSession(db, cookies, host, { waitUntil: (p) => locals.cfContext.waitUntil(p) });
  locals.user = loaded?.user ?? null;
  locals.roles = loaded ? await getUserRoles(db, loaded.user.id) : [];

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
    if (GLOBAL_PAGE_PATHS.has(url.pathname)) {
      const basePath = url.pathname === "/" ? "/global" : `/global${url.pathname}`;
      return next(`${basePath}${url.search}`);
    }
    return next();
  }

  const isPublicPath = url.pathname === "/" || url.pathname === "/location";
  if (tenant.chapter.visibility === "members_only" && isPublicPath) {
    if (!hasChapterAccess(locals.roles, tenant.chapter.id)) {
      return context.redirect("/login");
    }
  }

  return next();
}

export const onRequest = defineMiddleware(async (context, next) => {
  return withSecurityHeaders(await route(context, next));
});
