import { describe, expect, it } from "vitest";
import { can, hasChapterAccess, isGlobalAdmin } from "../../src/lib/rbac/authorize";
import {
  CHAPTER_ROLE_CAPABILITIES,
  GLOBAL_ROLE_CAPABILITIES,
  type Capability,
} from "../../src/lib/rbac/capabilities";
import type { Role, UserRoleRow } from "../../src/lib/db/types";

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

/**
 * What each role may do, written out by hand.
 *
 * The capability list was split into narrower names on the promise that not a
 * single authorization moved. Deriving this expectation from the bundles that
 * build CHAPTER_ROLE_CAPABILITIES would assert nothing — it would agree with
 * whatever those said — so it is spelled out instead, and any capability
 * added, removed or re-homed has to be argued for here too.
 */
const EXPECTED_CHAPTER_CAPABILITIES: Record<Role, Capability[]> = {
  // Everything a chapter has: its people, its events, its page, its settings.
  admin: [
    "chapter.roles.view",
    "chapter.roles.grant",
    "chapter.roles.revoke",
    "chapter.membership.requests.view",
    "chapter.membership.requests.decide",
    "chapter.emails.view",
    "chapter.events.view",
    "chapter.events.create",
    "chapter.events.cancel",
    "chapter.design.view",
    "chapter.members.view",
    "chapter.content.edit",
    "chapter.photo.manage",
    "chapter.cochairs.assign",
    "chapter.theme.edit",
    "chapter.membership.settings.edit",
    "chapter.visibility.edit",
    "chapter.timezone.edit",
  ],
  // Was the single chapter.events.manage, and nothing more.
  coordinator: ["chapter.events.view", "chapter.events.create", "chapter.events.cancel"],
  // The public page and the settings on its form — no authority over people
  // beyond seeing who they are, and no addresses.
  editor: [
    "chapter.design.view",
    "chapter.members.view",
    "chapter.content.edit",
    "chapter.photo.manage",
    "chapter.cochairs.assign",
    "chapter.theme.edit",
    "chapter.membership.settings.edit",
    "chapter.visibility.edit",
    "chapter.timezone.edit",
  ],
  // Membership itself is the permission; it grants nothing else.
  member: [],
};

describe("the capability table", () => {
  it.each(Object.keys(EXPECTED_CHAPTER_CAPABILITIES) as Role[])(
    "gives %s exactly the capabilities it is meant to have",
    (r) => {
      expect([...CHAPTER_ROLE_CAPABILITIES[r]].sort()).toEqual([...EXPECTED_CHAPTER_CAPABILITIES[r]].sort());
    },
  );

  it("gives the global admin role the whole global surface and nothing chapter-scoped", () => {
    expect([...(GLOBAL_ROLE_CAPABILITIES.admin ?? [])].sort()).toEqual(
      [
        "global.chapters.create",
        "global.chapters.remove",
        "global.chapters.reactivate",
        "global.admins.grant",
        "global.admins.revoke",
        "global.chapters.roles.grant",
        "global.chapters.roles.revoke",
      ].sort(),
    );
  });

  it("grants no capability to a role that isn't listed for it", () => {
    // Every chapter capability the table hands out, so the check below covers
    // the whole list rather than the handful someone thought to name.
    const all = new Set(Object.values(CHAPTER_ROLE_CAPABILITIES).flat());
    for (const r of Object.keys(EXPECTED_CHAPTER_CAPABILITIES) as Role[]) {
      const roles = [role({ chapter_id: "c1", role: r })];
      const expected = new Set<Capability>(EXPECTED_CHAPTER_CAPABILITIES[r]);
      for (const capability of all) {
        expect(can(roles, capability, { chapterId: "c1" })).toBe(expected.has(capability));
      }
    }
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
