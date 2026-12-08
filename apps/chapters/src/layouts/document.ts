import type { DocumentProps } from "@sortitionusa/astro/layouts/document";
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
