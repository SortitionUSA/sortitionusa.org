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
  /** False for a page framed inside another site, which shouldn't carry the sandbox bar. */
  sandboxBar?: boolean;
  /** False for a page drawn in its own skin whatever the reader chose, like that skin's style guide. */
  skinPicker?: boolean;
}
