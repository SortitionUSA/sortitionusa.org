import { describe, expect, it } from "vitest";
import {
  CHAPTER_LINK_KINDS,
  normalizeLinkUrl,
  parseChapterLinkSubmission,
  parseChapterLinks,
  serializeChapterLinks,
  visibleChapterLinks,
  type ChapterLink,
  type ChapterLinkKind,
  type ChapterLinkSubmission,
} from "@sortitionusa/accounts/chapters/links";

function submission(
  filled: Partial<Record<ChapterLinkKind, Partial<ChapterLinkSubmission>>>,
): Record<ChapterLinkKind, ChapterLinkSubmission> {
  return Object.fromEntries(
    CHAPTER_LINK_KINDS.map((kind) => [kind, { url: "", label: "", membersOnly: false, ...filled[kind] }]),
  ) as Record<ChapterLinkKind, ChapterLinkSubmission>;
}

const SIGNAL: ChapterLink = {
  kind: "signal",
  url: "https://signal.group/#CjQKIAbc",
  label: "",
  membersOnly: true,
};
const BLUESKY: ChapterLink = {
  kind: "bluesky",
  url: "https://bsky.app/profile/dc.bsky.social",
  label: "",
  membersOnly: false,
};

describe("normalizeLinkUrl", () => {
  it("accepts https and gives a bare host one", () => {
    expect(normalizeLinkUrl("https://x.com/dc")).toBe("https://x.com/dc");
    expect(normalizeLinkUrl("  signal.group/#CjQKIAbc ")).toBe("https://signal.group/#CjQKIAbc");
  });

  it("refuses every scheme that isn't https", () => {
    // The value becomes an href on a public page: these are the ones that
    // would run script, or send an invite link in the clear.
    for (const url of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "http://x.com/dc",
      "mailto:a@example.com",
    ]) {
      expect(normalizeLinkUrl(url), url).toBeNull();
    }
  });

  it("refuses credentials in the URL and blanks", () => {
    expect(normalizeLinkUrl("https://user:pw@example.com")).toBeNull();
    expect(normalizeLinkUrl("   ")).toBeNull();
  });
});

describe("parseChapterLinks", () => {
  it("round-trips what serializeChapterLinks writes, in display order", () => {
    expect(parseChapterLinks(serializeChapterLinks([BLUESKY, SIGNAL]))).toEqual([SIGNAL, BLUESKY]);
  });

  it("drops a stored entry the write path could never have accepted", () => {
    // A hand-edited row: the read side is what keeps it off the page.
    const stored = JSON.stringify([
      { kind: "signal", url: "javascript:alert(1)", label: "", membersOnly: false },
      { kind: "myspace", url: "https://myspace.com/dc", label: "", membersOnly: false },
      { kind: "custom", url: "https://example.org", label: "  ", membersOnly: false },
      BLUESKY,
    ]);
    expect(parseChapterLinks(stored)).toEqual([BLUESKY]);
  });

  it("keeps a link private unless it is plainly marked public", () => {
    for (const membersOnly of ["no", 0, null, undefined]) {
      const stored = JSON.stringify([{ ...BLUESKY, membersOnly }]);
      expect(parseChapterLinks(stored)[0]!.membersOnly, String(membersOnly)).toBe(true);
    }
  });

  it("reads garbage as no links rather than throwing", () => {
    expect(parseChapterLinks("not json")).toEqual([]);
    expect(parseChapterLinks("{}")).toEqual([]);
  });
});

describe("parseChapterLinkSubmission", () => {
  it("stores only the kinds with a URL", () => {
    const parsed = parseChapterLinkSubmission(
      submission({ signal: { url: "signal.group/#CjQKIAbc", membersOnly: true } }),
    );
    expect(parsed).toEqual({ ok: true, links: [SIGNAL] });
  });

  it("names the field whose URL it refused", () => {
    const parsed = parseChapterLinkSubmission(submission({ whatsapp: { url: "javascript:alert(1)" } }));
    expect(parsed.ok).toBe(false);
    expect(!parsed.ok && parsed.error).toContain("WhatsApp");
  });

  it("asks a custom link for a name, and keeps it", () => {
    expect(parseChapterLinkSubmission(submission({ custom: { url: "https://example.org" } })).ok).toBe(false);
    expect(
      parseChapterLinkSubmission(
        submission({ custom: { url: "https://example.org", label: " Newsletter " } }),
      ),
    ).toEqual({
      ok: true,
      links: [{ kind: "custom", url: "https://example.org/", label: "Newsletter", membersOnly: false }],
    });
  });
});

describe("visibleChapterLinks", () => {
  it("hides members-only links from a non-member and shows them to a member", () => {
    expect(visibleChapterLinks([SIGNAL, BLUESKY], false)).toEqual([BLUESKY]);
    expect(visibleChapterLinks([SIGNAL, BLUESKY], true)).toEqual([SIGNAL, BLUESKY]);
  });
});
