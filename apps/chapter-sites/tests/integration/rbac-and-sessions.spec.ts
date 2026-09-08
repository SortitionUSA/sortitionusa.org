import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { getUserRoles, grantRole, revokeRole } from "../../src/lib/db/roles";
import { can, hasChapterAccess, isGlobalAdmin } from "../../src/lib/rbac/authorize";
import type { Capability, CapabilityRequirement } from "../../src/lib/rbac/capabilities";
import type { Role } from "../../src/lib/db/types";
import { generateToken, hashToken } from "../../src/lib/auth/tokens";
import { createSessionRecord, getValidSession } from "../../src/lib/db/sessions";

describe("role grants persist to D1 and drive real capability checks", () => {
  it("grants and revokes a chapter role", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc", displayName: "DC" });
    const user = await seedUser(env.DB, "coordinator@example.com");
    await seedRole(env.DB, user.id, chapter.id, "coordinator");

    let roles = await getUserRoles(env.DB, user.id);
    expect(can(roles, "chapter.events.create", { chapterId: chapter.id })).toBe(true);
    expect(can(roles, "chapter.roles.grant", { chapterId: chapter.id })).toBe(false);

    await revokeRole(env.DB, user.id, chapter.id, "coordinator");
    roles = await getUserRoles(env.DB, user.id);
    expect(can(roles, "chapter.events.create", { chapterId: chapter.id })).toBe(false);
  });

  it("granting the same role twice doesn't duplicate the row", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc2", displayName: "DC2" });
    const user = await seedUser(env.DB, "editor@example.com");
    await grantRole(env.DB, user.id, chapter.id, "editor", null);
    await grantRole(env.DB, user.id, chapter.id, "editor", null);

    const roles = await getUserRoles(env.DB, user.id);
    expect(roles.filter((r) => r.role === "editor" && r.chapter_id === chapter.id)).toHaveLength(1);
  });

  it("a global admin passes every chapter capability check without a per-chapter grant", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc3", displayName: "DC3" });
    const user = await seedUser(env.DB, "root@example.com");
    await seedRole(env.DB, user.id, null, "admin");

    const roles = await getUserRoles(env.DB, user.id);
    expect(isGlobalAdmin(roles)).toBe(true);
    expect(hasChapterAccess(roles, chapter.id)).toBe(true);
    expect(can(roles, "chapter.roles.grant", { chapterId: chapter.id })).toBe(true);
    expect(can(roles, "global.chapters.create")).toBe(true);
  });

  it("a user can hold independent roles on two different chapters", async () => {
    const chapterA = await seedChapter(env.DB, { slug: "a", displayName: "A" });
    const chapterB = await seedChapter(env.DB, { slug: "b", displayName: "B" });
    const user = await seedUser(env.DB, "multi@example.com");
    await seedRole(env.DB, user.id, chapterA.id, "coordinator");
    await seedRole(env.DB, user.id, chapterB.id, "editor");

    const roles = await getUserRoles(env.DB, user.id);
    expect(can(roles, "chapter.events.create", { chapterId: chapterA.id })).toBe(true);
    expect(can(roles, "chapter.content.edit", { chapterId: chapterA.id })).toBe(false);
    expect(can(roles, "chapter.content.edit", { chapterId: chapterB.id })).toBe(true);
    expect(can(roles, "chapter.events.create", { chapterId: chapterB.id })).toBe(false);
  });
});

/**
 * The capability list was split into narrower names, and the roles were
 * re-pointed at the pieces. This is the check that nothing moved while that
 * happened: each row is the requirement one action actually carries, and the
 * roles that could reach it before the split.
 *
 * It runs against grants read back out of D1 rather than hand-built role
 * rows, because the table and the query are what an admin actually meets.
 */
const ACTION_REQUIREMENTS: {
  action: string;
  requirement: CapabilityRequirement;
  allowed: Role[];
}[] = [
  // Was chapter.content.edit alone. The form writes all seven in one POST.
  {
    action: "design.updateSettings",
    requirement: [
      "chapter.content.edit",
      "chapter.photo.manage",
      "chapter.cochairs.assign",
      "chapter.theme.edit",
      "chapter.membership.settings.edit",
      "chapter.visibility.edit",
      "chapter.timezone.edit",
    ],
    allowed: ["admin", "editor"],
  },
  // Were chapter.events.manage.
  { action: "events.create", requirement: "chapter.events.create", allowed: ["admin", "coordinator"] },
  { action: "events.cancel", requirement: "chapter.events.cancel", allowed: ["admin", "coordinator"] },
  // Were chapter.roles.grant. Approving a request also grants a role, so
  // deciding one needs both.
  { action: "roles.grant", requirement: "chapter.roles.grant", allowed: ["admin"] },
  { action: "roles.revoke", requirement: "chapter.roles.revoke", allowed: ["admin"] },
  {
    action: "roles.decideMembership",
    requirement: ["chapter.membership.requests.decide", "chapter.roles.grant"],
    allowed: ["admin"],
  },
];

const PAGE_REQUIREMENTS: { page: string; requirement: Capability; allowed: Role[] }[] = [
  { page: "/admin/roles", requirement: "chapter.roles.view", allowed: ["admin"] },
  { page: "/admin/design", requirement: "chapter.design.view", allowed: ["admin", "editor"] },
  { page: "/admin/events", requirement: "chapter.events.view", allowed: ["admin", "coordinator"] },
];

describe("the split capability list authorizes exactly what the coarse one did", () => {
  const ROLES: Role[] = ["admin", "coordinator", "editor", "member"];

  it.each(ACTION_REQUIREMENTS)("$action", async ({ action, requirement, allowed }) => {
    const chapter = await seedChapter(env.DB, {
      slug: `req-${action.replace(/\W/g, "-").toLowerCase()}`,
      displayName: action,
    });
    for (const r of ROLES) {
      const user = await seedUser(env.DB, `${chapter.slug}-${r}@example.com`);
      await seedRole(env.DB, user.id, chapter.id, r);
      const roles = await getUserRoles(env.DB, user.id);
      expect(can(roles, requirement, { chapterId: chapter.id })).toBe(allowed.includes(r));
    }
  });

  it.each(PAGE_REQUIREMENTS)("$page", async ({ page, requirement, allowed }) => {
    const chapter = await seedChapter(env.DB, {
      slug: `pg-${page.replace(/\W/g, "-").replace(/^-+/, "")}`,
      displayName: page,
    });
    for (const r of ROLES) {
      const user = await seedUser(env.DB, `${chapter.slug}-${r}@example.com`);
      await seedRole(env.DB, user.id, chapter.id, r);
      const roles = await getUserRoles(env.DB, user.id);
      expect(can(roles, requirement, { chapterId: chapter.id })).toBe(allowed.includes(r));
    }
  });

  it("refuses a multi-capability requirement when only part of it is held", async () => {
    // The one that would go unnoticed: an editor holds six of the seven
    // capabilities the Design form writes, so a check that settled for any of
    // them — or for the first — would let them save fields they may not.
    const chapter = await seedChapter(env.DB, { slug: "req-partial", displayName: "Partial" });
    const editor = await seedUser(env.DB, "req-partial-editor@example.com");
    await seedRole(env.DB, editor.id, chapter.id, "editor");
    const roles = await getUserRoles(env.DB, editor.id);

    const design = ACTION_REQUIREMENTS[0]!.requirement as readonly Capability[];
    for (const capability of design) {
      expect(can(roles, capability, { chapterId: chapter.id })).toBe(true);
    }
    const designPlusAddresses: readonly [Capability, ...Capability[]] = ["chapter.emails.view", ...design];
    expect(can(roles, designPlusAddresses, { chapterId: chapter.id })).toBe(false);
  });
});

describe("sessions are host-scoped in D1", () => {
  it("a session is only valid for the host it was issued on", async () => {
    const user = await seedUser(env.DB, "host-scoped@example.com");
    const raw = generateToken();
    const hashed = await hashToken(raw);
    await createSessionRecord(env.DB, user.id, "dc.sortitionusa.org", hashed);

    const validOnIssuingHost = await getValidSession(env.DB, hashed, "dc.sortitionusa.org");
    expect(validOnIssuingHost?.user_id).toBe(user.id);

    const invalidOnOtherHost = await getValidSession(env.DB, hashed, "nyc.sortitionusa.org");
    expect(invalidOnOtherHost).toBeNull();
  });
});
