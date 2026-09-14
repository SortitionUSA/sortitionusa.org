/**
 * The pages a chapter shows the public, and the nav that points at them.
 *
 * One list, read by two places that must never disagree: the header renders
 * these as links, and src/middleware.ts uses the same set to decide which
 * paths a `members_only` chapter closes to non-members. Adding a nav entry
 * here therefore closes it on a members-only chapter in the same edit — a
 * second list would let a new public page ship without the visibility rule
 * that every other one has, which is how a members-only chapter's events end
 * up readable by anyone who guesses the URL.
 *
 * "/" isn't a nav entry — the chapter name in the header leads there, and on
 * the home page itself there is nothing to link to — but it is a public page,
 * so it belongs in the path set.
 */
export interface ChapterNavItem {
  href: string;
  label: string;
}

export const CHAPTER_NAV: readonly ChapterNavItem[] = [
  { href: "/about", label: "About" },
  { href: "/events", label: "Events" },
  { href: "/location", label: "Location" },
];

export const CHAPTER_PUBLIC_PATHS: ReadonlySet<string> = new Set([
  "/",
  ...CHAPTER_NAV.map((item) => item.href),
]);

/**
 * Whether a request path is one of these pages — asked here rather than with
 * `CHAPTER_PUBLIC_PATHS.has()` at the call site, because a page answers to
 * more than one spelling and only this module knows which.
 *
 * Astro's `trailingSlash` default is "ignore", so the route for /about is
 * compiled as `^\/about\/?$` and no redirect normalizes the two: /about and
 * /about/ both render the page. A gate matching the set by exact string
 * therefore let /about/ straight through on a members-only chapter, serving
 * its description, co-chairs, events and meeting location to anyone who
 * appended a slash. `/about/.` is the same hole — WHATWG URL parsing folds
 * the "." away before this is ever called, leaving /about/.
 *
 * Trailing slashes are stripped rather than added to the set: a set holding
 * every spelling is a set someone adds a page to and gets half right.
 */
export function isChapterPublicPath(pathname: string): boolean {
  // "/" is the one page whose trailing slash *is* its path, so it is left
  // alone; every other path loses any number of them.
  const canonical = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return CHAPTER_PUBLIC_PATHS.has(canonical === "" ? "/" : canonical);
}
