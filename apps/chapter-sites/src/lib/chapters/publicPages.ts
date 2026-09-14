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
