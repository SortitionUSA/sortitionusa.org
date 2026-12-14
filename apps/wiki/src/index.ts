// The Worker in front of the wiki. MediaWiki runs in a container
// (../Dockerfile), and this is the only way a request reaches it.

import { Container, getContainer } from "@cloudflare/containers";

// Everything container/LocalSettings.php reads, passed through from this
// Worker's vars and secrets. The container has no other source of
// configuration, and the secrets never enter the image. One left unset is
// left out; LocalSettings.php refuses to start without a required one.
const PASSED = [
  "DEPLOYMENT",
  "WIKI_SERVER",
  "WIKI_SECRET_KEY",
  "WIKI_DB_SERVER",
  "WIKI_DB_NAME",
  "WIKI_DB_USER",
  "WIKI_DB_PASSWORD",
  "WIKI_DB_SSL",
  "WIKI_OIDC_ISSUER",
  "WIKI_OIDC_CLIENT_SECRET",
  "WIKI_CDN_ZONE_ID",
  "WIKI_CDN_PURGE_TOKEN",
  // Read only by the install, so they can be deleted once it has run.
  "WIKI_ADMIN_USER",
  "WIKI_ADMIN_PASSWORD",
  "RESEND_API_KEY",
  "RESEND_FROM_EMAIL",
  "WEBSITE_ORIGIN",
] as const;

export type Env = { WIKI: DurableObjectNamespace<Wiki>; WIKI_SLEEP_AFTER?: string } & Partial<
  Record<(typeof PASSED)[number], string>
>;

export class Wiki extends Container<Env> {
  defaultPort = 80;
  constructor(ctx: DurableObjectState<object>, env: Env) {
    super(ctx, env);
    // A sleeping container bills nothing, and a cold start costs the next
    // visitor who isn't served from the cache (an editor, say) its wait:
    // wrangler.jsonc weighs the two for each environment.
    this.sleepAfter = env.WIKI_SLEEP_AFTER ?? "15m";
    this.envVars = Object.fromEntries(PASSED.flatMap((name) => (env[name] ? [[name, env[name]]] : [])));
  }
}

// -- The edge cache -------------------------------------------------------------
//
// Reads by visitors who aren't signed in are served from Cloudflare's cache,
// so they wait neither for the container nor for its remote database. A copy
// past its freshness is still served at once, while a fresh one is fetched in
// the background: so a reader never waits for a sleeping container to start
// for a page someone has read in the last day.
//
// What may be cached is MediaWiki's call: a response it marks `s-maxage`
// (anonymous page views, with $wgUseCdn in LocalSettings.php, and load.php),
// and the image's static files, which carry no caching headers of their own.

// How long a copy may still be served after it goes stale.
const STALE_FOR = 24 * 60 * 60;
// How long a static file is fresh: a deploy can change one at the same URL.
const STATIC_FRESH_FOR = 60 * 60;
const STATIC_FILE =
  /^\/(?:resources|skins|extensions)\/[^?]*\.(?:css|js|json|svg|png|gif|jpe?g|ico|woff2?)$|^\/favicon\.ico$/;
// MediaWiki's cookies for a session, a signed-in user, or a recent edit
// (prefixed with $wgCookiePrefix). Their holder may see a page no one else
// does, so their reads always go to the container and never fill the cache.
const SESSION_COOKIE = /(?:^|;\s*)[^=;]*(?:_session|UserID|UserName|Token|UseDC|UseCDNCache)=/;
// Stored on the cached copy only, and taken off before it is served.
const FRESH_UNTIL = "X-Wiki-Fresh-Until";
const ORIGIN_CACHE_CONTROL = "X-Wiki-Cache-Control";
// The Vary headers a cached copy may carry, since the cache is keyed by URL
// alone: Cookie because no request with a session reaches the cache,
// Accept-Encoding because Cloudflare compresses for each reader. They're all
// MediaWiki sends on what it marks cacheable; anything else (Accept-Language
// on a wiki with language variants, api.php's Treat-as-Untrusted, or *) means
// readers of one URL may get different responses, so it isn't cached.
const VARY_KEYED_BY_URL = new Set(["cookie", "accept-encoding"]);
// Pages this isolate is refetching, each with when to give up waiting on it:
// so a burst of reads of one stale page wakes the container once, not per read.
const refreshing = new Map<string, number>();

function cacheable(request: Request): boolean {
  return (
    request.method === "GET" &&
    !request.headers.has("Authorization") &&
    !request.headers.has("Range") &&
    !SESSION_COOKIE.test(request.headers.get("Cookie") ?? "")
  );
}

// Seconds the response is fresh for, or null if it mustn't be cached.
function freshFor(url: URL, response: Response): number | null {
  if (response.status !== 200 || response.headers.has("Set-Cookie")) return null;
  const vary = (response.headers.get("Vary") ?? "").split(",").map((name) => name.trim().toLowerCase());
  if (vary.some((name) => name && !VARY_KEYED_BY_URL.has(name))) return null;
  const cacheControl = response.headers.get("Cache-Control") ?? "";
  if (/\b(?:private|no-store|no-cache)\b/i.test(cacheControl)) return null;
  // s-maxage=0 is MediaWiki asking that no copy be served without asking it.
  const sMaxAge = /\bs-maxage=(\d+)/i.exec(cacheControl);
  if (sMaxAge) return Number(sMaxAge[1]) > 0 ? Number(sMaxAge[1]) : null;
  return STATIC_FILE.test(url.pathname) ? STATIC_FRESH_FOR : null;
}

// The copy to store, which Cloudflare keeps for its freshness and the stale
// day after; the response's own Cache-Control is what the browser gets.
function toStore(fresh: number, response: Response): Response {
  const copy = new Response(response.body, response);
  copy.headers.set(FRESH_UNTIL, String(Date.now() + fresh * 1000));
  copy.headers.set(ORIGIN_CACHE_CONTROL, response.headers.get("Cache-Control") ?? "");
  copy.headers.set("Cache-Control", `max-age=${fresh + STALE_FOR}`);
  return copy;
}

function withCacheStatus(response: Response, status: "HIT" | "STALE" | "MISS"): Response {
  const marked = new Response(response.body, response);
  marked.headers.set("X-Wiki-Cache", status);
  return marked;
}

function fromStore(cached: Response, status: "HIT" | "STALE"): Response {
  const response = withCacheStatus(cached, status);
  const cacheControl = response.headers.get(ORIGIN_CACHE_CONTROL);
  if (cacheControl) response.headers.set("Cache-Control", cacheControl);
  else response.headers.delete("Cache-Control");
  response.headers.delete(ORIGIN_CACHE_CONTROL);
  response.headers.delete(FRESH_UNTIL);
  return response;
}

// Refetches a stale page and replaces its copy. No one reads the response, so
// it's stored as it is, or its body cancelled. A copy that may no longer be
// cached (its page deleted, say) is dropped, but not for a server error, when
// the stale copy is better than nothing.
async function refetch(wiki: DurableObjectStub<Wiki>, request: Request, url: URL): Promise<void> {
  const response = await wiki.fetch(request);
  const fresh = freshFor(url, response);
  if (fresh !== null) return caches.default.put(url.toString(), toStore(fresh, response));
  await response.body?.cancel();
  if (response.status < 500) await caches.default.delete(url.toString());
}

// Refetches a stale page in the background, unless this isolate already is:
// until its new copy is stored, so reads meanwhile don't start another.
function refresh(wiki: DurableObjectStub<Wiki>, request: Request, url: URL, ctx: ExecutionContext): void {
  const key = url.toString();
  if ((refreshing.get(key) ?? 0) > Date.now()) return;
  refreshing.set(key, Date.now() + 60_000);
  ctx.waitUntil(
    refetch(wiki, request, url)
      .catch((error) => console.warn("edge cache: refresh", url.pathname, error))
      .finally(() => refreshing.delete(key)),
  );
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.protocol === "http:") {
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }
    // The container is reached over plain HTTP; MediaWiki reads this to know
    // the visitor wasn't, for Secure cookies and https:// links. Set here
    // rather than passed along, so a visitor can't claim it.
    const forwarded = new Request(request);
    forwarded.headers.set("X-Forwarded-Proto", "https");
    // One named instance, so one container, which max_instances in
    // wrangler.jsonc holds too: container/start.sh's schema updates would race.
    const wiki = getContainer(env.WIKI, "wiki");
    if (!cacheable(request)) return wiki.fetch(forwarded);

    // Keyed by the URL alone: what a cacheable request carries besides it
    // (cookies of other sites on the domain, say) doesn't change the page.
    // Exactly the URL, as MediaWiki purges it (container/CdnPurge.php): a
    // copy kept under any other key would outlive its page's edits.
    const cached = await caches.default.match(url.toString());
    if (cached) {
      const stale = Date.now() >= Number(cached.headers.get(FRESH_UNTIL));
      if (stale) refresh(wiki, forwarded, url, ctx);
      return fromStore(cached, stale ? "STALE" : "HIT");
    }
    const response = await wiki.fetch(forwarded);
    const fresh = freshFor(url, response);
    if (fresh !== null) {
      ctx.waitUntil(
        caches.default
          .put(url.toString(), toStore(fresh, response.clone()))
          .catch((error) => console.warn("edge cache:", url.pathname, error)),
      );
    }
    return withCacheStatus(response, "MISS");
  },
} satisfies ExportedHandler<Env>;
