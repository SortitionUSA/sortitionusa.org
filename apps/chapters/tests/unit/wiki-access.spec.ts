import { describe, expect, it } from "vitest";
import type { Role, UserRoleRow } from "@sortitionusa/accounts/db/types";
import { wikiAccess, wikiGroupsReduced } from "@sortitionusa/accounts/oidc/wikiAccess";

function role(role: Role, chapterId: string | null): UserRoleRow {
  return {
    id: `${role}-${chapterId}`,
    user_id: "u",
    chapter_id: chapterId,
    role,
    granted_by: null,
    created_at: "now",
  };
}

describe("what the wiki lets someone do", () => {
  it("makes a global admin a wiki administrator and editor", () => {
    expect(wikiAccess([role("admin", null)])).toEqual({
      groups: ["sysop", "interface-admin", "editor"],
      chapterIds: [],
    });
  });

  it.each(["admin", "editor"] as const)(
    "gives a chapter %s that chapter's section and nothing wiki-wide",
    (r) => {
      expect(wikiAccess([role(r, "c1"), role("member", "c2")])).toEqual({
        groups: [],
        chapterIds: ["c1"],
      });
    },
  );

  it.each(["coordinator", "member"] as const)("gives a chapter %s nothing on the wiki", (r) => {
    expect(wikiAccess([role(r, "c1")])).toEqual({ groups: [], chapterIds: [] });
  });

  it("lets a national member edit the general pages", () => {
    expect(wikiAccess([role("member", null)])).toEqual({ groups: ["editor"], chapterIds: [] });
  });

  it("gives nobody with no roles anything", () => {
    expect(wikiAccess([])).toEqual({ groups: [], chapterIds: [] });
  });
});

describe("whether a change takes a wiki group away", () => {
  it("is a lost group, and nothing else", () => {
    const member = role("member", null);
    const admin = role("admin", null);
    expect(wikiGroupsReduced([admin, member], [member])).toBe(true);
    expect(wikiGroupsReduced([member], [])).toBe(true);
    // Chapters aren't synced to the wiki, so losing one changes nothing there.
    expect(wikiGroupsReduced([member, role("admin", "dc")], [member])).toBe(false);
    expect(wikiGroupsReduced([member], [member, admin])).toBe(false);
  });
});
