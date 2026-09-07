import { getChapterBySlug } from "../db/chapters";
import type { ChapterRow } from "../db/types";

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
 * Derives the request's tenant from its Host header. `rootDomain` and
 * `globalSubdomain` come from wrangler vars, so the same code serves
 * production, staging and a local dev server without knowing which it is on.
 */
export async function resolveTenant(
  db: D1Database,
  host: string,
  rootDomain: string,
  globalSubdomain: string,
  devOverrideSlug?: string,
): Promise<Tenant> {
  const hostname = host.split(":")[0]?.toLowerCase() ?? "";
  const rootLower = rootDomain.toLowerCase();

  let slug: string;
  if (devOverrideSlug) {
    slug = devOverrideSlug.toLowerCase();
  } else if (hostname === rootLower || hostname === `www.${rootLower}`) {
    slug = "";
  } else if (hostname.endsWith(`.${rootLower}`)) {
    slug = hostname.slice(0, -(rootLower.length + 1));
  } else if (isLoopbackHost(hostname)) {
    // Local dev runs off the root domain entirely — `dc.localhost:4321` — so
    // the leftmost label stands in for the subdomain. See the README.
    slug = hostname.split(".")[0] ?? "";
  } else {
    // Unreachable in the app: isServableHost() 404s these in the middleware
    // before resolution runs. Kept as an empty slug rather than a leftmost-
    // label guess so that if this is ever called directly, an unrecognized
    // host can't be talked into serving a chapter.
    slug = "";
  }

  if (slug === globalSubdomain.toLowerCase()) {
    return { kind: "global" };
  }

  if (!slug) {
    return { kind: "not_found", slug };
  }

  const chapter = await getChapterBySlug(db, slug);
  if (!chapter) {
    return { kind: "not_found", slug };
  }

  return { kind: "chapter", chapter };
}
