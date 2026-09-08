import { describe, expect, it } from "vitest";
import { can, hasChapterAccess, isGlobalAdmin } from "../../src/lib/rbac/authorize";
import type { UserRoleRow } from "../../src/lib/db/types";

function role(overrides: Partial<UserRoleRow>): UserRoleRow {
  return {
    id: "r1",
    user_id: "u1",
    chapter_id: null,
    role: "member",
    granted_by: null,
    created_at: "now",
    ...overrides,
  };
}

describe("isGlobalAdmin", () => {
  it("is true only for a chapter_id-null admin role", () => {
    expect(isGlobalAdmin([role({ chapter_id: null, role: "admin" })])).toBe(true);
    expect(isGlobalAdmin([role({ chapter_id: "c1", role: "admin" })])).toBe(false);
    expect(isGlobalAdmin([])).toBe(false);
  });
});

describe("can", () => {
  it("grants a chapter admin every chapter capability on their own chapter", () => {
    const roles = [role({ chapter_id: "c1", role: "admin" })];
    expect(can(roles, "chapter.roles.grant", { chapterId: "c1" })).toBe(true);
    expect(can(roles, "chapter.events.create", { chapterId: "c1" })).toBe(true);
    expect(can(roles, "chapter.content.edit", { chapterId: "c1" })).toBe(true);
  });

  it("does not leak a chapter admin's capabilities to a different chapter", () => {
    const roles = [role({ chapter_id: "c1", role: "admin" })];
    expect(can(roles, "chapter.roles.grant", { chapterId: "c2" })).toBe(false);
  });

  it("restricts a coordinator to event management only", () => {
    const roles = [role({ chapter_id: "c1", role: "coordinator" })];
    expect(can(roles, "chapter.events.create", { chapterId: "c1" })).toBe(true);
    expect(can(roles, "chapter.roles.grant", { chapterId: "c1" })).toBe(false);
    expect(can(roles, "chapter.content.edit", { chapterId: "c1" })).toBe(false);
  });

  it("restricts an editor to the page and its settings", () => {
    const roles = [role({ chapter_id: "c1", role: "editor" })];
    expect(can(roles, "chapter.content.edit", { chapterId: "c1" })).toBe(true);
    expect(can(roles, "chapter.visibility.edit", { chapterId: "c1" })).toBe(true);
    expect(can(roles, "chapter.events.create", { chapterId: "c1" })).toBe(false);
  });

  it("gives a member no capabilities", () => {
    const roles = [role({ chapter_id: "c1", role: "member" })];
    expect(can(roles, "chapter.content.edit", { chapterId: "c1" })).toBe(false);
    expect(can(roles, "chapter.events.create", { chapterId: "c1" })).toBe(false);
  });

  it("gives a global admin every capability on every chapter", () => {
    const roles = [role({ chapter_id: null, role: "admin" })];
    expect(can(roles, "chapter.roles.grant", { chapterId: "any-chapter" })).toBe(true);
    expect(can(roles, "global.chapters.create")).toBe(true);
    expect(can(roles, "global.admins.grant")).toBe(true);
  });

  it("gives a global admin their chapter capabilities through the table, not around it", () => {
    // There is no identity check any more: this passes because the global
    // grant carries the capability. Emptying that row would refuse them,
    // which is the point — "may do everything" is now something the list
    // says, and could be qualified.
    const roles = [role({ chapter_id: null, role: "admin" })];
    expect(can(roles, "chapter.content.edit", { chapterId: "any-chapter" })).toBe(true);
    expect(can(roles, ["chapter.roles.grant", "chapter.emails.view"], { chapterId: "c9" })).toBe(true);
  });

  it("reads a global grant by its own row, not the chapter one of the same name", () => {
    // A chapter `editor` may edit that chapter's page. A global grant of the
    // same role name is not a licence to edit every chapter's page: the two
    // tables are separate, and only `admin` appears in the global one.
    const roles = [role({ chapter_id: null, role: "editor" })];
    expect(can(roles, "chapter.content.edit", { chapterId: "c1" })).toBe(false);
    expect(can(roles, "global.chapters.create")).toBe(false);
  });

  it("supports a user holding multiple roles across chapters", () => {
    const roles = [
      role({ chapter_id: "c1", role: "coordinator" }),
      role({ chapter_id: "c2", role: "editor" }),
    ];
    expect(can(roles, "chapter.events.create", { chapterId: "c1" })).toBe(true);
    expect(can(roles, "chapter.content.edit", { chapterId: "c1" })).toBe(false);
    expect(can(roles, "chapter.content.edit", { chapterId: "c2" })).toBe(true);
    expect(can(roles, "chapter.events.create", { chapterId: "c2" })).toBe(false);
  });
});

describe("can, given several capabilities at once", () => {
  it("requires all of them, not any", () => {
    const roles = [role({ chapter_id: "c1", role: "editor" })];
    // Each half on its own is something an editor may do.
    expect(can(roles, "chapter.content.edit", { chapterId: "c1" })).toBe(true);
    expect(can(roles, ["chapter.content.edit", "chapter.theme.edit"], { chapterId: "c1" })).toBe(true);
    // Pairing one they hold with one they don't must fail, or a form that
    // writes both would go through on the strength of the weaker check.
    expect(can(roles, ["chapter.content.edit", "chapter.roles.grant"], { chapterId: "c1" })).toBe(false);
  });

  it("adds up capabilities across two roles on the same chapter", () => {
    // Nobody with only one of these roles satisfies the pair; someone holding
    // both does, because the check is over the grants, not over a single role.
    const editor = [role({ chapter_id: "c1", role: "editor" })];
    const coordinator = [role({ id: "r2", chapter_id: "c1", role: "coordinator" })];
    const both = [...editor, ...coordinator];
    const pair = ["chapter.content.edit", "chapter.events.create"] as const;

    expect(can(editor, pair, { chapterId: "c1" })).toBe(false);
    expect(can(coordinator, pair, { chapterId: "c1" })).toBe(false);
    expect(can(both, pair, { chapterId: "c1" })).toBe(true);
  });

  it("still says no to a chapter the roles are not on", () => {
    const roles = [role({ chapter_id: "c1", role: "admin" })];
    expect(can(roles, ["chapter.roles.grant", "chapter.roles.revoke"], { chapterId: "c2" })).toBe(false);
  });
});

describe("hasChapterAccess", () => {
  it("is true for a role holder on that chapter, a global admin, and false otherwise", () => {
    expect(hasChapterAccess([role({ chapter_id: "c1", role: "member" })], "c1")).toBe(true);
    expect(hasChapterAccess([role({ chapter_id: null, role: "admin" })], "c1")).toBe(true);
    expect(hasChapterAccess([role({ chapter_id: "c2", role: "admin" })], "c1")).toBe(false);
    expect(hasChapterAccess([], "c1")).toBe(false);
  });
});
