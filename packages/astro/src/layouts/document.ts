/** What every page's document takes, in either style (./Document.astro). */
export interface DocumentProps {
  title: string;
  skin: string;
  /** Custom properties for <html>'s style attribute, like a page's own accent. */
  style?: string;
  /** The page's own favicon, in place of the skin's. */
  icon?: string;
  /** What a link to the page previews with elsewhere, as an absolute URL; without it, a site falls back to the icon. */
  image?: string;
  /** The environment's `DEPLOYMENT` (wrangler.jsonc), which picks the sandbox bar's color and name. */
  deployment?: string;
  /** False for a page framed inside another site, which shouldn't carry the sandbox bar or the testing banner. */
  skinTester?: boolean;
  /** False for a page drawn in its own skin whatever was picked last, like that skin's style guide. */
  skinPicker?: boolean;
  /** A page listing every skin, for the testing banner to link to. */
  skinGallery?: string;
}
