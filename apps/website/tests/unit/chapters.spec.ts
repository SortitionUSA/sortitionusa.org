import { readFileSync } from "node:fs";
import { parse } from "jsonc-parser";
import { describe, expect, it } from "vitest";
import {
  ACCOUNTS_SUBDOMAIN,
  chapterFromRow,
  nationalSignupUrl,
  stateLevel,
  type ChapterRow,
} from "../../src/lib/chapters";

const row: ChapterRow = {
  id: "chapter-dc",
  slug: "dc",
  display_name: "DC Chapter",
  state_code: "dc",
  scope: "state",
  locality: "",
  chapter_level: "leading",
  visibility: "public",
  accepting_members: 0,
  favicon_key: null,
  member_count: 3,
  links: "[]",
  chairs: "[]",
};

describe("a chapter read from the database", () => {
  it("is joined on its own site, and only while it takes members", () => {
    expect(chapterFromRow(row).join).toBeNull();
    expect(chapterFromRow({ ...row, accepting_members: 1 }).join).toBe(
      "http://dc.sortitionusa.localhost:4321/signup",
    );
  });

  it("names its level, state and site", () => {
    const chapter = chapterFromRow(row);
    expect(chapter.level).toBe("Leading");
    expect(chapter.state).toBe("DC");
    expect(chapter.site).toBe("http://dc.sortitionusa.localhost:4321");
  });

  it("says whether it is a state or a local chapter, and where a local one is", () => {
    expect(chapterFromRow(row)).toMatchObject({ scope: "state", locality: "" });
    expect(chapterFromRow({ ...row, scope: "local", locality: " Los Angeles " })).toMatchObject({
      scope: "local",
      locality: "Los Angeles",
    });
  });

  it("treats a level it doesn't know as not assessed", () => {
    expect(chapterFromRow({ ...row, chapter_level: "unassessed" }).level).toBe("Not assessed");
    expect(chapterFromRow({ ...row, chapter_level: "something-new" }).level).toBe("Not assessed");
  });

  // Which name a chair is shown by, and leaving out one with none, is the query's (QUERY).
  it("shows its chairs in the order the query gives, each with their photo", () => {
    const chapter = chapterFromRow({
      ...row,
      chairs: JSON.stringify([
        { name: "Ada Example", photo: "people/ada-example.jpg" },
        { name: "Grace Hopper Example", photo: null },
      ]),
    });
    expect(chapter.cochairs).toEqual([
      { name: "Ada Example", photo: "/people/ada-example.jpg" },
      { name: "Grace Hopper Example", photo: null },
    ]);
  });

  it("shows a photo a co-chair uploaded on chapters where chapters does", () => {
    const chapter = chapterFromRow({
      ...row,
      chairs: JSON.stringify([{ name: "Ada Example", photo: "users/0a1b-2c.webp" }]),
    });
    expect(chapter.cochairs).toEqual([{ name: "Ada Example", photo: "/photos/users/0a1b-2c.webp" }]);
  });

  it("shows only links marked public, and only https ones", () => {
    const links = JSON.stringify([
      { kind: "signal", url: "https://signal.group/#public", label: "", membersOnly: false },
      { kind: "substack", url: "https://dc.substack.com", label: "", membersOnly: true },
      { kind: "bluesky", url: "https://bsky.app/profile/dc", label: "" },
      { kind: "custom", url: "https://example.org/form", label: "Sign-up form", membersOnly: false },
      { kind: "telegram", url: "javascript:alert(1)", label: "", membersOnly: false },
    ]);
    expect(chapterFromRow({ ...row, links }).links).toEqual([
      { kind: "signal", label: "Signal", url: "https://signal.group/#public" },
      { kind: "custom", label: "Sign-up form", url: "https://example.org/form" },
    ]);
  });

  it("counts its members, and finds its favicon on its own site", () => {
    const chapter = chapterFromRow({ ...row, favicon_key: "chapters/dc/public/favicons/a.png" });
    expect(chapter.members).toBe(3);
    expect(chapter.favicon).toBe(
      "http://dc.sortitionusa.localhost:4321/media/chapters/dc/public/favicons/a.png",
    );
    expect(chapterFromRow(row).favicon).toBeNull();
  });

  it("keeps a members-only chapter's co-chairs, links and count private", () => {
    const chapter = chapterFromRow({
      ...row,
      visibility: "members_only",
      chairs: JSON.stringify([{ name: "Grace H", photo: null }]),
      links: JSON.stringify([{ kind: "signal", url: "https://signal.group/#x", membersOnly: false }]),
    });
    expect(chapter).toMatchObject({ membersOnly: true, cochairs: [], links: [], members: null });
    expect(chapter.site).toBe("http://dc.sortitionusa.localhost:4321");
  });
});

describe("the level a state is shaded with", () => {
  const chapter = (scope: "state" | "local", chapter_level: string) =>
    chapterFromRow({ ...row, scope, chapter_level });

  it("is its state chapter's, whatever its local chapters' are", () => {
    expect(stateLevel([chapter("local", "leading"), chapter("state", "starting")])).toBe("Starting");
  });

  it("is otherwise its most developed local chapter's", () => {
    expect(stateLevel([chapter("local", "starting"), chapter("local", "established")])).toBe("Established");
  });

  it("counts a local partner only if there is no chapter, and an unassessed one only if there is nothing else", () => {
    expect(stateLevel([chapter("local", "local_partner"), chapter("local", "starting")])).toBe("Starting");
    expect(stateLevel([chapter("local", "unassessed"), chapter("local", "local_partner")])).toBe(
      "Local Partner",
    );
    expect(stateLevel([chapter("local", "unassessed")])).toBe("Not assessed");
  });
});

describe("joining Sortition USA from the menu", () => {
  it("goes to this site's /join", () => {
    expect(nationalSignupUrl()).toBe("/join");
  });

  it("names the subdomain chapters actually serves it on, in every environment", () => {
    // Wrangler can't share the value, so this copy is held to chapters' own.
    interface Vars {
      vars?: { GLOBAL_ADMIN_SUBDOMAIN?: string };
    }
    const chapters = parse(
      readFileSync(new URL("../../../chapters/wrangler.jsonc", import.meta.url), "utf8"),
    ) as Vars & { env: Record<string, Vars> };
    const subdomains = [chapters, ...Object.values(chapters.env)].map(
      (config) => config.vars?.GLOBAL_ADMIN_SUBDOMAIN,
    );
    expect(subdomains.length).toBeGreaterThan(1);
    expect(new Set(subdomains)).toEqual(new Set([ACCOUNTS_SUBDOMAIN]));
  });
});
