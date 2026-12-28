/**
 * Formatted text a chapter writes: what is stored, and how it is read.
 *
 * It is stored as a ProseMirror document's JSON, never as HTML. ./schema.ts
 * says what a document may hold, and ProseMirror checks it against that.
 */

import type { Node } from "prosemirror-model";
import { schema } from "./schema";

const { doc: docType, paragraph, hard_break } = schema.nodes;

export type RichTextDoc = Node;

type ParseResult = { ok: true; doc: RichTextDoc } | { ok: false; error: string };

/** Bounds the work a submission can ask for, well past what the fields' own limits allow. */
const MAX_LENGTH = 100_000;

/** A document of these blocks without the blank ones at either end, as a plain field is trimmed. */
function trimmedDoc(blocks: readonly Node[]): RichTextDoc {
  const written = (block: Node) => block.textContent.trim() !== "";
  const first = blocks.findIndex(written);
  // The schema has no empty document: one that says nothing is a blank paragraph.
  if (first === -1) return docType.create(null, paragraph.create());
  return docType.create(null, blocks.slice(first, blocks.findLastIndex(written) + 1));
}

/** A document of plain text: a blank line parts paragraphs, and a single newline stays a line break. */
export function plainTextToRichText(text: string): RichTextDoc {
  const paragraphs = text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block.trim().split("\n");
      return paragraph.create(
        null,
        lines.flatMap((line, i) => [
          ...(i > 0 ? [hard_break.create()] : []),
          ...(line ? [schema.text(line)] : []),
        ]),
      );
    });
  return trimmedDoc(paragraphs);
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
  if ((raw as { type?: unknown } | null)?.type !== "doc") {
    return { ok: true, doc: plainTextToRichText(value) };
  }
  try {
    const doc = schema.nodeFromJSON(raw);
    // Reading it checks only names and attributes; this checks what holds what.
    doc.check();
    return { ok: true, doc: trimmedDoc(doc.children) };
  } catch {
    return { ok: false, error: "the formatting isn't supported" };
  }
}

/** The document a column holds, checked again: a row edited by hand can still say nothing unsafe. */
export function readRichText(stored: string): RichTextDoc {
  const parsed = parseRichText(stored);
  return parsed.ok ? parsed.doc : trimmedDoc([]);
}

export function isBlankRichText(doc: RichTextDoc): boolean {
  return doc.textContent.trim() === "";
}

/** What is stored: "" for a document that says nothing, so a blank field is still a blank column. */
export function serializeRichText(doc: RichTextDoc): string {
  return isBlankRichText(doc) ? "" : JSON.stringify(doc);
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
  return readRichText(a ?? "").eq(readRichText(b ?? ""));
}

/** The words alone, for a calendar's description or a textarea. */
export function richTextToPlainText(doc: RichTextDoc): string {
  return doc.children.map((block) => block.textBetween(0, block.content.size, "\n")).join("\n\n");
}

/** What a limit on formatted text counts: its words, not their formatting. */
export function richTextLength(doc: RichTextDoc): number {
  return richTextToPlainText(trimmedDoc(doc.children)).length;
}
