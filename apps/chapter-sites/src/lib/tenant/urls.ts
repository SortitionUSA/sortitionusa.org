import { CROSS_HOST_SCHEME } from "./returnPath";

export { safeReturnPath } from "./returnPath";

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
 * The scheme comes from CROSS_HOST_SCHEME rather than the request — see there
 * for why the request is not to be believed. The port does come from the
 * request: deployments serve every tenant on the default port, but the dev
 * server puts them all on one non-default one, and dropping it would send the
 * browser to a server that isn't there.
 */
export function siblingOrigin(currentUrl: URL, targetHostname: string): string {
  const port = currentUrl.port ? `:${currentUrl.port}` : "";
  return `${CROSS_HOST_SCHEME}//${targetHostname}${port}`;
}

export function chapterHostname(slug: string, rootDomain: string): string {
  return `${slug}.${rootDomain}`;
}

export function globalHostname(globalSubdomain: string, rootDomain: string): string {
  return `${globalSubdomain}.${rootDomain}`;
}

/**
 * A CSP source covering every tenant this deployment serves, e.g.
 * `https://*.sortitionusa.org` (or `http://*.localhost:8787` under
 * `wrangler dev`).
 *
 * `form-action 'self'` is not enough once authentication lives on one host and
 * the chapters live on others: the browser applies form-action to the *whole*
 * redirect chain a submission follows, so a POST that answers with a redirect
 * to a sibling tenant is blocked as if the form had targeted a third party.
 * That is precisely what signing in and signing out now do. Widening to our
 * own tenants keeps the directive doing its real job — a form injected into a
 * page still can't ship what the visitor types to an origin we don't serve.
 */
export function tenantCspSource(currentUrl: URL, rootDomain: string): string {
  const port = currentUrl.port ? `:${currentUrl.port}` : "";
  return `${CROSS_HOST_SCHEME}//*.${rootDomain}${port}`;
}
