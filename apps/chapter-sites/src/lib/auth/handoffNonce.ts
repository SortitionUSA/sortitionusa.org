import type { AstroCookies } from "astro";

export const HANDOFF_NONCE_COOKIE_NAME = "sso_handoff_nonce";

/** Comfortably longer than the token's own 60s TTL, short enough to be gone
 * moments after a normal jump. */
const NONCE_TTL_SECONDS = 180;

/**
 * Unlike the session cookie (deliberately host-only — see ./session.ts), this
 * one carries a `Domain` so the chapter subdomain can read a nonce the global
 * admin subdomain set. That is safe, and is *not* a back door into the
 * no-shared-session rule: the nonce authenticates nothing on its own. It is
 * only ever compared against the hash stored alongside one specific,
 * single-use, 60-second handoff token, and every subdomain that can read it
 * is served by this same Worker anyway. It's httpOnly, so page scripts on any
 * subdomain can't read it either.
 *
 * Off the production domain (local dev, `wrangler dev`, *.workers.dev), every
 * tenant shares one hostname and a `Domain` attribute the browser doesn't
 * consider a parent of that host would get the whole cookie rejected — so the
 * attribute is simply omitted and the cookie stays host-only, which is
 * equivalent there.
 */
function nonceCookieOptions(host: string, rootDomain: string) {
  const hostname = host.split(":")[0]?.toLowerCase() ?? "";
  const root = rootDomain.toLowerCase();
  const onRootDomain = hostname === root || hostname.endsWith(`.${root}`);

  return {
    httpOnly: true,
    secure: true,
    sameSite: "lax" as const,
    // The nonce is only ever read by the redemption endpoint; there's no
    // reason to attach it to every other request to every subdomain.
    path: "/api/auth/sso",
    ...(onRootDomain ? { domain: root } : {}),
  };
}

export function setHandoffNonce(
  cookies: AstroCookies,
  nonce: string,
  host: string,
  rootDomain: string,
): void {
  cookies.set(HANDOFF_NONCE_COOKIE_NAME, nonce, {
    ...nonceCookieOptions(host, rootDomain),
    maxAge: NONCE_TTL_SECONDS,
  });
}

export function readHandoffNonce(cookies: AstroCookies): string | null {
  return cookies.get(HANDOFF_NONCE_COOKIE_NAME)?.value ?? null;
}

export function clearHandoffNonce(cookies: AstroCookies, host: string, rootDomain: string): void {
  // Path and domain have to match the ones used when setting, or the browser
  // treats this as a different cookie and leaves the original in place.
  cookies.delete(HANDOFF_NONCE_COOKIE_NAME, nonceCookieOptions(host, rootDomain));
}
