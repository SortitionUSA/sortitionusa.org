/**
 * Every cookie this app issues, described in one place.
 *
 * The names carry `__Host-` / `__Secure-` prefixes, which are not decoration:
 * a browser refuses to store a `__Host-` cookie unless it is `Secure`, has
 * `Path=/`, and carries no `Domain`. That is exactly the host-only invariant
 * the whole tenancy model rests on, and the prefix moves it from "our code is
 * careful" to "the browser will not let us be careless". `__Secure-` is the
 * weaker one, used where either of those two conditions can't hold: the
 * alignment hint and the handoff nonce carry a `Domain` to cross between
 * tenants, and the alignment ticket is path-scoped rather than `Path=/`. That
 * last one is still host-only — see ./alignment.ts — but by this code's care
 * rather than by the browser's.
 *
 * The rules are enforced only for cookies set from a secure origin, so every
 * environment is one: https, but for the dev servers' `*.sortitionusa.localhost`
 * and the e2e suite's `*.sortitionusa-test.localhost`, which Chrome and Firefox
 * count as secure over http (Safari doesn't, so it
 * can't sign in there; see ../tenant/returnPath.ts). Nothing here varies by
 * environment; see tests/unit/cookie-options.spec.ts, which checks
 * each name against its own attributes.
 */

/**
 * The cookie jar of the request being handled: the three things done with it
 * here. Astro's `AstroCookies` is one; it is described rather than imported
 * so that each app hands in its own Astro's, not this package's copy.
 */
export interface Cookies {
  get(name: string): { value: string } | undefined;
  set(name: string, value: string, options: CookieAttributes): void;
  delete(name: string, options: CookieAttributes): void;
}

export interface CookieAttributes {
  httpOnly: true;
  secure: true;
  sameSite: "lax";
  path: string;
  maxAge?: number;
  domain?: string;
}

/**
 * Host-only: no `Domain`, so the browser sends it back to the exact host that
 * set it and nowhere else. The session cookie, the remembered-browser marker
 * and a chapter's alignment stamp are all this shape, and the whole tenancy
 * model depends on it staying that way.
 */
export function hostOnlyCookie(opts: { path: string; maxAgeSeconds?: number }): CookieAttributes {
  return {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: opts.path,
    ...(opts.maxAgeSeconds === undefined ? {} : { maxAge: opts.maxAgeSeconds }),
  };
}

/**
 * Readable by every tenant, for the two cookies that have to cross: the
 * alignment hint and the handoff nonce. Neither is a credential.
 *
 * Off the root domain — local dev, a *.workers.dev preview — a `Domain` the
 * browser doesn't consider a parent of the current host gets the whole cookie
 * rejected, so the attribute is dropped and the cookie stays host-only. That
 * is equivalent wherever every tenant already answers on one hostname.
 */
export function crossSubdomainCookie(opts: {
  host: string;
  rootDomain: string;
  path: string;
  maxAgeSeconds?: number;
}): CookieAttributes {
  const hostname = opts.host.split(":")[0]?.toLowerCase() ?? "";
  const root = opts.rootDomain.toLowerCase();
  const onRootDomain = hostname === root || hostname.endsWith(`.${root}`);

  return {
    ...hostOnlyCookie(opts),
    ...(onRootDomain ? { domain: root } : {}),
  };
}
