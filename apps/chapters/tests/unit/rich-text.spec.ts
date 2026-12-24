import { describe, expect, it } from "vitest";
import {
  normalizeHref,
  parseRichText,
  plainTextToRichText,
  readRichText,
  richTextToPlainText,
  sameRichText,
  serializeRichText,
  submittedRichText,
} from "@sortitionusa/astro/richtext/document";

const paragraph = (...content: unknown[]) => ({ type: "paragraph", content });
const text = (words: string, ...marks: unknown[]) => ({
  type: "text",
  text: words,
  ...(marks.length ? { marks } : {}),
});
const link = (href: string) => ({ type: "link", attrs: { href } });
const parse = (...content: unknown[]) => parseRichText(JSON.stringify({ type: "doc", content }));

describe("a submitted document", () => {
  it("keeps every node and mark the format has", () => {
    const content = [
      { type: "heading", content: [text("Join us")] },
      paragraph(text("a", { type: "strong" }, { type: "em" }), { type: "hard_break" }, text("b")),
      { type: "bullet_list", content: [{ type: "list_item", content: [paragraph(text("One"))] }] },
      { type: "ordered_list", content: [{ type: "list_item", content: [paragraph(text("Two"))] }] },
      paragraph(text("site", link("https://example.org/"))),
    ];

    expect(parse(...content)).toEqual({ ok: true, doc: { type: "doc", content } });
  });

  it("is refused with a node, mark or link outside the format", () => {
    for (const block of [
      { type: "script" },
      paragraph(text("")),
      { type: "bullet_list", content: [paragraph(text("x"))] },
      { type: "paragraph", content: "x" },
      paragraph(text("x", { type: "onclick" })),
      paragraph(text("x", link("javascript:alert(1)"))),
      null,
    ]) {
      expect(parse(block).ok, JSON.stringify(block)).toBe(false);
    }
  });

  it("loses any property the format doesn't name", () => {
    expect(parse({ ...paragraph(text("x")), onclick: "alert(1)", style: "x" })).toEqual({
      ok: true,
      doc: { type: "doc", content: [paragraph(text("x"))] },
    });
  });

  it("is refused past the size it bounds", () => {
    expect(parse(paragraph(text("x".repeat(100_000)))).ok).toBe(false);
    expect(parse(...Array.from({ length: 5_001 }, () => ({ type: "paragraph" }))).ok).toBe(false);
  });

  it("is stored as nothing when it says nothing", () => {
    // What ProseMirror makes of an editor left empty.
    for (const value of ["", "  \n ", '{"type":"doc"}', '{"type":"doc","content":[{"type":"paragraph"}]}']) {
      expect(serializeRichText(readRichText(value)), value).toBe("");
    }
  });
});

describe("a stored value", () => {
  it("says nothing when it is a document that wouldn't be accepted", () => {
    const bad = JSON.stringify({ type: "doc", content: [paragraph(text("x", link("javascript:alert(1)")))] });
    expect(readRichText(bad).content).toEqual([]);
  });

  it("is read as text when it was written as text, markup and all", () => {
    expect(readRichText("<b>one</b>\r\ntwo\n\nthree").content).toEqual([
      paragraph(text("<b>one</b>"), { type: "hard_break" }, text("two")),
      paragraph(text("three")),
    ]);
    expect(richTextToPlainText(readRichText('{"a":1}'))).toBe('{"a":1}');
  });

  it("is the same as another spelling of it, and not as another formatting", () => {
    const plain = serializeRichText(plainTextToRichText("Ours"));
    const bold = JSON.stringify({ type: "doc", content: [paragraph(text("Ours", { type: "strong" }))] });
    expect(sameRichText("Ours", plain)).toBe(true);
    expect(sameRichText("Ours", bold)).toBe(false);
  });

  it("keeps its formatting when only its words are posted back", () => {
    const bold = JSON.stringify({
      type: "doc",
      content: [paragraph(text("Ours", { type: "strong" })), paragraph(text("Too"))],
    });
    expect(submittedRichText("Ours\r\n\r\nToo", bold)).toBe(bold);
    expect(submittedRichText("Ours", bold)).toBe("Ours");
    // The editor's own document says the formatting was taken off.
    const plain = serializeRichText(plainTextToRichText("Ours\n\nToo"));
    expect(submittedRichText(plain, bold)).toBe(plain);
  });

  it("round-trips through plain text", () => {
    expect(richTextToPlainText(plainTextToRichText("one\ntwo\n\nthree"))).toBe("one\ntwo\n\nthree");
  });
});

describe("a link's address", () => {
  it("is a web or email address, given https when it names no scheme", () => {
    expect(normalizeHref(" example.org/x ")).toBe("https://example.org/x");
    expect(normalizeHref("http://example.org")).toBe("http://example.org/");
    expect(normalizeHref("mailto:someone@example.org")).toBe("mailto:someone@example.org");
  });

  it("is never one that runs script, or that depends on the page it is on", () => {
    for (const href of [
      "",
      "javascript:alert(1)",
      " JavaScript:alert(1)",
      "java\nscript:alert(1)",
      "java\tscript:alert(1)",
      "data:text/html,x",
      "vbscript:x",
      "file:///etc/passwd",
      "/location",
      "//evil.example",
      "/\\evil.example",
      "\\\\evil.example",
    ]) {
      expect(normalizeHref(href), href).toBeNull();
    }
  });
});
