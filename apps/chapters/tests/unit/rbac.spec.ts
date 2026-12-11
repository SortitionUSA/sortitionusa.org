import { describe, expect, it } from "vitest";
import {
  can,
  hasChapterAccess,
  hasChapterAdmin,
  isGlobalAdmin,
  isNationalMember,
} from "@sortitionusa/accounts/rbac/authorize";
import {
  CHAPTER_ADMIN_CAPABILITIES,
  CHAPTER_ROLE_CAPABILITIES,
} from "@sortitionusa/accounts/rbac/capabilities";
import type { UserRoleRow } from "@sortitionusa/accounts/db/types";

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

  it("gives a chapter admin nothing on the national member list", () => {
    const roles = [role({ chapter_id: "c1", role: "admin" }), role({ chapter_id: null, role: "member" })];
    expect(can(roles, "global.members.view", { chapterId: "c1" })).toBe(false);
    expect(can(roles, "global.members.emails.view", { chapterId: "c1" })).toBe(false);
    expect(can(roles, "global.members.revoke", { chapterId: "c1" })).toBe(false);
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

  it("lets a coordinator and a chapter admin set the chapter's Google Calendar", () => {
    // The whole point of putting chapter.events.calendar.edit in
    // EVENT_MANAGEMENT: coordinator is hidden from the role picker now that
    // there are no events to coordinate, but the capability still has to
    // reach it in case the role comes back.
    const coordinator = [role({ chapter_id: "c1", role: "coordinator" })];
    const admin = [role({ chapter_id: "c1", role: "admin" })];
    expect(can(coordinator, "chapter.events.calendar.edit", { chapterId: "c1" })).toBe(true);
    expect(can(admin, "chapter.events.calendar.edit", { chapterId: "c1" })).toBe(true);
  });

  it("lets an editor run everything but the chapter's people and its name", () => {
    const here = { chapterId: "c1" };
    const roles = [role({ chapter_id: "c1", role: "editor" })];
    for (const capability of [
      "chapter.content.edit",
      "chapter.resources.edit",
      "chapter.visibility.edit",
      "chapter.events.create",
      "chapter.events.calendar.edit",
      "chapter.wiki.edit",
    ] as const) {
      expect(can(roles, capability, here)).toBe(true);
    }
    for (const capability of [
      "chapter.name.edit",
      "chapter.roles.grant",
      "chapter.roles.revoke",
      "chapter.emails.view",
      "chapter.membership.requests.decide",
    ] as const) {
      expect(can(roles, capability, here)).toBe(false);
    }
  });

  it("shows a chapter's members to its members, those who let themselves be listed, and to no one else", () => {
    const here = { chapterId: "c1" };
    const member = [role({ chapter_id: "c1", role: "member" })];
    expect(can(member, "chapter.roster.view", here)).toBe(true);
    expect(can(member, "chapter.members.view", here)).toBe(false);
    for (const roles of [
      [],
      [role({ chapter_id: "c2", role: "admin" })],
      [role({ chapter_id: null, role: "member" })],
    ]) {
      expect(can(roles, "chapter.roster.view", here)).toBe(false);
    }
  });

  it.each(["admin", "editor"] as const)(
    "shows a chapter %s the whole roster of their own chapter only",
    (name) => {
      const roles = [role({ chapter_id: "c1", role: name })];
      expect(can(roles, "chapter.members.view", { chapterId: "c1" })).toBe(true);
      expect(can(roles, "chapter.members.view", { chapterId: "c2" })).toBe(false);
    },
  );

  it("gives a member nothing inside their own chapter", () => {
    const roles = [role({ chapter_id: "c1", role: "member" })];
    expect(can(roles, "chapter.content.edit", { chapterId: "c1" })).toBe(false);
    expect(can(roles, "chapter.events.create", { chapterId: "c1" })).toBe(false);
    expect(can(roles, "chapter.roles.view", { chapterId: "c1" })).toBe(false);
  });

  it("gives a global admin every capability on every chapter", () => {
    const roles = [role({ chapter_id: null, role: "admin" })];
    expect(
      can(roles, [
        "global.members.view",
        "global.members.emails.view",
        "global.members.revoke",
        "global.members.unblock",
      ]),
    ).toBe(true);
    expect(can(roles, "chapter.roles.grant", { chapterId: "any-chapter" })).toBe(true);
    expect(can(roles, "global.chapters.create")).toBe(true);
    expect(can(roles, "global.admins.grant")).toBe(true);
  });

  it("gives a global admin their chapter capabilities through the table, not around it", () => {
    // This passes because the global grant carries the capability, not
    // because of who the caller is: emptying that row would refuse them.
    // "May do everything" is something the list says, so it can be qualified.
    const roles = [role({ chapter_id: null, role: "admin" })];
    expect(can(roles, "chapter.content.edit", { chapterId: "any-chapter" })).toBe(true);
    expect(can(roles, ["chapter.roles.grant", "chapter.emails.view"], { chapterId: "c9" })).toBe(true);
  });

  it("reads a global grant by its own row, not the chapter one of the same name", () => {
    // A chapter `editor` may edit that chapter's page. A global grant of the
    // same role name is not a licence to edit every chapter's page: the two
    // tables are separate, and the global one holds only `admin` and a
    // national `member`.
    const roles = [role({ chapter_id: null, role: "editor" })];
    expect(can(roles, "chapter.content.edit", { chapterId: "c1" })).toBe(false);
    expect(can(roles, "global.chapters.create")).toBe(false);
  });

  it("supports a user holding multiple roles across chapters", () => {
    const roles = [
      role({ chapter_id: "c1", role: "coordinator" }),
      role({ chapter_id: "c2", role: "admin" }),
    ];
    expect(can(roles, "chapter.events.create", { chapterId: "c1" })).toBe(true);
    expect(can(roles, "chapter.content.edit", { chapterId: "c1" })).toBe(false);
    expect(can(roles, "chapter.roles.grant", { chapterId: "c2" })).toBe(true);
    expect(can(roles, "chapter.roles.grant", { chapterId: "c1" })).toBe(false);
  });
});

describe("a national member", () => {
  const roles = [role({ chapter_id: null, role: "member" })];

  it("edits the wiki's general pages and administers nothing", () => {
    expect(isNationalMember(roles)).toBe(true);
    expect(can(roles, "global.wiki.edit")).toBe(true);
    expect(can(roles, "global.wiki.administer")).toBe(false);
    expect(can(roles, "global.chapters.create")).toBe(false);
    expect(can(roles, "global.members.view")).toBe(false);
    expect(can(roles, "global.members.emails.view")).toBe(false);
    expect(can(roles, "global.members.revoke")).toBe(false);
    expect(can(roles, "global.members.unblock")).toBe(false);
    expect(isGlobalAdmin(roles)).toBe(false);
  });

  it("holds no capability in any chapter, and isn't in one", () => {
    // A global grant answers chapter questions for every chapter, so one
    // chapter capability in this row would be that capability everywhere.
    for (const capability of CHAPTER_ROLE_CAPABILITIES.admin) {
      expect(can(roles, capability, { chapterId: "c1" }), capability).toBe(false);
    }
    expect(hasChapterAccess(roles, "c1")).toBe(false);
  });

  it("is not made by a chapter grant alone, which grantRole pairs with one", () => {
    expect(isNationalMember([role({ chapter_id: "c1", role: "member" })])).toBe(false);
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

  it("adds up capabilities across two roles", () => {
    // Nobody with only one of these roles satisfies the pair; someone holding
    // both does, because the check is over the grants, not over a single role.
    const editor = [role({ chapter_id: "c1", role: "editor" })];
    const national = [role({ id: "r2", chapter_id: null, role: "member" })];
    const both = [...editor, ...national];
    const pair = ["chapter.content.edit", "global.wiki.edit"] as const;

    expect(can(editor, pair, { chapterId: "c1" })).toBe(false);
    expect(can(national, pair, { chapterId: "c1" })).toBe(false);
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

describe("global.chapters.rename", () => {
  // Renaming lives in the registry row, so it is refused to every chapter
  // role including that chapter's own admin — the same reasoning as
  // chapter.level.edit, one prefix up.
  const RENAME = "global.chapters.rename";

  it.each(["admin", "coordinator", "editor", "member"] as const)("is refused a chapter %s", (name) => {
    const roles = [role({ chapter_id: "c1", role: name })];
    expect(can(roles, RENAME, { chapterId: "c1" })).toBe(false);
  });

  it("is held by a global admin", () => {
    expect(can([role({ chapter_id: null, role: "admin" })], RENAME)).toBe(true);
  });

  it("is held alongside the rest of the registry, not instead of any of it", () => {
    // Splitting rename out of "administer the registry" must not have moved
    // an authorization: whoever could open and close chapters can still do
    // both, and can now name one.
    const roles = [role({ chapter_id: null, role: "admin" })];
    for (const capability of [
      "global.chapters.create",
      "global.chapters.rename",
      "global.chapters.remove",
      "global.chapters.reactivate",
    ] as const) {
      expect(can(roles, capability), capability).toBe(true);
    }
  });
});

describe("chapter.level.edit", () => {
  // The level is Sortition USA's assessment of a chapter, so it is the one
  // chapter-scoped capability no chapter role holds. What makes that a real
  // guarantee rather than a note in a form is that the Design form asks this
  // same question to decide whether to render a control at all.
  const LEVEL = "chapter.level.edit";

  it.each(["admin", "coordinator", "editor", "member"] as const)("is refused a chapter %s", (name) => {
    expect(can([role({ chapter_id: "c1", role: name })], LEVEL, { chapterId: "c1" })).toBe(false);
  });

  it("is held by a global admin, on every chapter", () => {
    const roles = [role({ chapter_id: null, role: "admin" })];
    expect(can(roles, LEVEL, { chapterId: "c1" })).toBe(true);
    expect(can(roles, LEVEL, { chapterId: "c2" })).toBe(true);
  });

  it("comes with where the chapter is, and nothing else a chapter admin is refused", () => {
    const roles = [role({ chapter_id: "c1", role: "admin" })];
    for (const capability of [
      "chapter.name.edit",
      "chapter.logo.edit",
      "chapter.content.edit",
      "chapter.links.edit",
      "chapter.resources.edit",
      "chapter.theme.edit",
      "chapter.timezone.edit",
      "chapter.visibility.edit",
      "chapter.cochairs.assign",
      "chapter.membership.settings.edit",
    ] as const) {
      expect(can(roles, capability, { chapterId: "c1" }), capability).toBe(true);
    }
    expect(can(roles, LEVEL, { chapterId: "c1" })).toBe(false);
    expect(can(roles, "chapter.location.edit", { chapterId: "c1" })).toBe(false);
  });
});

describe("a chapter's people and their photos", () => {
  const as = (name: UserRoleRow["role"]) => [role({ chapter_id: "c1", role: name })];
  const here = { chapterId: "c1" };

  it("has its chairs chosen by an admin, as its roles are, and not by an editor", () => {
    for (const capability of ["chapter.cochairs.assign", "chapter.roles.grant"] as const) {
      expect(can(as("admin"), capability, here), capability).toBe(true);
      expect(can(as("editor"), capability, here), capability).toBe(false);
    }
  });

  it.each(["admin", "coordinator", "editor", "member"] as const)("lets a %s add to the gallery", (name) => {
    expect(can(as(name), "chapter.gallery.upload", here)).toBe(true);
    expect(can(as(name), "chapter.gallery.upload", { chapterId: "c2" })).toBe(false);
  });

  it("lets only an editor or an admin take out someone else's photo", () => {
    expect(can(as("admin"), "chapter.gallery.manage", here)).toBe(true);
    expect(can(as("editor"), "chapter.gallery.manage", here)).toBe(true);
    expect(can(as("coordinator"), "chapter.gallery.manage", here)).toBe(false);
    expect(can(as("member"), "chapter.gallery.manage", here)).toBe(false);
  });
});

describe("hasChapterAdmin", () => {
  // Read by the chapter's header, its admin page and the website's list of
  // chapters, so a link to the page is offered exactly where it opens.
  it.each([
    ["admin", true],
    ["editor", true],
    ["coordinator", true],
    ["member", false],
  ] as const)("is %s: %s", (name, expected) => {
    const roles = [role({ chapter_id: "c1", role: name })];
    expect(hasChapterAdmin(roles, "c1")).toBe(expected);
    expect(hasChapterAdmin(roles, "c2")).toBe(false);
    expect(CHAPTER_ADMIN_CAPABILITIES.some((capability) => can(roles, capability, { chapterId: "c1" }))).toBe(
      expected,
    );
  });

  it("is true for a global admin on a chapter they hold no role in, and false for a visitor", () => {
    expect(hasChapterAdmin([role({ chapter_id: null, role: "admin" })], "c9")).toBe(true);
    expect(hasChapterAdmin([], "c1")).toBe(false);
  });
});
