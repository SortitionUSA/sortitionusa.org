import { Schema } from "prosemirror-model";
import { parseTypedUrl } from "../links";

/**
 * A link's address as it is to be stored, or null when it isn't one we will
 * render. A path is refused, since the same text is shown on the chapter's
 * site and on the website, where it would lead to different pages.
 */
export function normalizeHref(raw: string): string | null {
  if (/^\s*[/\\]/.test(raw)) return null;
  return parseTypedUrl(raw, ["https:", "http:", "mailto:"])?.href ?? null;
}

/**
 * Formatted text's one definition: the nodes and marks there are, what each
 * may hold, and the elements it is read from and drawn as. The server checks
 * and draws documents by it (./document.ts, ./render.ts) and the editor edits
 * by it. What is pasted is read through `parseDOM`, so formatting outside the
 * format falls away and its words stay.
 */
export const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: {
      content: "inline*",
      group: "block",
      parseDOM: [{ tag: "p" }],
      toDOM: () => ["p", 0],
    },
    heading: {
      content: "inline*",
      group: "block",
      defining: true,
      parseDOM: ["h1", "h2", "h3", "h4", "h5", "h6"].map((tag) => ({ tag })),
      toDOM: () => ["h3", 0],
    },
    bullet_list: {
      content: "list_item+",
      group: "block",
      parseDOM: [{ tag: "ul" }],
      toDOM: () => ["ul", 0],
    },
    ordered_list: {
      content: "list_item+",
      group: "block",
      parseDOM: [{ tag: "ol" }],
      toDOM: () => ["ol", 0],
    },
    list_item: {
      content: "paragraph+",
      defining: true,
      parseDOM: [{ tag: "li" }],
      toDOM: () => ["li", 0],
    },
    text: { group: "inline" },
    hard_break: {
      inline: true,
      group: "inline",
      selectable: false,
      leafText: () => "\n",
      parseDOM: [{ tag: "br" }],
      toDOM: () => ["br"],
    },
  },
  marks: {
    link: {
      attrs: {
        href: {
          // The whole of a link's safety: a submitted document is only ever checked by this. It
          // isn't held to normalizeHref's spelling, which differs between browsers and the server.
          validate: (href: unknown) => {
            if (typeof href !== "string" || !/^(https?:\/\/|mailto:)/.test(href) || !normalizeHref(href)) {
              throw new RangeError("a link's address isn't allowed");
            }
          },
        },
      },
      inclusive: false,
      parseDOM: [
        {
          tag: "a[href]",
          getAttrs: (dom) => {
            const href = normalizeHref(dom.getAttribute("href") ?? "");
            return href ? { href } : false;
          },
        },
      ],
      toDOM: (mark) => ["a", { href: mark.attrs.href as string }, 0],
    },
    strong: {
      parseDOM: [
        { tag: "strong" },
        // Google Docs wraps everything it copies in a <b> that says it isn't bold.
        { tag: "b", getAttrs: (dom) => (dom.style.fontWeight === "normal" ? false : null) },
        { style: "font-weight", getAttrs: (weight) => (/^(bold|[6-9]00)$/.test(weight) ? null : false) },
      ],
      toDOM: () => ["strong", 0],
    },
    em: {
      parseDOM: [{ tag: "em" }, { tag: "i" }, { style: "font-style=italic" }],
      toDOM: () => ["em", 0],
    },
  },
});
