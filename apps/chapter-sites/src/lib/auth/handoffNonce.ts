import type { AstroCookies } from "astro";
import { crossSubdomainCookieOptions } from "./crossSubdomainCookie";

// `__Secure-`, not `__Host-`: this one carries a `Domain` so the chapter can
// read what the global host set, and is path-scoped to the redemption route.
const HANDOFF_NONCE_COOKIE_PREFIX = "__Secure-sso_handoff_nonce_";

/**
 * One cookie per handoff token, rather than a single shared name.
 *
 * Two jumps can easily be in flight at once, and a second mint must not
 * overwrite the first's nonce before its redirect lands — the first tab would
 * then fail the `browser_nonce` comparison and dead-end at `invalid_handoff`
 * even though its token is still live and unconsumed. That was rare when every
 * jump was a deliberate click; with automatic alignment (../../middleware.ts)
 * two restored tabs on the same chapter do it on their own, so keying by
 * chapter is no longer enough.
 *
 * The name is derived from the token's own hash, which both ends already have:
 * the minting side hashed it to store the row, and the redeeming side hashes
 * the token out of the URL to look it up. Nothing secret is exposed — the
 * nonce is the secret, and it's the cookie's value — and a truncated hash of a
 * single-use 60-second token doesn't help anyone reconstruct the token.
 */
export function handoffNonceCookieName(hashedToken: string): string {
  return `${HANDOFF_NONCE_COOKIE_PREFIX}${hashedToken.slice(0, 32)}`;
}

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
 * The path keeps it off every other request: only the redemption endpoint
 * reads it.
 */
function nonceCookieOptions(host: string, rootDomain: string) {
  return crossSubdomainCookieOptions(host, rootDomain, "/api/auth/sso");
}

export function setHandoffNonce(
  cookies: AstroCookies,
  nonce: string,
  host: string,
  rootDomain: string,
  hashedToken: string,
): void {
  cookies.set(handoffNonceCookieName(hashedToken), nonce, {
    ...nonceCookieOptions(host, rootDomain),
    maxAge: NONCE_TTL_SECONDS,
  });
}

export function readHandoffNonce(cookies: AstroCookies, hashedToken: string): string | null {
  return cookies.get(handoffNonceCookieName(hashedToken))?.value ?? null;
}

export function clearHandoffNonce(
  cookies: AstroCookies,
  host: string,
  rootDomain: string,
  hashedToken: string,
): void {
  // Path and domain have to match the ones used when setting, or the browser
  // treats this as a different cookie and leaves the original in place.
  cookies.delete(handoffNonceCookieName(hashedToken), nonceCookieOptions(host, rootDomain));
}
