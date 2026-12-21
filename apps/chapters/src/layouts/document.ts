import { env } from "cloudflare:workers";
import type { DocumentProps } from "@sortitionusa/astro/layouts/document";
import type { ChapterRow } from "@sortitionusa/accounts/db/types";
import { accentStyle } from "../theme/palette";
import { DEFAULT_SKIN } from "@sortitionusa/astro/skins/tokens";

/**
 * What every layout here hands packages/astro's document: the default skin,
 * the title, and the environment, for the sandbox bar.
 */
export function documentProps(title: string): DocumentProps {
  return {
    // Every title ends with whose site this is: "Events · Arizona · Sortition USA".
    title: `${title} · Sortition USA`,
    skin: DEFAULT_SKIN,
    deployment: env.DEPLOYMENT,
  };
}

/**
 * The same for a page that is a chapter's: its accent, its favicon, its logo
 * for a link's preview, and a header and footer a step lighter than the rest
 * of the organization's sites, so a chapter's can be told from them. `origin`
 * is the chapter's own: the page may be on another host, and a preview's image
 * needs its whole address.
 *
 * The accent rides on <html>'s style *attribute*, not a <style> block: the
 * value varies per chapter, so no build-time hash can cover it, and the
 * app-wide `style-src` (src/middleware.ts) refuses inline <style> elements.
 */
export function chapterDocumentProps(title: string, chapter: ChapterRow, origin: string): DocumentProps {
  const media = (key: string | null) => (key ? `${origin}/media/${key}` : undefined);
  return {
    ...documentProps(title),
    style: `${accentStyle(chapter.theme_accent_key)}; --color-chrome: var(--iron)`,
    icon: media(chapter.favicon_key),
    image: media(chapter.logo_key),
  };
}
