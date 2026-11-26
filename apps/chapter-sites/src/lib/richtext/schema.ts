/**
 * A deliberately small, ProseMirror-compatible document format.
 *
 * Rich text is stored as validated JSON, never as HTML. Nothing an operator
 * types is ever treated as markup: the parser below accepts only the node and
 * mark types named here, and `render.ts` is the only thing that produces HTML,
 * escaping every text value as it goes. That inverts the previous design,
 * where operator-supplied HTML went to the page verbatim.
 *
 * The node set mirrors prosemirror-schema-basic/list closely enough that the
 * admin editor can use it directly (see src/pages/admin/design.astro).
 *
 * Nesting depth is bounded by the type definitions themselves — lists hold
 * list items, which hold paragraphs, and no construct recurses — so a
 * malicious document cannot nest deeply enough to blow the renderer's stack.
 */

export type Mark = { type: "strong" } | { type: "em" } | { type: "link"; attrs: { href: string } };

export interface TextNode {
  type: "text";
  text: string;
  marks?: Mark[];
}

export interface HardBreakNode {
  type: "hard_break";
}

export type InlineNode = TextNode | HardBreakNode;

export interface ParagraphNode {
  type: "paragraph";
  content?: InlineNode[];
}

export interface HeadingNode {
  type: "heading";
  attrs: { level: 2 | 3 | 4 };
  content?: InlineNode[];
}

export interface ListItemNode {
  type: "list_item";
  content: ParagraphNode[];
}

export interface BulletListNode {
  type: "bullet_list";
  content: ListItemNode[];
}

export interface OrderedListNode {
  type: "ordered_list";
  content: ListItemNode[];
}

export interface BlockquoteNode {
  type: "blockquote";
  content: ParagraphNode[];
}

export type BlockNode = ParagraphNode | HeadingNode | BulletListNode | OrderedListNode | BlockquoteNode;

export interface RichTextDoc {
  type: "doc";
  content: BlockNode[];
}

export const EMPTY_DOC: RichTextDoc = { type: "doc", content: [] };

/** Guards against pathologically large documents before any rendering work. */
export const MAX_DOC_JSON_BYTES = 32_000;
const MAX_NODES = 2_000;
const MAX_TEXT_LENGTH = 20_000;

export type ParseResult = { ok: true; doc: RichTextDoc } | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Accepts absolute http/https/mailto URLs and root-relative paths.
 *
 * Everything else is rejected, which is what keeps `javascript:`, `data:`,
 * and `vbscript:` hrefs out of the rendered output. Protocol-relative
 * `//host` URLs are rejected too — they look relative but navigate offsite.
 */
export function isAllowedHref(href: string): boolean {
  const trimmed = href.trim();
  if (trimmed === "") return false;
  // Embedded control characters (NUL, newline, tab...) are a classic way
  // to smuggle a scheme past a naive check — "java\nscript:alert(1)" is
  // read as `javascript:` by some parsers. Reject them outright.
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return false;
  }

  // Protocol-relative URLs are rejected: they look relative but navigate
  // offsite. Both slash shapes count — browsers normalize `\` to `/` while
  // parsing, so "/\evil.com" resolves to https://evil.com/ just as "//evil.com"
  // does, and checking only for "//" lets the backslash form straight through.
  if (/^[/\\][/\\]/.test(trimmed)) return false;
  if (trimmed.startsWith("/")) return true;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return false;
  }
  return url.protocol === "http:" || url.protocol === "https:" || url.protocol === "mailto:";
}

class DocParseError extends Error {}

function fail(message: string): never {
  throw new DocParseError(message);
}

interface Budget {
  nodes: number;
}

function spend(budget: Budget): void {
  budget.nodes += 1;
  if (budget.nodes > MAX_NODES) fail("document has too many nodes");
}

function parseMarks(raw: unknown): Mark[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) fail("marks must be an array");

  const marks: Mark[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) fail("mark must be an object");
    switch (entry.type) {
      case "strong":
        marks.push({ type: "strong" });
        break;
      case "em":
        marks.push({ type: "em" });
        break;
      case "link": {
        const attrs = entry.attrs;
        if (!isRecord(attrs) || typeof attrs.href !== "string") fail("link mark needs an href");
        if (!isAllowedHref(attrs.href)) fail(`link href is not allowed: ${attrs.href}`);
        marks.push({ type: "link", attrs: { href: attrs.href.trim() } });
        break;
      }
      default:
        fail(`unsupported mark type: ${String(entry.type)}`);
    }
  }
  return marks.length > 0 ? marks : undefined;
}

function parseInline(raw: unknown, budget: Budget): InlineNode {
  spend(budget);
  if (!isRecord(raw)) fail("inline node must be an object");

  if (raw.type === "hard_break") return { type: "hard_break" };

  if (raw.type === "text") {
    if (typeof raw.text !== "string") fail("text node needs a string `text`");
    if (raw.text.length > MAX_TEXT_LENGTH) fail("text node is too long");
    const marks = parseMarks(raw.marks);
    return marks ? { type: "text", text: raw.text, marks } : { type: "text", text: raw.text };
  }

  fail(`unsupported inline node type: ${String(raw.type)}`);
}

function parseInlineContent(raw: unknown, budget: Budget): InlineNode[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) fail("content must be an array");
  const content = raw.map((child) => parseInline(child, budget));
  return content.length > 0 ? content : undefined;
}

function parseParagraph(raw: unknown, budget: Budget): ParagraphNode {
  spend(budget);
  if (!isRecord(raw) || raw.type !== "paragraph") fail("expected a paragraph");
  const content = parseInlineContent(raw.content, budget);
  return content ? { type: "paragraph", content } : { type: "paragraph" };
}

/**
 * ProseMirror's `Node.toJSON()` omits `content` entirely when a node is empty,
 * so a missing array means "no children" rather than a malformed document.
 */
function childArray(raw: unknown, owner: string): unknown[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) fail(`${owner} content must be an array`);
  return raw;
}

function parseParagraphList(raw: unknown, budget: Budget, owner: string): ParagraphNode[] {
  return childArray(raw, owner).map((child) => parseParagraph(child, budget));
}

function parseListItem(raw: unknown, budget: Budget): ListItemNode {
  spend(budget);
  if (!isRecord(raw) || raw.type !== "list_item") fail("expected a list_item");
  return { type: "list_item", content: parseParagraphList(raw.content, budget, "list_item") };
}

function parseBlock(raw: unknown, budget: Budget): BlockNode {
  spend(budget);
  if (!isRecord(raw)) fail("block node must be an object");

  switch (raw.type) {
    case "paragraph": {
      const content = parseInlineContent(raw.content, budget);
      return content ? { type: "paragraph", content } : { type: "paragraph" };
    }
    case "heading": {
      const attrs = raw.attrs;
      const level = isRecord(attrs) ? attrs.level : undefined;
      if (level !== 2 && level !== 3 && level !== 4) fail("heading level must be 2, 3, or 4");
      const content = parseInlineContent(raw.content, budget);
      return content ? { type: "heading", attrs: { level }, content } : { type: "heading", attrs: { level } };
    }
    case "bullet_list":
      return {
        type: "bullet_list",
        content: childArray(raw.content, "bullet_list").map((child) => parseListItem(child, budget)),
      };
    case "ordered_list":
      return {
        type: "ordered_list",
        content: childArray(raw.content, "ordered_list").map((child) => parseListItem(child, budget)),
      };
    case "blockquote":
      return {
        type: "blockquote",
        content: parseParagraphList(raw.content, budget, "blockquote"),
      };
    default:
      fail(`unsupported block node type: ${String(raw.type)}`);
  }
}

/**
 * Validates an untrusted document. Returns a freshly-constructed value built
 * only from recognized fields, so unknown properties an attacker attaches
 * (including `__proto__`-style keys) are dropped rather than carried through.
 */
export function parseRichTextDoc(raw: unknown): ParseResult {
  try {
    if (!isRecord(raw) || raw.type !== "doc") fail("document must be an object of type `doc`");
    const budget: Budget = { nodes: 0 };
    const blocks = childArray(raw.content, "doc").map((c) => parseBlock(c, budget));
    return { ok: true, doc: { type: "doc", content: blocks } };
  } catch (error) {
    if (error instanceof DocParseError) return { ok: false, error: error.message };
    throw error;
  }
}

/** Parses a JSON string, enforcing a byte cap before touching JSON.parse. */
export function parseRichTextJson(json: string): ParseResult {
  if (json.trim() === "") return { ok: true, doc: EMPTY_DOC };
  if (new TextEncoder().encode(json).length > MAX_DOC_JSON_BYTES) {
    return { ok: false, error: "content is too large" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: "content is not valid JSON" };
  }
  return parseRichTextDoc(parsed);
}

export function isEmptyDoc(doc: RichTextDoc): boolean {
  return doc.content.length === 0;
}

/** Builds a document from plain text: blank lines separate paragraphs. */
export function plainTextToRichTextDoc(text: string): RichTextDoc {
  const paragraphs = text
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => block !== "");

  return {
    type: "doc",
    content: paragraphs.map((block): ParagraphNode => {
      const lines = block.split("\n");
      const content: InlineNode[] = [];
      lines.forEach((line, index) => {
        if (index > 0) content.push({ type: "hard_break" });
        if (line !== "") content.push({ type: "text", text: line });
      });
      return content.length > 0 ? { type: "paragraph", content } : { type: "paragraph" };
    }),
  };
}
