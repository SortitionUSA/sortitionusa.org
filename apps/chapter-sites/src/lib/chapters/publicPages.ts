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
 * public on a closed chapter until someone remembered to go and add it, and
 * /about/ was public because a trailing slash is a spelling nobody enumerated.
 */
import { canonicalPath } from "../tenant/paths";

export interface ChapterNavItem {
  href: string;
  label: string;
}

export const CHAPTER_NAV: readonly ChapterNavItem[] = [
  { href: "/about", label: "About" },
  { href: "/events", label: "Events" },
  { href: "/location", label: "Location" },
];

/**
 * The pages the chapter header offers.
 *
 * Nav, not authorization — the gate does not read this. It is still worth
 * naming, because "every page the nav advertises is closed on a closed
 * chapter" is the property the tests hold the gate to, and that sentence
 * needs both halves written down somewhere.
 */
export const CHAPTER_PUBLIC_PATHS: ReadonlySet<string> = new Set([
  "/",
  ...CHAPTER_NAV.map((item) => item.href),
]);

/**
 * Requests that aren't pages, and that answer for themselves.
 *
 * Each of these already decides who may have it, and the decision is not the
 * one this module makes: the media route follows the chapter's visibility per
 * uploaded file (src/pages/media), actions check a capability before their
 * handler runs (src/actions/_shared.ts), and the auth endpoints are reached by
 * a browser that has no session yet — which is the whole point of them.
 *
 * `/_astro/` and `/_image` are the built stylesheet and image bundles. A
 * closed chapter that refused its own stylesheet would render the login page
 * unstyled to everyone arriving at it.
 */
const NON_PAGE_PREFIXES = ["/api/", "/media/", "/_actions/", "/_astro/", "/_image"];

/**
 * The pages a members-only chapter answers for anyone, session or not.
 *
 * All four are ways a visitor stops being anonymous, which is why the list can
 * be this short and why nothing else belongs on it. Gating any of them doesn't
 * merely inconvenience someone — it removes the only route to the access that
 * would ungate it:
 *
 *  - `/login` and `/signup` redirect to the global host, which owns every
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
  if (NON_PAGE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return false;
  return !ANONYMOUS_CHAPTER_PAGES.has(canonicalPath(pathname));
}
