import { getChapterBySlug } from "@sortitionusa/accounts/db/chapters";
import type { ChapterRow } from "@sortitionusa/accounts/db/types";

export type Tenant =
  { kind: "global" } | { kind: "chapter"; chapter: ChapterRow } | { kind: "not_found"; slug: string };

/** `localhost` and anything under it, the only hostnames served off the root
 * domain. Deliberately not 127.0.0.1 or [::1]: neither carries a subdomain to
 * name a tenant with, so they have nothing to resolve to anyway. */
function isLoopbackHost(hostname: string): boolean {
  return hostname === "localhost" || hostname.endsWith(".localhost");
}

/**
 * Whether this Worker answers for a hostname at all, as opposed to which
 * tenant that hostname means.
 *
 * A deployed Worker is reachable on more names than the ones routed to it.
 * Cloudflare mints a preview URL for every version it deploys
 * (`<hash>-<worker>.<subdomain>.workers.dev`), and `wrangler.jsonc` sets no
 * `preview_urls`, so whether one is live is an account-level default rather
 * than something this repo decides. On such a host the app is not merely
 * unrouted, it is wrong: `ROOT_DOMAIN` still names the production domain, so
 * every cross-tenant redirect (../auth/alignment.ts) would send the browser
 * from the preview back to production, and the cookies the SSO round trip
 * depends on are scoped to a domain the preview host is not under.
 *
 * So an unrecognized host gets a flat 404 from the middleware and never
 * reaches tenant resolution. The narrower reading — "no chapter by that name"
 * — belongs to `not_found` and its tenant-unavailable page; this is the wider
 * one, "not our site".
 *
 * The loopback carve-out cannot widen anything deployed: a Worker is reachable
 * on its routes and on `*.workers.dev`, and no hostname of either shape ends
 * in `.localhost`.
 */
export function isServableHost(host: string, rootDomain: string): boolean {
  const hostname = host.split(":")[0]?.toLowerCase() ?? "";
  const rootLower = rootDomain.toLowerCase();
  return hostname === rootLower || hostname.endsWith(`.${rootLower}`) || isLoopbackHost(hostname);
}

/**
 * The tenant a Host header names: the label left of the root domain, with any
 * preview prefix taken off — `dc` for `dc.sortitionusa.org`, and equally for
 * `pr42--dc.<ROOT_DOMAIN>` where `PREVIEW_HOST_PREFIX` is `pr42--`.
 *
 * The prefix is configuration, never something found by searching the label
 * for a separator. A slug may itself contain `--` (SLUG_PATTERN in
 * src/actions/globalAdmin.ts is `/^[a-z][a-z0-9-]{1,30}$/`), so a search has
 * two readings of `new--york` and picks the wrong one: the chapter `york`
 * behind a prefix of `new--`. Stripping a prefix the deployment already knows
 * has one reading, which is what keeps a hostname from naming a tenant other
 * than the one it appears to.
 *
 * Where a prefix is configured it is also required: a label without it names
 * nothing. Every hostname reaching a preview carries one — the router refuses
 * the rest before they arrive — so the bare spelling is only ever a mistake,
 * and answering it would serve a chapter under a hostname whose own redirects
 * all lead somewhere else.
 */
export function tenantSlug(host: string, rootDomain: string, previewPrefix = ""): string {
  const hostname = host.split(":")[0]?.toLowerCase() ?? "";
  const rootLower = rootDomain.toLowerCase();

  let label: string;
  if (hostname === rootLower || hostname === `www.${rootLower}`) {
    label = "";
  } else if (hostname.endsWith(`.${rootLower}`)) {
    label = hostname.slice(0, -(rootLower.length + 1));
  } else if (isLoopbackHost(hostname)) {
    // A dev server reached off its root domain — `dc.localhost:4321` — where
    // the leftmost label stands in for the subdomain. See the README.
    label = hostname.split(".")[0] ?? "";
  } else {
    // Unreachable in the app: isServableHost() 404s these in the middleware
    // before resolution runs. Kept as an empty label rather than a leftmost-
    // label guess so that if this is ever called directly, an unrecognized
    // host can't be talked into serving a chapter.
    label = "";
  }

  const prefix = previewPrefix.toLowerCase();
  if (!prefix) return label;
  return label.startsWith(prefix) ? label.slice(prefix.length) : "";
}

/**
 * Whether a Host header names the accounts host, read as the middleware reads
 * it — for what answers before the middleware runs (src/lib/oidc/provider.ts).
 */
export function isGlobalHost(
  host: string,
  env: { ROOT_DOMAIN: string; GLOBAL_ADMIN_SUBDOMAIN: string; PREVIEW_HOST_PREFIX?: string },
): boolean {
  return (
    isServableHost(host, env.ROOT_DOMAIN) &&
    tenantSlug(host, env.ROOT_DOMAIN, env.PREVIEW_HOST_PREFIX) === env.GLOBAL_ADMIN_SUBDOMAIN.toLowerCase()
  );
}

/**
 * Which tenant a slug means. `globalSubdomain` comes from a wrangler var, so
 * the same code serves production, staging, a preview and a local dev server
 * without knowing which it is on.
 *
 * The slug comes from tenantSlug() above, or — in dev and test only — from the
 * override header the middleware gates behind ENABLE_DEV_TENANT_HEADER.
 */
export async function resolveTenant(db: D1Database, slug: string, globalSubdomain: string): Promise<Tenant> {
  const wanted = slug.toLowerCase();

  if (wanted === globalSubdomain.toLowerCase()) {
    return { kind: "global" };
  }

  if (!wanted) {
    return { kind: "not_found", slug: wanted };
  }

  const chapter = await getChapterBySlug(db, wanted);
  if (!chapter) {
    return { kind: "not_found", slug: wanted };
  }

  return { kind: "chapter", chapter };
}
