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
    expect(can(roles, "chapter.events.manage", { chapterId: "c1" })).toBe(true);
    expect(can(roles, "chapter.content.edit", { chapterId: "c1" })).toBe(true);
  });

  it("does not leak a chapter admin's capabilities to a different chapter", () => {
    const roles = [role({ chapter_id: "c1", role: "admin" })];
    expect(can(roles, "chapter.roles.grant", { chapterId: "c2" })).toBe(false);
  });

  it("restricts a coordinator to event management only", () => {
    const roles = [role({ chapter_id: "c1", role: "coordinator" })];
    expect(can(roles, "chapter.events.manage", { chapterId: "c1" })).toBe(true);
    expect(can(roles, "chapter.roles.grant", { chapterId: "c1" })).toBe(false);
    expect(can(roles, "chapter.content.edit", { chapterId: "c1" })).toBe(false);
  });

  it("restricts an editor to content and settings", () => {
    const roles = [role({ chapter_id: "c1", role: "editor" })];
    expect(can(roles, "chapter.content.edit", { chapterId: "c1" })).toBe(true);
    expect(can(roles, "chapter.settings.manage", { chapterId: "c1" })).toBe(true);
    expect(can(roles, "chapter.events.manage", { chapterId: "c1" })).toBe(false);
  });

  it("gives a member no capabilities", () => {
    const roles = [role({ chapter_id: "c1", role: "member" })];
    expect(can(roles, "chapter.content.edit", { chapterId: "c1" })).toBe(false);
    expect(can(roles, "chapter.events.manage", { chapterId: "c1" })).toBe(false);
  });

  it("gives a global admin every capability on every chapter", () => {
    const roles = [role({ chapter_id: null, role: "admin" })];
    expect(can(roles, "chapter.roles.grant", { chapterId: "any-chapter" })).toBe(true);
    expect(can(roles, "global.chapters.manage")).toBe(true);
    expect(can(roles, "global.roles.grant")).toBe(true);
  });

  it("supports a user holding multiple roles across chapters", () => {
    const roles = [
      role({ chapter_id: "c1", role: "coordinator" }),
      role({ chapter_id: "c2", role: "editor" }),
    ];
    expect(can(roles, "chapter.events.manage", { chapterId: "c1" })).toBe(true);
    expect(can(roles, "chapter.content.edit", { chapterId: "c1" })).toBe(false);
    expect(can(roles, "chapter.content.edit", { chapterId: "c2" })).toBe(true);
    expect(can(roles, "chapter.events.manage", { chapterId: "c2" })).toBe(false);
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
