import type { UserRow, UserRoleRow } from "../../src/lib/db/types";
import type { Tenant } from "../../src/lib/tenant/resolve";

/**
 * A minimal stand-in for Astro's AstroCookies, covering exactly what
 * src/lib/auth/session.ts uses (get/set/delete). Captures Set-Cookie-style
 * writes so tests can assert on them.
 */
export interface FakeCookieJar {
  get(name: string): { value: string } | undefined;
  set(name: string, value: string, opts?: unknown): void;
  delete(name: string, opts?: unknown): void;
  writes: { name: string; value: string; deleted: boolean }[];
}

export function createCookieJar(initial: Record<string, string> = {}): FakeCookieJar {
  const store = new Map<string, string>(Object.entries(initial));
  const writes: FakeCookieJar["writes"] = [];
  return {
    get(name) {
      const v = store.get(name);
      return v === undefined ? undefined : { value: v };
    },
    set(name, value) {
      store.set(name, value);
      writes.push({ name, value, deleted: false });
    },
    delete(name) {
      store.delete(name);
      writes.push({ name, value: "", deleted: true });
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
  return {
    request: opts.request,
    url,
    params: opts.params ?? {},
    cookies: opts.cookies ?? createCookieJar(),
    locals: {
      tenant: opts.tenant,
      user: opts.user ?? null,
      roles: opts.roles ?? [],
      cfContext: { waitUntil: (p: Promise<unknown>) => p },
    },
  };
}
