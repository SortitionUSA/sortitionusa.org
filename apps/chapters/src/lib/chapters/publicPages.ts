/**
 * What a chapter shows, and — when it has closed itself — what it still shows
 * to someone who doesn't belong to it.
 *
 * The gate in src/middleware.ts asks the question here rather than keeping a
 * list of its own, and it asks it the way round that fails safe: a page is
 * closed on a members-only chapter unless it is named below. The inverse — a
 * list of pages to close — is how this went wrong twice. It reads as the same
 * rule and behaves as the opposite one, because everything nobody thought
 * about lands on the open side of it: a new `src/pages/team.astro` would be
 * public on a closed chapter until someone remembered to go and add it, and a
 * trailing slash is a spelling nobody enumerates.
 */
import { canonicalPath } from "@sortitionusa/accounts/tenant/paths";

/**
 * Where the pages folded into a chapter's three were, for bookmarks and the
 * links in emails already sent. Answered by the middleware, on a chapter only:
 * Astro's own `redirects` become static rules on every host, and the accounts
 * host sends some of these same paths to the website.
 */
const MOVED_PAGES: ReadonlyMap<string, string> = new Map([
  ["/about", "/"],
  ["/events", "/"],
  ["/location", "/"],
  ["/admin", "/settings"],
  ["/admin/design", "/settings"],
  ["/admin/events", "/settings"],
  ["/admin/members", "/members"],
  ["/admin/roles", "/members"],
]);

/** Where the page at this path is now, or null for one that hasn't moved. */
export function movedTo(pathname: string): string | null {
  return MOVED_PAGES.get(canonicalPath(pathname)) ?? null;
}

/**
 * Requests that aren't pages, and that answer for themselves.
 *
 * Each of these already decides who may have it, and the decision is not the
 * one this module makes: the media route follows the chapter's visibility per
 * uploaded file (src/pages/media), the event and calendar-feed routes under
 * /api/events ask the chapter's visibility themselves, actions check a
 * capability before their handler runs (src/actions/_shared.ts), and the auth
 * endpoints are reached by a browser that has no session yet — which is the
 * whole point of them. Account photos under /photos belong to people, not
 * the chapter, and are anyone's who has the URL (src/pages/photos).
 *
 * That is a claim to check when adding a route here, not a property of the
 * prefix. The single-event ICS download sat under /api for a year *without*
 * asking, so a closed chapter handed out any meeting whose id you had.
 *
 * `/_astro/` and `/_image` are the built stylesheet and image bundles. A
 * closed chapter that refused its own stylesheet would render the login page
 * unstyled to everyone arriving at it.
 *
 * Written as roots and matched on segment boundaries rather than by
 * `startsWith` on a prefix string. The two differ in the direction that
 * matters: a *page* that accidentally matched a prefix would be treated as a
 * non-page and so skip the gate entirely. `/_image` is the one with no
 * trailing slash to protect it — Astro invokes it as `/_image?href=…`, a
 * query rather than a path segment — so a prefix match would have let a page
 * called `/_imagegallery` out of a closed chapter. Everything else fails the
 * safe way round: a non-page this misses is treated as a page and gated.
 */
const NON_PAGE_ROOTS = ["/api", "/media", "/photos", "/_actions", "/_astro", "/_image"];

export function isNonPageRequest(path: string): boolean {
  return NON_PAGE_ROOTS.some((root) => path === root || path.startsWith(`${root}/`));
}

/**
 * The pages a members-only chapter answers for anyone, session or not.
 *
 * All four are ways a visitor stops being anonymous, which is why the list can
 * be this short and why nothing else belongs on it. Gating any of them doesn't
 * merely inconvenience someone — it removes the only route to the access that
 * would ungate it:
 *
 *  - `/login` and `/signup` redirect to the accounts host, which owns every
 *    login (docs/auth.md). Closing /login in particular is self-defeating,
 *    since /login is where this gate sends people.
 *  - `/signup/pending` is where someone waits for approval. They are signed in
 *    and hold no role yet, so the gate would refuse them at exactly the moment
 *    they are being told to be patient.
 *  - `/tenant-unavailable` is a dead end that names no chapter and reads no
 *    row. There is nothing on it to close.
 */
export const ANONYMOUS_CHAPTER_PAGES: ReadonlySet<string> = new Set([
  "/login",
  "/signup",
  "/signup/pending",
  "/tenant-unavailable",
]);

/**
 * Whether a members-only chapter should refuse this path to someone holding no
 * role in it.
 *
 * Default-deny: anything that is a page and isn't named above is closed.
 */
export function requiresChapterAccess(pathname: string): boolean {
  // Canonicalized once, before either question. Matching the roots against
  // the raw path and the pages against the canonical one would be two
  // spellings of "this path" in a four-line function, which is the seam the
  // trailing-slash bug came through the first time.
  const path = canonicalPath(pathname);
  if (isNonPageRequest(path)) return false;
  return !ANONYMOUS_CHAPTER_PAGES.has(path);
}
