import { env } from "cloudflare:workers";
import type { UserRow, UserRoleRow } from "@sortitionusa/accounts/db/types";
import type { Tenant } from "../../src/lib/tenant/resolve";
import { tenantOrigins } from "../../src/lib/tenant/urls";

/**
 * A minimal stand-in for Astro's AstroCookies, covering exactly what
 * packages/accounts' auth/session.ts uses (get/set/delete). Captures Set-Cookie-style
 * writes so tests can assert on them.
 */
export interface CookieWrite {
  name: string;
  value: string;
  deleted: boolean;
  /**
   * The attributes the handler asked for. Recorded because scope is the whole
   * security property for several of these cookies — a session that grew a
   * `Domain` would be shared across every chapter, and nothing in a browser
   * test would notice, since the e2e suite runs one scheme on one root domain.
   */
  options: Record<string, unknown>;
}

export interface FakeCookieJar {
  get(name: string): { value: string } | undefined;
  set(name: string, value: string, opts?: unknown): void;
  delete(name: string, opts?: unknown): void;
  writes: CookieWrite[];
}

export function createCookieJar(initial: Record<string, string> = {}): FakeCookieJar {
  const store = new Map<string, string>(Object.entries(initial));
  const writes: FakeCookieJar["writes"] = [];
  return {
    get(name) {
      const v = store.get(name);
      return v === undefined ? undefined : { value: v };
    },
    set(name, value, opts) {
      store.set(name, value);
      writes.push({ name, value, deleted: false, options: (opts ?? {}) as Record<string, unknown> });
    },
    delete(name, opts) {
      store.delete(name);
      writes.push({
        name,
        value: "",
        deleted: true,
        options: (opts ?? {}) as Record<string, unknown>,
      });
    },
    writes,
  };
}

export interface FakeContextOptions {
  request: Request;
  tenant: Tenant;
  user?: UserRow | null;
  roles?: UserRoleRow[];
  cookies?: FakeCookieJar;
  params?: Record<string, string | undefined>;
  /** Stands in for PREVIEW_HOST_PREFIX, which the middleware reads from the
   * environment — see src/lib/tenant/resolve.ts. */
  previewPrefix?: string;
  /** Collects what a handler leaves running after its response. */
  waitUntil?: (promise: Promise<unknown>) => void;
}

/**
 * Builds a minimal object shaped like Astro's APIContext, covering only the
 * fields our route handlers and middleware actually read. Used to exercise
 * route/middleware logic directly against real Miniflare-backed D1/R2,
 * without routing a request through the full built Worker (see
 * tests/integration/README notes on why: SELF.fetch() and this project's
 * "cloudflare:workers" env aren't the same environment in this pool version).
 */
export function fakeContext(opts: FakeContextOptions) {
  const url = new URL(opts.request.url);
  // A Request built by hand carries no Host header, but one that arrives at
  // the Worker always does — and handlers read it to decide cookie scope. Left
  // unset, a cross-subdomain cookie would quietly come out host-only here and
  // the test would be asserting a case production never sees.
  const request = opts.request.headers.has("host")
    ? opts.request
    : new Request(opts.request, {
        headers: new Headers([...opts.request.headers, ["host", url.host]]),
      });

  return {
    request,
    url,
    // Astro's own, reimplemented rather than stubbed away: src/middleware.ts
    // answers several branches with it, and a context without one turns those
    // into a TypeError that reads like a routing bug.
    redirect: (location: string, status = 302) => new Response(null, { status, headers: { location } }),
    params: opts.params ?? {},
    cookies: opts.cookies ?? createCookieJar(),
    locals: {
      tenant: opts.tenant,
      user: opts.user ?? null,
      roles: opts.roles ?? [],
      // Built exactly as src/middleware.ts builds it, so a handler reached
      // this way and one reached through the middleware address their sibling
      // tenants the same.
      origins: tenantOrigins(url, {
        rootDomain: env.ROOT_DOMAIN,
        globalSubdomain: env.GLOBAL_ADMIN_SUBDOMAIN,
        previewPrefix: opts.previewPrefix,
        website: env.WEBSITE_ORIGIN,
      }),
      cfContext: { waitUntil: opts.waitUntil ?? ((p: Promise<unknown>) => p) },
    },
  };
}
