import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import {
  countPeople,
  getUserRoles,
  grantRole,
  listChapterGrantsHeld,
  listNationalMembers,
} from "@sortitionusa/accounts/db/roles";
import { setUserTeams } from "@sortitionusa/accounts/db/teams";
import { planRevocation, revokeMembership } from "@sortitionusa/accounts/accounts/revoke";
import { Refusal } from "@sortitionusa/accounts/refusal";
import { BlockedEmailError } from "@sortitionusa/accounts/accounts/blocks";
import {
  isEmailBlocked,
  liftBlock,
  listStandingRevocations,
  recordRevocationStatement,
} from "@sortitionusa/accounts/db/revocations";
import { createSessionRecord } from "@sortitionusa/accounts/db/sessions";
import { createMembershipRequest, listPendingMembershipRequests } from "@sortitionusa/accounts/db/membership";
import { setUserDisplayName } from "@sortitionusa/accounts/db/users";
import { createMagicLinkToken } from "@sortitionusa/accounts/db/magicLinks";
import { requestMagicLink, verifyMagicLink } from "@sortitionusa/accounts/auth/magicLink";
import { generateToken, hashToken } from "@sortitionusa/accounts/auth/tokens";
import { hasChapterAccess, isNationalMember } from "@sortitionusa/accounts/rbac/authorize";
import { joinAsMember, joinableChapter } from "@sortitionusa/accounts/accounts/join";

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

  it("lists a global admin, who is a member by being one", async () => {
    const admin = await seedUser(env.DB, "listed-admin@example.com");
    await seedRole(env.DB, admin.id, null, "admin");

    const { members: found } = await listNationalMembers(env.DB, {
      search: "listed-admin",
      withEmails: true,
      role: "global-admin",
    });
    expect(found.map((m) => m.user_id)).toEqual([admin.id]);
  });
});

describe("narrowing the national member list", () => {
  it("filters by role, chapter and team, together meaning and", async () => {
    const north = await seedChapter(env.DB, { slug: "filter-north", displayName: "Filter North" });
    const south = await seedChapter(env.DB, { slug: "filter-south", displayName: "Filter South" });
    const ada = await nationalMember("filter-ada@example.com", "Filter Ada");
    const bo = await nationalMember("filter-bo@example.com", "Filter Bo");
    const cy = await nationalMember("filter-cy@example.com", "Filter Cy");
    await seedRole(env.DB, ada.id, north.id, "admin");
    await seedRole(env.DB, bo.id, south.id, "admin");
    await seedRole(env.DB, cy.id, north.id, "member");
    await seedRole(env.DB, cy.id, null, "admin");
    await setUserTeams(env.DB, bo.id, ["tech"]);

    const names = async (filters: Parameters<typeof listNationalMembers>[1]) =>
      (await listNationalMembers(env.DB, filters)).members.map((m) => m.display_name).sort();
    const base = { search: "Filter ", withEmails: false };

    expect(await names({ ...base, chapterId: north.id })).toEqual(["Filter Ada", "Filter Cy"]);
    expect(await names({ ...base, role: "admin" })).toEqual(["Filter Ada", "Filter Bo"]);
    expect(await names({ ...base, role: "admin", chapterId: north.id })).toEqual(["Filter Ada"]);
    expect(await names({ ...base, role: "global-admin" })).toEqual(["Filter Cy"]);
    expect(await names({ ...base, role: "global-admin", chapterId: south.id })).toEqual([]);
    expect(await names({ ...base, teamId: "tech" })).toEqual(["Filter Bo"]);
    expect(await names({ ...base, teamId: "tech", chapterId: north.id })).toEqual([]);
    expect(await names({ ...base, chapterId: "no-such-chapter" })).toEqual([]);
  });

  it("finds a chapter's chairs by their co-chair slots", async () => {
    const chaired = await nationalMember("filter-chair@example.com", "Filter Chair");
    const chapter = await seedChapter(env.DB, { slug: "filter-chaired", displayName: "Filter Chaired" });
    await seedRole(env.DB, chaired.id, chapter.id, "admin");
    await env.DB.prepare("UPDATE chapters SET cochair_1_user_id = ? WHERE id = ?")
      .bind(chaired.id, chapter.id)
      .run();

    const { members } = await listNationalMembers(env.DB, {
      search: "Filter Chair",
      withEmails: false,
      role: "chair",
      chapterId: chapter.id,
    });
    expect(members.map((m) => m.user_id)).toEqual([chaired.id]);
  });

  it("counts members, those in chapters, volunteers and global admins", async () => {
    const before = await countPeople(env.DB);
    const chapter = await seedChapter(env.DB, { slug: "count-chapter", displayName: "Count Chapter" });
    const member = await nationalMember("count-member@example.com", "Count Member");
    await seedRole(env.DB, member.id, chapter.id, "member");
    await setUserTeams(env.DB, member.id, ["tech", "chapters"]);
    // Not a member: neither counted as one nor as a volunteer.
    const outsider = await seedUser(env.DB, "count-outsider@example.com");
    await setUserTeams(env.DB, outsider.id, ["tech"]);
    // A global admin, and so a member, and a volunteer by being on a team.
    const admin = await seedUser(env.DB, "count-admin@example.com");
    await seedRole(env.DB, admin.id, null, "admin");
    await setUserTeams(env.DB, admin.id, ["tech"]);

    const after = await countPeople(env.DB);
    expect(after.members - before.members).toBe(2);
    expect(after.inChapters - before.inChapters).toBe(1);
    expect(after.volunteers - before.volunteers).toBe(2);
    expect(after.globalAdmins - before.globalAdmins).toBe(1);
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
});

describe("revoking a membership", () => {
  it("takes them out of every chapter, denies what they have pending, and ends their sessions", async () => {
    const dc = await seedChapter(env.DB, { slug: "rv-dc", displayName: "DC" });
    const sf = await seedChapter(env.DB, { slug: "rv-sf", displayName: "SF" });
    const revoker = await seedUser(env.DB, "revoker@example.com");
    const user = await seedUser(env.DB, "revoked@example.com");
    await seedRole(env.DB, user.id, dc.id, "editor");
    await createMembershipRequest(env.DB, user.id, sf.id);
    await createSessionRecord(env.DB, user.id, "dc.sortitionusa.org", await hashToken(generateToken()));

    await revokeMembership(env.DB, user.id, revoker.id);

    expect(await getUserRoles(env.DB, user.id)).toEqual([]);
    expect(await listPendingMembershipRequests(env.DB, sf.id)).toEqual([]);
    const sessions = await env.DB.prepare("SELECT 1 FROM sessions WHERE user_id = ?").bind(user.id).all();
    expect(sessions.results).toEqual([]);
  });

  it("touches nobody else", async () => {
    const chapter = await seedChapter(env.DB, { slug: "rv-other", displayName: "Other" });
    const revoked = await seedUser(env.DB, "rv-gone@example.com");
    const bystander = await seedUser(env.DB, "rv-stays@example.com");
    await seedRole(env.DB, revoked.id, chapter.id, "member");
    await seedRole(env.DB, bystander.id, chapter.id, "member");

    await revokeMembership(env.DB, revoked.id, revoked.id);

    const roles = await getUserRoles(env.DB, bystander.id);
    expect(isNationalMember(roles)).toBe(true);
    expect(hasChapterAccess(roles, chapter.id)).toBe(true);
    expect(await isEmailBlocked(env.DB, "rv-stays@example.com")).toBe(false);
  });

  it("refuses to block a global admin, who would be locked out holding every chapter", async () => {
    const admin = await seedUser(env.DB, "rv-admin+tag@example.com");
    await seedRole(env.DB, admin.id, null, "admin");
    const sibling = await seedUser(env.DB, "rv-admin@example.com");
    await seedRole(env.DB, sibling.id, null, "member");

    // Revoking the sibling would block the admin's address too.
    await expect(revokeMembership(env.DB, sibling.id, admin.id)).rejects.toThrow(Refusal);
    expect(isNationalMember(await getUserRoles(env.DB, sibling.id))).toBe(true);
    expect(await isEmailBlocked(env.DB, "rv-admin@example.com")).toBe(false);
  });
});

describe("the block a revocation leaves", () => {
  it("covers the same inbox under every +tag, and revokes the accounts already there", async () => {
    const chapter = await seedChapter(env.DB, { slug: "blk", displayName: "Block" });
    const a = await seedUser(env.DB, "attacker+a@example.com");
    const b = await seedUser(env.DB, "attacker+b@example.com");
    const other = await seedUser(env.DB, "attacker2@example.com");
    await seedRole(env.DB, a.id, chapter.id, "member");
    await seedRole(env.DB, b.id, chapter.id, "member");
    await seedRole(env.DB, other.id, chapter.id, "member");

    const plan = await planRevocation(env.DB, a.id);
    expect(plan?.accounts.map(({ user }) => user.email)).toEqual([
      "attacker+a@example.com",
      "attacker+b@example.com",
    ]);

    await revokeMembership(env.DB, a.id, other.id);

    expect(await getUserRoles(env.DB, b.id)).toEqual([]);
    for (const address of ["attacker+a@example.com", "Attacker+new@Example.com", "attacker@example.com"]) {
      expect(await isEmailBlocked(env.DB, address), address).toBe(true);
    }
    expect(await isEmailBlocked(env.DB, "attacker2@example.com")).toBe(false);
    expect(isNationalMember(await getUserRoles(env.DB, other.id))).toBe(true);
  });

  it("treats googlemail.com as gmail.com", async () => {
    const chapter = await seedChapter(env.DB, { slug: "blk-gmail", displayName: "Gmail" });
    const gmail = await seedUser(env.DB, "gmailer+x@gmail.com");
    const aliased = await seedUser(env.DB, "gmailer@googlemail.com");
    await seedRole(env.DB, gmail.id, chapter.id, "member");
    await seedRole(env.DB, aliased.id, chapter.id, "member");

    const plan = await planRevocation(env.DB, gmail.id);
    expect(plan?.accounts.map(({ user }) => user.email)).toEqual([
      "gmailer+x@gmail.com",
      "gmailer@googlemail.com",
    ]);

    await revokeMembership(env.DB, gmail.id, gmail.id);

    expect(await getUserRoles(env.DB, aliased.id)).toEqual([]);
    for (const address of ["gmailer@gmail.com", "gmailer+y@googlemail.com"]) {
      expect(await isEmailBlocked(env.DB, address), address).toBe(true);
    }
  });

  it("refuses any role to a blocked address, however it is asked for", async () => {
    const chapter = await seedChapter(env.DB, { slug: "blk-grant", displayName: "Grant" });
    const revoked = await seedUser(env.DB, "grant-blocked@example.com");
    await seedRole(env.DB, revoked.id, null, "member");
    await revokeMembership(env.DB, revoked.id, revoked.id);

    const fresh = await seedUser(env.DB, "grant-blocked+again@example.com");
    await expect(grantRole(env.DB, fresh.id, chapter.id, "member", null)).rejects.toThrow(BlockedEmailError);
    await expect(grantRole(env.DB, revoked.id, null, "admin", null)).rejects.toThrow(BlockedEmailError);
    expect(await getUserRoles(env.DB, fresh.id)).toEqual([]);
  });

  it("mails a blocked address no link, and won't honour one mailed before the block", async () => {
    const user = await seedUser(env.DB, "mailed@example.com");
    await seedRole(env.DB, user.id, null, "member");
    const early = generateToken();
    await createMagicLinkToken(
      env.DB,
      await hashToken(early),
      "mailed@example.com",
      "login",
      null,
      null,
      null,
      null,
    );

    await revokeMembership(env.DB, user.id, user.id);

    const captured: string[] = [];
    for (const purpose of ["login", "signup"] as const) {
      await requestMagicLink(
        env.DB,
        env as never,
        { email: "mailed+other@example.com", purpose, chapterId: null, verifyUrlBase: "https://x/verify" },
        { debugCapture: async (token) => void captured.push(token) },
      );
    }
    expect(captured).toEqual([]);
    expect(await verifyMagicLink(env.DB, early)).toEqual({ outcome: "invalid" });
  });

  it("stands once per inbox, however many of its addresses are revoked", async () => {
    const user = await seedUser(env.DB, "twice@example.com");
    await revokeMembership(env.DB, user.id, user.id);
    await recordRevocationStatement(
      env.DB,
      { userId: user.id, email: "twice+again@example.com" },
      user.id,
    ).run();

    const standing = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM membership_revocations WHERE email_key = 'twice@example.com' AND lifted_at IS NULL",
    ).first<{ n: number }>();
    expect(standing?.n).toBe(1);
  });

  it("is listed until lifted, and lifting lets the address back in without restoring anything", async () => {
    const user = await seedUser(env.DB, "lifted@example.com");
    await setUserDisplayName(env.DB, user.id, "Lifted Person");
    await seedRole(env.DB, user.id, null, "member");
    const admin = await seedUser(env.DB, "lifter@example.com");
    await revokeMembership(env.DB, user.id, admin.id);

    const standing = await listStandingRevocations(env.DB, { withEmails: false });
    const mine = standing.find((r) => r.display_name === "Lifted Person");
    expect(mine).toMatchObject({ email: null });

    await liftBlock(env.DB, mine!.id, admin.id);

    expect(await isEmailBlocked(env.DB, "lifted@example.com")).toBe(false);
    expect((await listStandingRevocations(env.DB, { withEmails: true })).map((r) => r.id)).not.toContain(
      mine!.id,
    );
    expect(await getUserRoles(env.DB, user.id)).toEqual([]);
    const record = await env.DB.prepare("SELECT lifted_by FROM membership_revocations WHERE id = ?")
      .bind(mine!.id)
      .first<{ lifted_by: string }>();
    expect(record?.lifted_by).toBe(admin.id);
  });
});

describe("becoming a member, the step after a sign-up", () => {
  async function signedUp(email: string, chapterId: string | null) {
    const raw = generateToken();
    await createMagicLinkToken(env.DB, await hashToken(raw), email, "signup", chapterId, null, null, null);
    const result = await verifyMagicLink(env.DB, raw);
    if (result.outcome !== "signed_up") throw new Error(`expected a sign-up, got ${result.outcome}`);
    return result;
  }

  it("confirming a sign-up signs the person in a member of nothing, with the chapter carried on", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "carried", displayName: "Carried" },
      { acceptingMembers: true },
    );
    const result = await signedUp("confirmed-only@example.com", chapter.id);
    expect(result.chapterId).toBe(chapter.id);
    expect(await getUserRoles(env.DB, result.user.id)).toEqual([]);
  });

  it("joins Sortition USA alone", async () => {
    const { user } = await signedUp("joins-alone@example.com", null);
    expect(await joinAsMember(env.DB, user.id, null)).toEqual({
      awaitingApproval: false,
      news: null,
    });
    const roles = await getUserRoles(env.DB, user.id);
    expect(isNationalMember(roles)).toBe(true);
    expect(roles.every((r) => r.chapter_id === null)).toBe(true);
  });

  it("joins an open chapter at once", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "open-join", displayName: "Open" },
      { acceptingMembers: true },
    );
    const { user } = await signedUp("joins-open@example.com", chapter.id);
    expect(await joinAsMember(env.DB, user.id, chapter)).toEqual({
      awaitingApproval: false,
      news: { kind: "signed-up" },
    });
    const roles = await getUserRoles(env.DB, user.id);
    expect(isNationalMember(roles)).toBe(true);
    expect(hasChapterAccess(roles, chapter.id)).toBe(true);
  });

  it("asks nothing of a chapter for someone already in it", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "apply-again", displayName: "Apply again" },
      { acceptingMembers: true, requiresApproval: true },
    );
    const { user } = await signedUp("already-in@example.com", chapter.id);
    await grantRole(env.DB, user.id, chapter.id, "member", null);

    expect(await joinAsMember(env.DB, user.id, chapter)).toEqual({ awaitingApproval: false, news: null });
    expect(await listPendingMembershipRequests(env.DB, chapter.id)).toHaveLength(0);
  });

  it("makes an applicant a national member at once, with the chapter still to decide", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "apply", displayName: "Apply" },
      { acceptingMembers: true, requiresApproval: true },
    );
    const { user } = await signedUp("applicant@example.com", chapter.id);
    expect(await joinAsMember(env.DB, user.id, chapter)).toEqual({
      awaitingApproval: true,
      news: { kind: "requested" },
    });
    const roles = await getUserRoles(env.DB, user.id);
    expect(isNationalMember(roles)).toBe(true);
    expect(hasChapterAccess(roles, chapter.id)).toBe(false);
    expect(await listPendingMembershipRequests(env.DB, chapter.id)).toHaveLength(1);
  });

  it("offers only a chapter that can still be joined", async () => {
    await seedChapter(env.DB, { slug: "shut", displayName: "Shut" }, { acceptingMembers: false });
    const open = await seedChapter(
      env.DB,
      { slug: "still-open", displayName: "Open" },
      { acceptingMembers: true },
    );
    expect(await joinableChapter(env.DB, "shut")).toBeNull();
    expect(await joinableChapter(env.DB, "nowhere")).toBeNull();
    expect(await joinableChapter(env.DB, null)).toBeNull();
    expect((await joinableChapter(env.DB, "still-open"))?.id).toBe(open.id);
  });
});
