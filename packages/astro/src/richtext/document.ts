/**
 * Formatted text a chapter writes: what is stored, checked and rendered.
 *
 * It is stored as JSON, never as HTML. The parser accepts only the nodes and
 * marks named here and rebuilds the document from them, and RichText.astro
 * draws it with elements of its own, so nothing anyone types is ever markup.
 * The names are ProseMirror's, so the editor (./editor.client.ts) reads and
 * writes the same document.
 *
 * Nothing recurses: a list holds items, which hold paragraphs. So no document
 * nests deeply enough to exhaust the stack.
 */

import { parseTypedUrl } from "../links";

type Mark = { type: "strong" } | { type: "em" } | { type: "link"; attrs: { href: string } };

interface TextNode {
  type: "text";
  text: string;
  marks?: Mark[];
}

export type InlineNode = TextNode | { type: "hard_break" };

interface TextBlock<T extends "paragraph" | "heading"> {
  type: T;
  content?: InlineNode[];
}

interface ListNode {
  type: "bullet_list" | "ordered_list";
  content: { type: "list_item"; content: TextBlock<"paragraph">[] }[];
}

type BlockNode = TextBlock<"paragraph"> | TextBlock<"heading"> | ListNode;

export interface RichTextDoc {
  type: "doc";
  content: BlockNode[];
}

type ParseResult = { ok: true; doc: RichTextDoc } | { ok: false; error: string };

/** Bounds the work a submission can ask for, well past what the fields' own limits allow. */
const MAX_LENGTH = 100_000;
const MAX_NODES = 5_000;

/**
 * A link's address as it is to be stored, or null when it isn't one we will
 * render. A path is refused, since the same text is shown on the chapter's
 * site and on the website, where it would lead to different pages.
 */
export function normalizeHref(raw: string): string | null {
  if (/^\s*[/\\]/.test(raw)) return null;
  return parseTypedUrl(raw, ["https:", "http:", "mailto:"])?.href ?? null;
}

class DocumentError extends Error {}

function fail(message: string): never {
  throw new DocumentError(message);
}

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseMark(raw: unknown): Mark {
  if (!isRecord(raw)) fail("a mark must be an object");
  if (raw.type === "strong" || raw.type === "em") return { type: raw.type };
  if (raw.type !== "link") fail("unsupported mark");
  const href = isRecord(raw.attrs) && typeof raw.attrs.href === "string" && normalizeHref(raw.attrs.href);
  if (!href) fail("a link's address isn't allowed");
  return { type: "link", attrs: { href } };
}

/** Rebuilds a document from the fields it recognizes, so anything else sent along is dropped. */
function parseDoc(raw: Raw): RichTextDoc {
  let nodes = 0;
  // ProseMirror leaves `content` out of an empty node.
  const children = <T>(parent: Raw, parse: (child: Raw) => T): T[] => {
    if (parent.content === undefined) return [];
    if (!Array.isArray(parent.content)) fail("content must be a list");
    return parent.content.map((child: unknown) => {
      if (++nodes > MAX_NODES) fail("the text has too many parts");
      if (!isRecord(child)) fail("a node must be an object");
      return parse(child);
    });
  };

  const inline = (node: Raw): InlineNode => {
    if (node.type === "hard_break") return { type: "hard_break" };
    // ProseMirror throws on a text node with nothing in it.
    if (node.type !== "text" || typeof node.text !== "string" || !node.text) fail("unsupported text");
    if (node.marks === undefined) return { type: "text", text: node.text };
    if (!Array.isArray(node.marks)) fail("marks must be a list");
    return { type: "text", text: node.text, marks: node.marks.map(parseMark) };
  };

  const textBlock = <T extends "paragraph" | "heading">(type: T, node: Raw) => {
    const content = children(node, inline);
    return content.length ? { type, content } : { type };
  };

  const block = (node: Raw): BlockNode => {
    switch (node.type) {
      case "paragraph":
      case "heading":
        return textBlock(node.type, node);
      case "bullet_list":
      case "ordered_list":
        return {
          type: node.type,
          content: children(node, (item) => {
            if (item.type !== "list_item") fail("a list holds only items");
            return {
              type: "list_item",
              content: children(item, (child) => {
                if (child.type !== "paragraph") fail("a list item holds only paragraphs");
                return textBlock("paragraph", child);
              }),
            };
          }),
        };
      default:
        return fail("unsupported block");
    }
  };

  return trimmed(children(raw, block));
}

/** Without the blank blocks at either end, as a plain field is trimmed. */
function trimmed(blocks: BlockNode[]): RichTextDoc {
  const written = (block: BlockNode) => blockText(block).trim() !== "";
  const first = blocks.findIndex(written);
  return {
    type: "doc",
    content: first === -1 ? [] : blocks.slice(first, blocks.findLastIndex(written) + 1),
  };
}

/** A document of plain text: a blank line parts paragraphs, and a single newline stays a line break. */
export function plainTextToRichText(text: string): RichTextDoc {
  const paragraphs = text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((paragraph): TextBlock<"paragraph"> => {
      const content = paragraph
        .trim()
        .split("\n")
        .flatMap((line, i): InlineNode[] => [
          ...(i > 0 ? [{ type: "hard_break" } as const] : []),
          ...(line ? [{ type: "text", text: line } as const] : []),
        ]);
      return { type: "paragraph", content };
    });
  return trimmed(paragraphs);
}

/**
 * Reads a value that is a serialized document, or plain text: what these
 * fields held before they had formatting, and what a browser running no script
 * still submits.
 */
export function parseRichText(value: string): ParseResult {
  if (value.length > MAX_LENGTH) return { ok: false, error: "the text is too long" };
  let raw: unknown;
  try {
    raw = JSON.parse(value);
  } catch {
    raw = null;
  }
  if (!isRecord(raw) || raw.type !== "doc") return { ok: true, doc: plainTextToRichText(value) };
  try {
    return { ok: true, doc: parseDoc(raw) };
  } catch (error) {
    if (error instanceof DocumentError) return { ok: false, error: error.message };
    throw error;
  }
}

/** The document a column holds, checked again: a row edited by hand can still say nothing unsafe. */
export function readRichText(stored: string): RichTextDoc {
  const parsed = parseRichText(stored);
  return parsed.ok ? parsed.doc : { type: "doc", content: [] };
}

/** What is stored: "" for a document that says nothing, so a blank field is still a blank column. */
export function serializeRichText(doc: RichTextDoc): string {
  return doc.content.length ? JSON.stringify(doc) : "";
}

/**
 * What a field holds after `submitted` was posted for it. Plain text with the
 * stored document's own words is the textarea sent back untouched by a browser
 * running no script, so what is stored keeps its formatting.
 */
export function submittedRichText(submitted: string, stored: string): string {
  if (submitted.startsWith("{")) return submitted;
  const words = (value: string) => richTextToPlainText(readRichText(value));
  return words(submitted) === words(stored) ? stored : submitted;
}

/** Whether two stored values say the same thing, however each is spelled. */
export function sameRichText(a: string | undefined, b: string | undefined): boolean {
  return serializeRichText(readRichText(a ?? "")) === serializeRichText(readRichText(b ?? ""));
}

function inlineText(nodes: InlineNode[] = []): string {
  return nodes.map((node) => (node.type === "text" ? node.text : "\n")).join("");
}

function blockText(block: BlockNode): string {
  if (block.type === "paragraph" || block.type === "heading") return inlineText(block.content);
  return block.content
    .map((item) => item.content.map((paragraph) => inlineText(paragraph.content)).join("\n"))
    .join("\n");
}

/** The words alone, for a calendar's description or a textarea. */
export function richTextToPlainText(doc: RichTextDoc): string {
  return doc.content.map(blockText).join("\n\n");
}

/** What a limit on formatted text counts: its words, not their formatting. */
export function richTextLength(doc: RichTextDoc): number {
  return richTextToPlainText(doc).length;
}
