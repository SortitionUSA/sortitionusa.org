import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import {
  getNationalMember,
  getUserRoles,
  listChapterGrantsHeld,
  listNationalMembers,
  revokeMembership,
} from "../../src/lib/db/roles";
import { createMembershipRequest, listPendingMembershipRequests } from "../../src/lib/db/membership";
import { setUserDisplayName } from "../../src/lib/db/users";
import { createMagicLinkToken } from "../../src/lib/db/magicLinks";
import { verifyMagicLink } from "../../src/lib/auth/magicLink";
import { generateToken, hashToken } from "../../src/lib/auth/tokens";
import { hasChapterAccess, isGlobalAdmin, isNationalMember } from "../../src/lib/rbac/authorize";

async function nationalMember(email: string, name: string) {
  const user = await seedUser(env.DB, email);
  await setUserDisplayName(env.DB, user.id, name);
  await seedRole(env.DB, user.id, null, "member");
  return user;
}

describe("the national member list", () => {
  it("finds members by name, with when they joined", async () => {
    await nationalMember("list-ada@example.com", "Listed Ada");
    await nationalMember("list-bo@example.com", "Listed Bo");

    const { members: found } = await listNationalMembers(env.DB, { search: "listed", withEmails: true });

    expect(found.map((m) => m.display_name).sort()).toEqual(["Listed Ada", "Listed Bo"]);
    expect(found.every((m) => /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(m.joined_at))).toBe(true);
    expect(found.find((m) => m.display_name === "Listed Ada")?.email).toBe("list-ada@example.com");
  });

  it("neither returns nor searches addresses for a reader who may not see them", async () => {
    await nationalMember("hidden-address@example.com", "Quiet Member");

    // A match on an address they can't see would tell them whose it is.
    expect(
      (await listNationalMembers(env.DB, { search: "hidden-address", withEmails: false })).members,
    ).toEqual([]);
    expect(
      (await listNationalMembers(env.DB, { search: "hidden-address", withEmails: true })).members,
    ).toHaveLength(1);

    const {
      members: [byName],
    } = await listNationalMembers(env.DB, { search: "Quiet Member", withEmails: false });
    expect(byName?.email).toBeNull();
  });

  it("matches a search's % and _ as themselves", async () => {
    await nationalMember("percent@example.com", "100% Member");
    await nationalMember("plain@example.com", "1000 Member");

    const { members: found } = await listNationalMembers(env.DB, { search: "100%", withEmails: false });
    expect(found.map((m) => m.display_name)).toEqual(["100% Member"]);
  });

  it("lists nobody who holds only a chapter-less admin grant", async () => {
    const admin = await seedUser(env.DB, "unlisted-admin@example.com");
    await seedRole(env.DB, admin.id, null, "admin");

    expect(
      (await listNationalMembers(env.DB, { search: "unlisted-admin", withEmails: true })).members,
    ).toEqual([]);
  });
});

describe("what revoking would take away", () => {
  it("names every chapter grant, and which leave a chapter without an admin", async () => {
    const solo = await seedChapter(env.DB, { slug: "held-solo", displayName: "Solo" });
    const shared = await seedChapter(env.DB, { slug: "held-shared", displayName: "Shared" });
    const user = await seedUser(env.DB, "held@example.com");
    const other = await seedUser(env.DB, "held-other@example.com");
    await seedRole(env.DB, user.id, solo.id, "admin");
    await seedRole(env.DB, user.id, shared.id, "admin");
    await seedRole(env.DB, user.id, shared.id, "coordinator");
    await seedRole(env.DB, other.id, shared.id, "admin");

    expect(await listChapterGrantsHeld(env.DB, user.id)).toEqual([
      { chapter_name: "Shared", role: "admin", sole_admin: 0 },
      { chapter_name: "Shared", role: "coordinator", sole_admin: 0 },
      { chapter_name: "Solo", role: "admin", sole_admin: 1 },
    ]);
  });

  it("finds one member as the list shows them, and nobody who isn't one", async () => {
    const member = await nationalMember("one@example.com", "Just One");
    const stranger = await seedUser(env.DB, "stranger@example.com");

    expect(await getNationalMember(env.DB, member.id, { withEmails: false })).toMatchObject({
      display_name: "Just One",
      email: null,
    });
    expect((await getNationalMember(env.DB, member.id, { withEmails: true }))?.email).toBe("one@example.com");
    expect(await getNationalMember(env.DB, stranger.id, { withEmails: true })).toBeNull();
  });
});

describe("revoking a membership", () => {
  it("takes them out of every chapter and denies what they have pending, but leaves global admin", async () => {
    const dc = await seedChapter(env.DB, { slug: "rv-dc", displayName: "DC" });
    const sf = await seedChapter(env.DB, { slug: "rv-sf", displayName: "SF" });
    const revoker = await seedUser(env.DB, "revoker@example.com");
    const user = await seedUser(env.DB, "revoked@example.com");
    await seedRole(env.DB, user.id, dc.id, "editor");
    await seedRole(env.DB, user.id, null, "admin");
    await createMembershipRequest(env.DB, user.id, sf.id);

    await revokeMembership(env.DB, user.id, revoker.id);

    const roles = await getUserRoles(env.DB, user.id);
    expect(isNationalMember(roles)).toBe(false);
    expect(roles.filter((r) => r.chapter_id !== null)).toEqual([]);
    expect(isGlobalAdmin(roles)).toBe(true);
    expect(await listPendingMembershipRequests(env.DB, sf.id)).toEqual([]);
  });

  it("touches nobody else", async () => {
    const chapter = await seedChapter(env.DB, { slug: "rv-other", displayName: "Other" });
    const revoked = await seedUser(env.DB, "rv-gone@example.com");
    const bystander = await seedUser(env.DB, "rv-stays@example.com");
    await seedRole(env.DB, revoked.id, chapter.id, "member");
    await seedRole(env.DB, bystander.id, chapter.id, "member");
    await createMembershipRequest(
      env.DB,
      bystander.id,
      (await seedChapter(env.DB, { slug: "rv-q", displayName: "Q" })).id,
    );

    await revokeMembership(env.DB, revoked.id, revoked.id);

    const roles = await getUserRoles(env.DB, bystander.id);
    expect(isNationalMember(roles)).toBe(true);
    expect(hasChapterAccess(roles, chapter.id)).toBe(true);
  });
});

describe("applying to a chapter that approves its members", () => {
  it("makes a national member at once, with the chapter still to decide", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "apply", displayName: "Apply" },
      { acceptingMembers: true, requiresApproval: true },
    );
    const raw = generateToken();
    await createMagicLinkToken(
      env.DB,
      await hashToken(raw),
      "applicant@example.com",
      "signup",
      chapter.id,
      null,
      null,
    );

    const result = await verifyMagicLink(env.DB, raw);

    expect(result.outcome === "signed_up" && result.membershipPending).toBe(true);
    const roles = await getUserRoles(env.DB, (result as { user: { id: string } }).user.id);
    expect(isNationalMember(roles)).toBe(true);
    expect(hasChapterAccess(roles, chapter.id)).toBe(false);
    expect(await listPendingMembershipRequests(env.DB, chapter.id)).toHaveLength(1);
  });
});
