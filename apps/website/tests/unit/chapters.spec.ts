import { describe, expect, it } from "vitest";
import { chapterFromRow, type ChapterRow } from "../../src/lib/chapters";

const row: ChapterRow = {
  slug: "dc",
  display_name: "DC Chapter",
  state_code: "dc",
  scope: "state",
  locality: "",
  chapter_level: "leading",
  visibility: "public",
  goal: " Local meetups ",
  links: "[]",
  cochair_1_user_id: null,
  cochair_1_name: "",
  cochair_1_member: null,
  cochair_2_user_id: null,
  cochair_2_name: "",
  cochair_2_member: null,
};

describe("a chapter read from the database", () => {
  it("names its level, state and site", () => {
    const chapter = chapterFromRow(row);
    expect(chapter.level).toBe("Leading");
    expect(chapter.state).toBe("DC");
    expect(chapter.site).toBe("https://dc.sortitionusa.org");
    expect(chapter.goal).toBe("Local meetups");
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
    expect(chapter.cochairs).toEqual(["Ada Example", "Grace H"]);
  });

  it("leaves out a member co-chair who hasn't set a name", () => {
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
      { label: "Signal", url: "https://signal.group/#public" },
      { label: "Sign-up form", url: "https://example.org/form" },
    ]);
  });

  it("keeps a members-only chapter's goal, co-chairs and links private", () => {
    const chapter = chapterFromRow({
      ...row,
      visibility: "members_only",
      cochair_2_name: "Grace H",
      links: JSON.stringify([{ kind: "signal", url: "https://signal.group/#x", membersOnly: false }]),
    });
    expect(chapter).toMatchObject({ membersOnly: true, goal: "", cochairs: [], links: [] });
    expect(chapter.site).toBe("https://dc.sortitionusa.org");
  });
});
