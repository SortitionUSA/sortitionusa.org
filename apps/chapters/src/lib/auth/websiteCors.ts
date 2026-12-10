import type { TenantOrigins } from "../tenant/urls";

/**
 * The headers that let the main website's own pages read, with credentials, what an accounts
 * host endpoint answers them — for a request from the website's origin, and none for any other.
 * The caller sends `Vary: Origin` with every answer, as these differ by it.
 */
export function websiteCors(origins: TenantOrigins, request: Request): Record<string, string> {
  const website = origins.website();
  return request.headers.get("origin") === website
    ? { "Access-Control-Allow-Origin": website, "Access-Control-Allow-Credentials": "true" }
    : {};
}
