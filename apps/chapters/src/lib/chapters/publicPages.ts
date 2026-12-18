/**
 * Requests that aren't pages, and that answer for themselves: aligning a session with the accounts
 * host (src/middleware.ts) redirects a page load, and would break one of these.
 *
 * Matched on segment boundaries, so a page whose name only starts like one of them is still a page.
 */
const NON_PAGE_ROOTS = ["/api", "/media", "/photos", "/_actions", "/_astro", "/_image"];

export function isNonPageRequest(path: string): boolean {
  return NON_PAGE_ROOTS.some((root) => path === root || path.startsWith(`${root}/`));
}
