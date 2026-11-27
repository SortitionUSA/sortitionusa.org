/**
 * `astro:middleware` is a virtual module Astro materializes at build time, so
 * the Workers test pool cannot resolve it and any test importing
 * src/middleware.ts fails to load. Aliased in vitest.integration.config.ts.
 *
 * `defineMiddleware` exists purely for type inference — it returns its
 * argument unchanged — so a stub is the real behaviour, not an approximation.
 */
export function defineMiddleware<T>(onRequest: T): T {
  return onRequest;
}
