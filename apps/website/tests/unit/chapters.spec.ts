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
  cochair_1_user_id: null,
  cochair_1_name: "",
  cochair_1_member: null,
  cochair_1_person: null,
  cochair_1_photo: null,
  cochair_2_user_id: null,
  cochair_2_name: "",
  cochair_2_member: null,
  cochair_2_person: null,
  cochair_2_photo: null,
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

  it("shows a member co-chair by the name they set, and a typed one as typed", () => {
    const chapter = chapterFromRow({
      ...row,
      cochair_1_user_id: "user-1",
      cochair_1_name: "ignored, since the slot names a member",
      cochair_1_member: "Ada Example",
      cochair_2_name: " Grace H ",
    });
    expect(chapter.cochairs).toEqual([
      { name: "Ada Example", photo: null },
      { name: "Grace H", photo: null },
    ]);
  });

  it("gives a member co-chair their account's photo, and their linked person's name if the account has none", () => {
    const chapter = chapterFromRow({
      ...row,
      cochair_1_user_id: "user-1",
      cochair_1_member: "Ada Example",
      cochair_1_person: "Ada Lovelace Example",
      cochair_1_photo: "people/ada-example.jpg",
      cochair_2_user_id: "user-2",
      cochair_2_member: "",
      cochair_2_person: "Grace Hopper Example",
      cochair_2_photo: null,
    });
    expect(chapter.cochairs).toEqual([
      { name: "Ada Example", photo: "/people/ada-example.jpg" },
      { name: "Grace Hopper Example", photo: null },
    ]);
  });

  it("shows a photo a co-chair uploaded on chapters where chapters does", () => {
    const chapter = chapterFromRow({
      ...row,
      cochair_1_user_id: "user-1",
      cochair_1_member: "Ada Example",
      cochair_1_photo: "users/0a1b-2c.webp",
    });
    expect(chapter.cochairs).toEqual([{ name: "Ada Example", photo: "/photos/users/0a1b-2c.webp" }]);
  });

  it("never gives a typed co-chair a photo", () => {
    const chapter = chapterFromRow({
      ...row,
      cochair_1_name: "Grace H",
      cochair_1_photo: "people/stray.jpg",
    });
    expect(chapter.cochairs).toEqual([{ name: "Grace H", photo: null }]);
  });

  it("leaves out a member co-chair with no name set and no linked person", () => {
    const chapter = chapterFromRow({ ...row, cochair_1_user_id: "user-1", cochair_1_member: "  " });
    expect(chapter.cochairs).toEqual([]);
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
      cochair_2_name: "Grace H",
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
  it("goes to the sign-up on chapters' accounts host", () => {
    expect(nationalSignupUrl()).toBe("http://accounts.sortitionusa.localhost:4321/signup");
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
