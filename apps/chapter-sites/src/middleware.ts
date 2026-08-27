import { env } from "cloudflare:workers";
import { defineMiddleware } from "astro:middleware";
import { getUserRoles } from "./lib/db/roles";
import { loadSession } from "./lib/auth/session";
import { resolveTenant } from "./lib/tenant/resolve";
import { hasChapterAccess } from "./lib/rbac/authorize";

const GLOBAL_PAGE_PATHS = new Set(["/", "/login", "/chapters", "/roles"]);

export const onRequest = defineMiddleware(async (context, next) => {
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
});
