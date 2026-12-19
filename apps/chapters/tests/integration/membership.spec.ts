import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedUser } from "../helpers/seed";
import {
  approveMembershipRequest,
  createMembershipRequest,
  denyMembershipRequest,
  listPendingMembershipRequests,
} from "@sortitionusa/accounts/db/membership";
import { getUserRoles } from "@sortitionusa/accounts/db/roles";
import { recordRevocationStatement } from "@sortitionusa/accounts/db/revocations";
import { BlockedEmailError } from "@sortitionusa/accounts/accounts/blocks";
import { setUserProfile } from "@sortitionusa/accounts/db/users";
import { adminLabelFor } from "@sortitionusa/accounts/accounts/profile";

describe("membership request decisions are chapter-scoped", () => {
  it("approves a request belonging to the deciding chapter", async () => {
    const chapter = await seedChapter(env.DB, { slug: "own", displayName: "Own" });
    const applicant = await seedUser(env.DB, "applicant@example.com");
    const admin = await seedUser(env.DB, "decider@example.com");
    await createMembershipRequest(env.DB, applicant.id, chapter.id);

    const [pending] = await listPendingMembershipRequests(env.DB, chapter.id, {
      withEmails: false,
      withNames: false,
    });
    const decided = await approveMembershipRequest(env.DB, pending!.id, chapter.id, admin.id);

    expect(decided?.request.user_id).toBe(applicant.id);
    expect(decided?.request.status).toBe("approved");
    expect(decided?.chapterGrant).toBe("new-member");
    expect(
      await listPendingMembershipRequests(env.DB, chapter.id, { withEmails: false, withNames: false }),
    ).toHaveLength(0);
    // Approved with the role behind it, national membership included.
    const roles = (await getUserRoles(env.DB, applicant.id)).map((r) => [r.chapter_id, r.role]);
    expect(roles).toEqual(
      expect.arrayContaining([
        [chapter.id, "member"],
        [null, "member"],
      ]),
    );
  });

  it("refuses to decide another chapter's request, leaving it pending", async () => {
    const victimChapter = await seedChapter(env.DB, { slug: "victim", displayName: "Victim" });
    const attackerChapter = await seedChapter(env.DB, { slug: "attacker", displayName: "Attacker" });
    const applicant = await seedUser(env.DB, "victim-applicant@example.com");
    const attackerAdmin = await seedUser(env.DB, "attacker-admin@example.com");
    await createMembershipRequest(env.DB, applicant.id, victimChapter.id);

    const [pending] = await listPendingMembershipRequests(env.DB, victimChapter.id, {
      withEmails: false,
      withNames: false,
    });
    expect(await denyMembershipRequest(env.DB, pending!.id, attackerChapter.id, attackerAdmin.id)).toBeNull();
    expect(
      await approveMembershipRequest(env.DB, pending!.id, attackerChapter.id, attackerAdmin.id),
    ).toBeNull();

    // The victim chapter's queue is untouched, and nobody was granted anything.
    expect(
      await listPendingMembershipRequests(env.DB, victimChapter.id, { withEmails: false, withNames: false }),
    ).toHaveLength(1);
    expect(await getUserRoles(env.DB, applicant.id)).toEqual([]);
  });

  it("only one of two concurrent decisions applies", async () => {
    const chapter = await seedChapter(env.DB, { slug: "race-mem", displayName: "Race" });
    const applicant = await seedUser(env.DB, "race-applicant@example.com");
    const admin = await seedUser(env.DB, "race-admin@example.com");
    await createMembershipRequest(env.DB, applicant.id, chapter.id);
    const [pending] = await listPendingMembershipRequests(env.DB, chapter.id, {
      withEmails: false,
      withNames: false,
    });

    const results = await Promise.all([
      approveMembershipRequest(env.DB, pending!.id, chapter.id, admin.id).then((r) => r?.request ?? null),
      denyMembershipRequest(env.DB, pending!.id, chapter.id, admin.id),
    ]);

    const applied = results.filter((r) => r !== null);
    expect(applied).toHaveLength(1);
    // The role follows whichever won: granted with an approval, never with a denial.
    const granted = (await getUserRoles(env.DB, applicant.id)).some((r) => r.chapter_id === chapter.id);
    expect(granted).toBe(applied[0]!.status === "approved");
  });

  it("grants nothing for a request already decided", async () => {
    const chapter = await seedChapter(env.DB, { slug: "decided-mem", displayName: "Decided" });
    const applicant = await seedUser(env.DB, "decided-applicant@example.com");
    const admin = await seedUser(env.DB, "decided-admin@example.com");
    await createMembershipRequest(env.DB, applicant.id, chapter.id);
    const [pending] = await listPendingMembershipRequests(env.DB, chapter.id, {
      withEmails: false,
      withNames: false,
    });
    await denyMembershipRequest(env.DB, pending!.id, chapter.id, admin.id);

    expect(await approveMembershipRequest(env.DB, pending!.id, chapter.id, admin.id)).toBeNull();
    expect(await getUserRoles(env.DB, applicant.id)).toEqual([]);
  });

  it("denies, and refuses, an approval for an address blocked since asking", async () => {
    const chapter = await seedChapter(env.DB, { slug: "blocked-mem", displayName: "Blocked" });
    const applicant = await seedUser(env.DB, "blocked-applicant@example.com");
    const admin = await seedUser(env.DB, "blocked-admin@example.com");
    await createMembershipRequest(env.DB, applicant.id, chapter.id);
    const [pending] = await listPendingMembershipRequests(env.DB, chapter.id, {
      withEmails: false,
      withNames: false,
    });
    // The block alone, without the revocation's denial of open requests: a
    // revocation of the same inbox under another +tag, racing the request.
    await recordRevocationStatement(
      env.DB,
      { userId: applicant.id, email: "blocked-applicant+other@example.com" },
      admin.id,
    ).run();

    await expect(approveMembershipRequest(env.DB, pending!.id, chapter.id, admin.id)).rejects.toThrow(
      BlockedEmailError,
    );
    expect(await getUserRoles(env.DB, applicant.id)).toEqual([]);
    expect(
      await listPendingMembershipRequests(env.DB, chapter.id, { withEmails: false, withNames: false }),
    ).toHaveLength(0);
  });
});

describe("asking to join", () => {
  it("leaves one open request however many times, or however fast, it is asked", async () => {
    const chapter = await seedChapter(env.DB, { slug: "twice-mem", displayName: "Twice" });
    const applicant = await seedUser(env.DB, "twice-applicant@example.com");

    await Promise.all([
      createMembershipRequest(env.DB, applicant.id, chapter.id),
      createMembershipRequest(env.DB, applicant.id, chapter.id),
    ]);
    await createMembershipRequest(env.DB, applicant.id, chapter.id);

    expect(
      await listPendingMembershipRequests(env.DB, chapter.id, { withEmails: false, withNames: false }),
    ).toHaveLength(1);
  });
});

describe("what a pending request discloses", () => {
  it("carries the public name, and the address and first and last names only when asked for them", async () => {
    // The page labels an applicant by their public name for a reader who may see neither of the
    // others, so the join has to carry it; what the reader may not see, the query doesn't return.
    const chapter = await seedChapter(env.DB, { slug: "pending-label", displayName: "Pending" });
    const applicant = await seedUser(env.DB, "pending-applicant@example.com");
    await setUserProfile(env.DB, applicant.id, {
      firstName: "Dana",
      lastName: "Ruiz-Ortega",
      displayName: "Dana Ruiz",
    });
    await createMembershipRequest(env.DB, applicant.id, chapter.id);

    const [hidden] = await listPendingMembershipRequests(env.DB, chapter.id, {
      withEmails: false,
      withNames: false,
    });
    expect(hidden).toMatchObject({
      display_name: "Dana Ruiz",
      email: null,
      first_name: null,
      last_name: null,
    });
    expect(adminLabelFor(hidden!)).toBe("Dana Ruiz");

    const [shown] = await listPendingMembershipRequests(env.DB, chapter.id, {
      withEmails: true,
      withNames: true,
    });
    expect(shown).toMatchObject({ first_name: "Dana", last_name: "Ruiz-Ortega" });
    expect(adminLabelFor(shown!)).toBe("Dana Ruiz (pending-applicant@example.com)");
  });
});
