import type { BlockNode, InlineNode, ListItemNode, Mark, ParagraphNode, RichTextDoc } from "./schema";
import { isAllowedHref } from "./schema";

/**
 * Turns a validated document into HTML.
 *
 * This is the ONLY place in the app that builds markup from operator input.
 * Every text value and every attribute goes through an escaper here, and the
 * tag set is fixed by the switch statements below — so the output is safe to
 * hand to `set:html` even though the input came from a user.
 *
 * Callers must pass a document that came from `parseRichTextDoc`. The href
 * check is repeated anyway: validating on write and again on render means a
 * row written by an older build (or edited out-of-band in the database) still
 * cannot emit a `javascript:` URL.
 */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderMarksOpen(marks: Mark[] | undefined): string {
  if (!marks) return "";
  return marks
    .map((mark) => {
      switch (mark.type) {
        case "strong":
          return "<strong>";
        case "em":
          return "<em>";
        case "link": {
          if (!isAllowedHref(mark.attrs.href)) return "";
          // rel guards against reverse-tabnabbing on operator-supplied links.
          return `<a href="${escapeHtml(mark.attrs.href.trim())}" rel="nofollow noopener noreferrer">`;
        }
      }
    })
    .join("");
}

function renderMarksClose(marks: Mark[] | undefined): string {
  if (!marks) return "";
  return marks
    .slice()
    .reverse()
    .map((mark) => {
      switch (mark.type) {
        case "strong":
          return "</strong>";
        case "em":
          return "</em>";
        case "link":
          return isAllowedHref(mark.attrs.href) ? "</a>" : "";
      }
    })
    .join("");
}

function renderInline(nodes: InlineNode[] | undefined): string {
  if (!nodes) return "";
  return nodes
    .map((node) => {
      if (node.type === "hard_break") return "<br />";
      return `${renderMarksOpen(node.marks)}${escapeHtml(node.text)}${renderMarksClose(node.marks)}`;
    })
    .join("");
}

function renderParagraph(node: ParagraphNode): string {
  return `<p>${renderInline(node.content)}</p>`;
}

function renderListItem(node: ListItemNode): string {
  return `<li>${node.content.map(renderParagraph).join("")}</li>`;
}

function renderBlock(node: BlockNode): string {
  switch (node.type) {
    case "paragraph":
      return renderParagraph(node);
    case "heading":
      return `<h${node.attrs.level}>${renderInline(node.content)}</h${node.attrs.level}>`;
    case "bullet_list":
      return `<ul>${node.content.map(renderListItem).join("")}</ul>`;
    case "ordered_list":
      return `<ol>${node.content.map(renderListItem).join("")}</ol>`;
    case "blockquote":
      return `<blockquote>${node.content.map(renderParagraph).join("")}</blockquote>`;
  }
}

export function renderRichTextDoc(doc: RichTextDoc): string {
  return doc.content.map(renderBlock).join("");
}

/** Plain-text projection, for previews and meta descriptions. */
export function richTextToPlainText(doc: RichTextDoc): string {
  const fromInline = (nodes: InlineNode[] | undefined): string =>
    (nodes ?? []).map((n) => (n.type === "hard_break" ? "\n" : n.text)).join("");

  return doc.content
    .map((block) => {
      switch (block.type) {
        case "paragraph":
        case "heading":
          return fromInline(block.content);
        case "bullet_list":
        case "ordered_list":
          return block.content
            .map((item) => item.content.map((p) => fromInline(p.content)).join("\n"))
            .join("\n");
        case "blockquote":
          return block.content.map((p) => fromInline(p.content)).join("\n");
      }
    })
    .filter((text) => text !== "")
    .join("\n\n");
}
