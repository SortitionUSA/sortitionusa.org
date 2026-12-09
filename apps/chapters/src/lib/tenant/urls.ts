import { crossHostScheme } from "@sortitionusa/accounts/tenant/returnPath";

export { safeReturnPath } from "@sortitionusa/accounts/tenant/returnPath";

/**
 * Builds URLs pointing at a sibling tenant, and sanitizes the paths that
 * travel between them.
 *
 * Every hop in the session-alignment flow (docs/auth.md) leaves one host and
 * lands on another, carrying the path the visitor was originally trying to
 * reach. Both halves of that are attacker-reachable — the chapter comes from a
 * query parameter and so does the path — so neither is ever concatenated into
 * a redirect without going through here.
 */

/**
 * The origin of `targetHostname`, as reached from the request being handled.
 *
 * The scheme comes from crossHostScheme rather than the request — see there
 * for why the request is not to be believed. The port does come from the
 * request: deployments serve every tenant on the default port, but the dev
 * server puts them all on one non-default one, and dropping it would send the
 * browser to a server that isn't there.
 */
function siblingOrigin(currentUrl: URL, rootDomain: string, targetHostname: string): string {
  const port = currentUrl.port ? `:${currentUrl.port}` : "";
  return `${crossHostScheme(rootDomain)}//${targetHostname}${port}`;
}

/**
 * Where this deployment's tenants live, as reached from the request in hand.
 *
 * Bound to a request and built once per one (`locals.origins`) rather than
 * exposed as a hostname function each caller assembles, because under a
 * preview prefix the two spellings differ by a label: a caller that composed
 * `<slug>.<ROOT_DOMAIN>` itself would send the visitor to a hostname no
 * preview answers on — and would do it from whichever one of a dozen redirects
 * was overlooked, which is not a thing review catches twice.
 */
export interface TenantOrigins {
  /** A chapter's own site. */
  chapter(slug: string): string;
  /** The global admin site, where all authentication happens. */
  global(): string;
  /**
   * The organization's main website (apps/website) — where the chapter map
   * is. Not this app, so nothing about this request says where it is: each
   * environment names it (`WEBSITE_ORIGIN` in wrangler.jsonc), because the
   * website isn't always at this deployment's root domain: a branch preview's
   * is that branch's own website preview.
   */
  website(): string;
}

export function tenantOrigins(
  currentUrl: URL,
  config: { rootDomain: string; globalSubdomain: string; previewPrefix?: string; website: string },
): TenantOrigins {
  const prefix = config.previewPrefix?.toLowerCase() ?? "";
  const host = (label: string) =>
    siblingOrigin(currentUrl, config.rootDomain, `${prefix}${label}.${config.rootDomain}`);
  return {
    chapter: (slug) => host(slug),
    global: () => host(config.globalSubdomain),
    website: () => config.website,
  };
}

/** `tenantOrigins` configured from the environment, as every request's are. */
export function originsFor(
  currentUrl: URL,
  env: {
    ROOT_DOMAIN: string;
    GLOBAL_ADMIN_SUBDOMAIN: string;
    PREVIEW_HOST_PREFIX?: string;
    WEBSITE_ORIGIN: string;
  },
): TenantOrigins {
  return tenantOrigins(currentUrl, {
    rootDomain: env.ROOT_DOMAIN,
    globalSubdomain: env.GLOBAL_ADMIN_SUBDOMAIN,
    previewPrefix: env.PREVIEW_HOST_PREFIX,
    website: env.WEBSITE_ORIGIN,
  });
}

/**
 * CSP sources covering every tenant this deployment serves, e.g.
 * `https://*.sortitionusa.org` (or `http://*.sortitionusa.localhost:4321` under
 * the dev server), and the main website, which the wildcard misses on the bare
 * domain and which signing up, and signing in for its account pages, end on.
 *
 * `form-action 'self'` is not enough once authentication lives on one host and
 * the chapters live on others: the browser applies form-action to the *whole*
 * redirect chain a submission follows, so a POST that answers with a redirect
 * to a sibling tenant is blocked as if the form had targeted a third party.
 * That is precisely what signing in and signing out now do. Widening to our
 * own tenants keeps the directive doing its real job — a form injected into a
 * page still can't ship what the visitor types to an origin we don't serve.
 */
export function tenantCspSource(currentUrl: URL, rootDomain: string, websiteOrigin: string): string {
  const port = currentUrl.port ? `:${currentUrl.port}` : "";
  return `${crossHostScheme(rootDomain)}//*.${rootDomain}${port} ${websiteOrigin}`;
}
