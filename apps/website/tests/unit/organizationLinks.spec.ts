import { describe, expect, it } from "vitest";
import { readSocials } from "@sortitionusa/astro/organization/socials";
import { parseSocialSubmission, socialRows } from "../../src/lib/socials";
import { parseResourceSubmission, sectionsOf } from "../../src/lib/resources";

const youtube = { kind: "youtube", href: "https://www.youtube.com/@x", action: "Subscribe", about: "" };

describe("readSocials", () => {
  it("keeps the code's order and drops unknown kinds and non-https addresses", () => {
    const socials = readSocials([
      youtube,
      { kind: "myspace", href: "https://myspace.com/x", action: "Add", about: "" },
      { kind: "tiktok", href: "javascript:alert(1)", action: "Follow", about: "" },
      { kind: "instagram", href: "https://instagram.com/x", action: "Follow", about: "" },
    ]);
    expect(socials.map(({ kind }) => kind)).toEqual(["instagram", "youtube"]);
    expect(socials[1]).toMatchObject({ label: "YouTube", href: youtube.href });
  });

  it("gives the admin form a row for every channel, stored or not", () => {
    const rows = socialRows(readSocials([youtube]));
    expect(rows).toHaveLength(6);
    expect(rows.find(({ kind }) => kind === "tiktok")).toMatchObject({ href: "", action: "" });
  });
});

describe("parseSocialSubmission", () => {
  const submit = (href: string, action = "Follow") =>
    parseSocialSubmission({
      kind: ["tiktok", "youtube"],
      href: [href, ""],
      action: [action, ""],
      about: ["", ""],
    });

  it("stores a channel with an address and leaves one without out", () => {
    expect(submit("https://tiktok.com/@x")).toEqual({
      ok: true,
      socials: [{ kind: "tiktok", href: "https://tiktok.com/@x", action: "Follow", about: "" }],
    });
  });

  it.each(["javascript:alert(1)", "http://tiktok.com/@x", "https://user:pw@tiktok.com/@x"])(
    "refuses %s",
    (href) => {
      expect(submit(href).ok).toBe(false);
    },
  );

  it("gives a pasted address without a scheme https", () => {
    expect(submit("tiktok.com/@x")).toMatchObject({ socials: [{ href: "https://tiktok.com/@x" }] });
  });

  it("refuses an address without a button, an unknown channel and a channel twice", () => {
    expect(submit("https://tiktok.com/@x", " ").ok).toBe(false);
    const row = { href: ["https://x.com"], action: ["Follow"], about: [""] };
    expect(parseSocialSubmission({ kind: ["myspace"], ...row }).ok).toBe(false);
    expect(
      parseSocialSubmission({
        kind: ["tiktok", "tiktok"],
        href: ["https://a.com", "https://b.com"],
        action: ["Follow", "Follow"],
        about: ["", ""],
      }).ok,
    ).toBe(false);
  });
});

describe("parseResourceSubmission", () => {
  it("keeps filled rows in order and skips empty ones", () => {
    const parsed = parseResourceSubmission({
      section: ["Organizing", "", " Learning "],
      title: ["Guide", "", "Reading"],
      url: ["https://a.org", "", "https://b.org"],
    });
    expect(parsed).toEqual({
      ok: true,
      resources: [
        { section: "Organizing", title: "Guide", url: "https://a.org/" },
        { section: "Learning", title: "Reading", url: "https://b.org/" },
      ],
    });
  });

  it.each([
    ["no title", ["S"], [""], ["https://a.org"]],
    ["no link", ["S"], ["T"], [""]],
    ["no section", [""], ["T"], ["https://a.org"]],
    ["a non-https link", ["S"], ["T"], ["javascript:alert(1)"]],
  ])("refuses a row with %s", (_, section, title, url) => {
    expect(parseResourceSubmission({ section, title, url }).ok).toBe(false);
  });
});

describe("sectionsOf", () => {
  it("groups under each section in the order sections first appear", () => {
    const sections = sectionsOf([
      { section: "B", title: "1", url: "https://1" },
      { section: "A", title: "2", url: "https://2" },
      { section: "B", title: "3", url: "https://3" },
    ]);
    expect(sections.map(({ title, resources }) => [title, resources.map((r) => r.title)])).toEqual([
      ["B", ["1", "3"]],
      ["A", ["2"]],
    ]);
  });
});
