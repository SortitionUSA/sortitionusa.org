import { describe, expect, it } from "vitest";
import { EMBED_MEMBER, memberEmailFrom } from "../../src/lib/embed/parentMessages";

const ORIGINS = ["https://sortitionusa.org", "https://www.sortitionusa.org"];
const parent = {};

function message(overrides: Partial<{ origin: string; source: unknown; data: unknown }> = {}) {
  return {
    origin: "https://sortitionusa.org",
    source: parent,
    data: { type: EMBED_MEMBER, email: "jane@example.com" },
    ...overrides,
  };
}

describe("the member email the embed accepts from its parent", () => {
  it("takes it from the page framing it, on an allowed origin", () => {
    expect(memberEmailFrom(message(), ORIGINS, parent)).toBe("jane@example.com");
    expect(memberEmailFrom(message({ origin: "https://www.sortitionusa.org" }), ORIGINS, parent)).toBe(
      "jane@example.com",
    );
  });

  it("ignores any other origin, including a lookalike", () => {
    for (const origin of [
      "https://evil.example",
      "https://sortitionusa.org.evil.example",
      "http://sortitionusa.org",
      "https://dc.sortitionusa.org",
      "null",
    ]) {
      expect(memberEmailFrom(message({ origin }), ORIGINS, parent), origin).toBeNull();
    }
  });

  it("ignores another window on an allowed origin that isn't the frame's parent", () => {
    // A popup the parent page opened shares its origin and can hold a
    // reference to this frame; only the parent itself speaks for the page.
    expect(memberEmailFrom(message({ source: {} }), ORIGINS, parent)).toBeNull();
  });

  it("ignores messages that aren't a member email", () => {
    for (const data of [
      null,
      "jane@example.com",
      { type: "something-else", email: "jane@example.com" },
      { type: EMBED_MEMBER },
      { type: EMBED_MEMBER, email: 42 },
      { type: EMBED_MEMBER, email: "not an email" },
      { type: EMBED_MEMBER, email: "jane@localhost" },
      { type: EMBED_MEMBER, email: `${"a".repeat(250)}@example.com` },
    ]) {
      expect(memberEmailFrom(message({ data }), ORIGINS, parent), JSON.stringify(data)).toBeNull();
    }
  });

  it("trims what it accepts", () => {
    const data = { type: EMBED_MEMBER, email: "  jane@example.com " };
    expect(memberEmailFrom(message({ data }), ORIGINS, parent)).toBe("jane@example.com");
  });
});
