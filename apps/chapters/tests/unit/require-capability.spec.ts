import { describe, expect, it } from "vitest";
import {
  accessibleAdminNav,
  requireCapability,
  type AuthLocals,
} from "@sortitionusa/accounts/rbac/authorize";
import { ADMIN_NAV_CAPABILITIES } from "@sortitionusa/accounts/rbac/capabilities";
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

const CHAPTER = { id: "chapter-1", slug: "dc" };

function locals(overrides: Partial<AuthLocals> = {}): AuthLocals {
  return {
    user: { id: "u1", email: "u@example.com" },
    roles: [],
    tenant: { kind: "chapter", chapter: CHAPTER },
    ...overrides,
  };
}

describe("requireCapability", () => {
  // Regression: the chapter id used to be read from a `locals.chapter` field
  // that App.Locals never declares. It was always undefined, so every
  // chapter-scoped role was skipped and a chapter's own admins got 403 on
  // every admin page — while the sidebar still showed them the links.
  it("resolves the chapter from locals.tenant so a chapter admin is allowed", () => {
    const result = requireCapability(
      locals({ roles: [role({ chapter_id: CHAPTER.id, role: "admin" })] }),
      "chapter.roles.grant",
    );
    expect(result).toBeNull();
  });

  it("allows a chapter editor the content capability", () => {
    const result = requireCapability(
      locals({ roles: [role({ chapter_id: CHAPTER.id, role: "editor" })] }),
      "chapter.content.edit",
    );
    expect(result).toBeNull();
  });

  it("allows a list of capabilities when the role holds every one of them", () => {
    const result = requireCapability(locals({ roles: [role({ chapter_id: CHAPTER.id, role: "editor" })] }), [
      "chapter.content.edit",
      "chapter.theme.edit",
      "chapter.visibility.edit",
    ]);
    expect(result).toBeNull();
  });

  it("403s a list where one capability is missing, even though the rest are held", () => {
    // The failure that matters: a page or form that does several things must
    // not open on the strength of the things its reader happens to be allowed.
    const result = requireCapability(locals({ roles: [role({ chapter_id: CHAPTER.id, role: "editor" })] }), [
      "chapter.content.edit",
      "chapter.emails.view",
    ]);
    expect(result?.status).toBe(403);
  });

  it("403s a coordinator on a capability their role lacks", () => {
    const result = requireCapability(
      locals({ roles: [role({ chapter_id: CHAPTER.id, role: "coordinator" })] }),
      "chapter.roles.grant",
    );
    expect(result?.status).toBe(403);
  });

  it("403s a role holder from a different chapter", () => {
    const result = requireCapability(
      locals({ roles: [role({ chapter_id: "other-chapter", role: "admin" })] }),
      "chapter.roles.grant",
    );
    expect(result?.status).toBe(403);
  });

  it("allows a global admin on any chapter", () => {
    const result = requireCapability(
      locals({ roles: [role({ chapter_id: null, role: "admin" })] }),
      "chapter.roles.grant",
    );
    expect(result).toBeNull();
  });

  it("redirects an anonymous visitor to /login", () => {
    const result = requireCapability(locals({ user: null }), "chapter.roles.grant");
    expect(result?.status).toBe(302);
    expect(result?.headers.get("location")).toBe("/login");
  });

  it("still honours an explicit chapterId override", () => {
    const result = requireCapability(
      locals({
        roles: [role({ chapter_id: "other-chapter", role: "admin" })],
        tenant: { kind: "global" },
      }),
      "chapter.roles.grant",
      { chapterId: "other-chapter" },
    );
    expect(result).toBeNull();
  });
});

describe("the admin sections a page refuses are the ones the nav withheld", () => {
  // Each admin page guards itself with the capability ADMIN_NAV_CAPABILITIES
  // names for it, which is the only reason the sidebar can be trusted. Checked
  // from both ends here: typing the URL of a section that wasn't offered has
  // to 403, and every section that was offered has to open.
  it.each(["admin", "coordinator", "editor", "member"] as const)("for a chapter %s", (name) => {
    const roles = [role({ chapter_id: CHAPTER.id, role: name })];
    const offered = new Set(accessibleAdminNav(roles, CHAPTER.id).map((item) => item.href));

    for (const item of ADMIN_NAV_CAPABILITIES) {
      const denied = requireCapability(locals({ roles }), item.capability);
      if (offered.has(item.href)) {
        expect(denied, `${name} ${item.href}`).toBeNull();
      } else {
        expect(denied?.status, `${name} ${item.href}`).toBe(403);
      }
    }
  });
});
