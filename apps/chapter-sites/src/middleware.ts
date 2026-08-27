import { env } from "cloudflare:workers";
import type { APIContext, MiddlewareNext } from "astro";
import { defineMiddleware } from "astro:middleware";
import { getUserRoles } from "./lib/db/roles";
import { loadSession } from "./lib/auth/session";
import { resolveTenant } from "./lib/tenant/resolve";
import { hasChapterAccess } from "./lib/rbac/authorize";

const GLOBAL_PAGE_PATHS = new Set(["/", "/login", "/chapters", "/roles"]);

/**
 * Denies cross-origin framing on every response.
 *
 * Nothing here embeds itself, so `'self'` costs nothing and closes the two
 * gaps that `SameSite=Lax` alone leaves. Lax is what currently keeps a framed
 * page harmless — the session cookie isn't sent cross-site, so an embedded
 * copy of /admin renders logged-out — but that's a side effect of a cookie
 * attribute, not a framing decision: widening the cookie to `SameSite=None`
 * for any reason would silently make every authenticated page clickjackable.
 * Lax also treats sibling subdomains as same-site, so it wouldn't stop one
 * chapter's subdomain framing another's admin; CSP `'self'` is per-origin and
 * does stop that.
 *
 * Routes needing something stricter set it themselves and are not downgraded
 * here — see src/lib/auth/accountSwitch.ts, which uses 'none'.
 */
function withFramingPolicy(response: Response): Response {
  // Headers on responses this Worker didn't build itself (static assets
  // served via the ASSETS binding) are immutable in the Workers runtime, so
  // copy rather than mutate in place. Null-body statuses stay null-bodied.
  const headers = new Headers(response.headers);

  if (!headers.has("Content-Security-Policy")) {
    headers.set("Content-Security-Policy", "frame-ancestors 'self'");
  }
  // Legacy companion for anything that predates frame-ancestors support.
  if (!headers.has("X-Frame-Options")) {
    headers.set("X-Frame-Options", "SAMEORIGIN");
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/** Every return path funnels through onRequest's single wrapper below, so a
 * new branch added here can't quietly ship without the framing policy.
 *
 * "Every response this middleware produces" is not the same as every response
 * the Worker produces: Astro puts its own internal middleware ahead of this
 * one (`internalMiddlewares.unshift(createOriginCheckMiddleware())`), and that
 * returns its 403 without ever calling next(), as do framework-rendered error
 * pages. Those responses go out unframed-policy. They carry no authenticated
 * content — a plain-text 403 and error pages — so the gap is cosmetic, but it
 * is a gap, and it can't be closed from user middleware. */
async function route(context: APIContext, next: MiddlewareNext): Promise<Response> {
  const { locals, request, cookies, url } = context;
  const db = env.DB;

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
  return withFramingPolicy(await route(context, next));
});
