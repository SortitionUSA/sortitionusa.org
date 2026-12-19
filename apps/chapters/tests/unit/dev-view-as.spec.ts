import { describe, expect, it } from "vitest";
import { readDevView, viewAs } from "../../src/lib/auth/devViewAs";
import { can, hasChapterAccess, isGlobalAdmin } from "@sortitionusa/accounts/rbac/authorize";
import type { UserRow } from "@sortitionusa/accounts/db/types";

const user = { id: "u1", email: "dev@example.org", created_at: "2026-01-01 00:00:00" } as UserRow;

describe("local development's view as", () => {
  it("reads only the views it offers", () => {
    expect(readDevView("editor")).toBe("editor");
    expect(readDevView("chair")).toBeNull();
    expect(readDevView(undefined)).toBeNull();
  });

  it("logs out", () => {
    expect(viewAs("logged-out", user, "c1")).toEqual({ user: null, roles: [] });
  });

  it("holds the one role in this chapter, Sortition USA membership and nothing more", () => {
    const { user: as, roles } = viewAs("editor", user, "c1");
    expect(as).toBe(user);
    expect(can(roles, "chapter.content.edit", { chapterId: "c1" })).toBe(true);
    expect(can(roles, "chapter.roles.grant", { chapterId: "c1" })).toBe(false);
    expect(hasChapterAccess(roles, "c2")).toBe(false);
    expect(isGlobalAdmin(roles)).toBe(false);
  });
});
