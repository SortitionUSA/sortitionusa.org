import { crossSubdomainCookie } from "./cookieOptions";

/**
 * Cookie options for the handful of cookies that are deliberately readable by
 * every tenant, rather than host-only like the session (./session.ts). The
 * attribute set itself lives in ./cookieOptions.ts, where it can be tested.
 */
export function crossSubdomainCookieOptions(host: string, rootDomain: string, path: string) {
  return crossSubdomainCookie({ host, rootDomain, path });
}
