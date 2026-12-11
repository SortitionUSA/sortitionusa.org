import { env } from "cloudflare:workers";
import type { APIContext, MiddlewareNext } from "astro";
import { defineMiddleware } from "astro:middleware";
import { getUserRoles } from "@sortitionusa/accounts/db/roles";
import { findOrCreateUser } from "@sortitionusa/accounts/db/users";
import { DEV_VIEW_AS_COOKIE, DEV_VIEWER_EMAIL, readDevView, viewAs } from "./lib/auth/devViewAs";
import { loadSession } from "@sortitionusa/accounts/auth/session";
import { isServableHost, resolveTenant, tenantSlug } from "./lib/tenant/resolve";
import { hasChapterAccess } from "@sortitionusa/accounts/rbac/authorize";
import { alignmentRedirect } from "@sortitionusa/accounts/auth/alignment";
import { originsFor, tenantCspSource } from "./lib/tenant/urls";
import { isNonPageRequest, movedTo, requiresChapterAccess } from "./lib/chapters/publicPages";
import { canonicalPath } from "@sortitionusa/accounts/tenant/paths";
import { withSecurityHeaders } from "@sortitionusa/accounts/http/securityHeaders";

const GLOBAL_PAGE_PATHS = new Set(["/", "/login", "/signup"]);

/**
 * The main website's account pages (apps/website): the global admin and
 * becoming a member. Sent on from here rather than left to 404, because a
 * login's return path is a path of this host's (docs/auth.md), and so are the
 * links and bookmarks that name them here.
 */
function isWebsitePage(path: string): boolean {
  return path === "/join" || path === "/admin" || path.startsWith("/admin/");
}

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
  return !isNonPageRequest(canonicalPath(url.pathname));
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
  locals.origins = originsFor(url, env);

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
  // downstream action middleware entirely — a form POST to a rewritten page
  // would re-render it without ever running its action. next(path)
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
    // Canonicalized for the same reason the chapter gate is: /login and
    // /login/ are one route to Astro and two strings to a Set. Missing the
    // table isn't a hole here — the path falls through to the chapter route of
    // the same name, which 404s on a host that has no chapter, and a
    // capability asked with no chapter in scope admits only a global admin
    // (src/lib/rbac/authorize.ts). It is someone typing a URL with a trailing
    // slash and being told it doesn't exist.
    const globalPath = canonicalPath(url.pathname);
    if (isWebsitePage(globalPath)) {
      return context.redirect(`${locals.origins.website()}${globalPath}${url.search}`, 302);
    }
    if (GLOBAL_PAGE_PATHS.has(globalPath)) {
      // The root is src/pages/global/index.astro, which sends each visitor
      // on according to who they are.
      const basePath = globalPath === "/" ? "/global" : `/global${globalPath}`;
      return next(`${basePath}${url.search}`);
    }
    return next();
  }

  const moved = movedTo(url.pathname);
  if (moved) return context.redirect(moved, 301);

  // Bring this chapter into step with the accounts host if anything has
  // happened there since it last looked — see packages/accounts'
  // auth/alignment.ts.
  if (isAlignableRequest(request, url)) {
    const location = alignmentRedirect({
      cookies,
      hasSession: locals.user !== null,
      admin: url.pathname.startsWith("/settings"),
      accountsOrigin: locals.origins.global(),
      destination: { chapter: tenant.chapter.slug },
      returnTo: `${url.pathname}${url.search}`,
    });
    if (location) return context.redirect(location, 302);
  }

  // Local development only: see the chapter as the testing banner's switcher picked
  // (lib/auth/devViewAs.ts). After alignment, which must see the real session.
  const devView = env.DEPLOYMENT === "local" ? readDevView(cookies.get(DEV_VIEW_AS_COOKIE)?.value) : null;
  if (devView) {
    const viewer =
      locals.user ?? (devView === "logged-out" ? null : await findOrCreateUser(db, DEV_VIEWER_EMAIL));
    Object.assign(locals, viewAs(devView, viewer, tenant.chapter.id));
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
  const tenantSource = tenantCspSource(context.url, env.ROOT_DOMAIN, env.WEBSITE_ORIGIN);
  const response = await route(context, next);
  return withSecurityHeaders(response, {
    formAction: tenantSource,
    // Logging in to a chapter shows its logo, which only its own host serves.
    images: context.locals.tenant?.kind === "global" ? tenantSource : undefined,
    frame: "https://calendar.google.com",
  });
});
