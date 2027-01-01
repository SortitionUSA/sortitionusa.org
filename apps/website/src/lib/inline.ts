/** A run of text as data: plain strings, emphasis and links, in order. InlineText.astro draws one. */
export type Inline = (string | { em: string } | { strong: string } | { href: string; text: string })[];
