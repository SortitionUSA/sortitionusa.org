import type { ChapterRow } from "@sortitionusa/accounts/db/types";

/** A local partner is an organization of its own, not a chapter of Sortition USA. */
export function isLocalPartner(chapter: ChapterRow): boolean {
  return chapter.chapter_level === "local_partner";
}

/**
 * Sponsoring the chapter: the website's sponsor page, with it chosen
 * (apps/website's sponsor.astro). Null for a local partner, whose gifts
 * Sortition USA doesn't take.
 */
export function sponsorHref(website: string, chapter: ChapterRow): string | null {
  if (isLocalPartner(chapter)) return null;
  return `${website}/sponsor?${new URLSearchParams({ sponsor: chapter.display_name })}#sponsor`;
}
