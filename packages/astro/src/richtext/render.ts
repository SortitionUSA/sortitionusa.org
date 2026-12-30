import { DOMSerializer } from "prosemirror-model";
import type { RichTextDoc } from "./document";
import { schema } from "./schema";

/** An element of a rendered document, for <RichText> to draw. */
export class RichTextElement {
  readonly attributes: Record<string, string> = {};
  readonly children: (RichTextElement | string)[] = [];

  constructor(readonly tag: string) {}

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }

  appendChild(child: RichTextElement | string): void {
    this.children.push(child);
  }
}

/**
 * All of the DOM that ProseMirror's serializer calls. A Worker has none, and
 * collecting elements rather than HTML leaves the escaping to Astro.
 */
const elements = {
  createDocumentFragment: () => new RichTextElement(""),
  createElement: (tag: string) => new RichTextElement(tag),
  createTextNode: (text: string) => text,
};

const serializer = DOMSerializer.fromSchema(schema);

/** The document as the elements the schema's `toDOM` gives it. */
export function renderRichText(doc: RichTextDoc): RichTextElement["children"] {
  const root = serializer.serializeFragment(doc.content, { document: elements as unknown as Document });
  return (root as unknown as RichTextElement).children;
}
