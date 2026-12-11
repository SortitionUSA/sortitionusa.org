import type { DocumentProps } from "@sortitionusa/astro/layouts/document";
import type { ChapterRow } from "@sortitionusa/accounts/db/types";
import { accentStyle } from "../theme/palette";
import { DEFAULT_SKIN } from "@sortitionusa/astro/skins/tokens";

/**
 * What every layout here hands packages/astro's document: the default skin,
 * and the chapter's accent, if the page has one.
 *
 * The accent rides on <html>'s style *attribute*, not a <style> block: the
 * value varies per chapter, so no build-time hash can cover it, and the
 * app-wide `style-src` (src/middleware.ts) refuses inline <style> elements.
 */
export function documentProps(title: string, accentKey?: string, skinTester?: boolean): DocumentProps {
  return {
    // Every title ends with whose site this is: "Events · Arizona · Sortition USA".
    title: `${title} · Sortition USA`,
    skin: DEFAULT_SKIN,
    style: accentKey ? accentStyle(accentKey) : undefined,
    skinTester,
  };
}

/**
 * The same for a page that is a chapter's: its accent, its favicon, and a
 * header and footer a step lighter than the rest of the organization's sites,
 * so a chapter's can be told from them. `origin` is the chapter's own, for a
 * page on another host.
 */
export function chapterDocumentProps(title: string, chapter: ChapterRow, origin = ""): DocumentProps {
  const document = documentProps(title, chapter.theme_accent_key);
  return {
    ...document,
    style: `${document.style}; --color-chrome: var(--iron)`,
    icon: chapter.favicon_key ? `${origin}/media/${chapter.favicon_key}` : undefined,
  };
}
