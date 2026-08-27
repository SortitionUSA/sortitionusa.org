import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedUser } from "../helpers/seed";
import {
  createMembershipRequest,
  decideMembershipRequest,
  listPendingMembershipRequests,
} from "../../src/lib/db/membership";

describe("membership request decisions are chapter-scoped", () => {
  it("approves a request belonging to the deciding chapter", async () => {
    const chapter = await seedChapter(env.DB, { slug: "own", displayName: "Own" });
    const applicant = await seedUser(env.DB, "applicant@example.com");
    const admin = await seedUser(env.DB, "decider@example.com");
    await createMembershipRequest(env.DB, applicant.id, chapter.id);

    const [pending] = await listPendingMembershipRequests(env.DB, chapter.id);
    const decided = await decideMembershipRequest(env.DB, pending!.id, chapter.id, "approved", admin.id);

    expect(decided?.user_id).toBe(applicant.id);
    expect(await listPendingMembershipRequests(env.DB, chapter.id)).toHaveLength(0);
  });

  it("refuses to decide another chapter's request, leaving it pending", async () => {
    const victimChapter = await seedChapter(env.DB, { slug: "victim", displayName: "Victim" });
    const attackerChapter = await seedChapter(env.DB, { slug: "attacker", displayName: "Attacker" });
    const applicant = await seedUser(env.DB, "victim-applicant@example.com");
    const attackerAdmin = await seedUser(env.DB, "attacker-admin@example.com");
    await createMembershipRequest(env.DB, applicant.id, victimChapter.id);

    const [pending] = await listPendingMembershipRequests(env.DB, victimChapter.id);
    const decided = await decideMembershipRequest(
      env.DB,
      pending!.id,
      attackerChapter.id,
      "denied",
      attackerAdmin.id,
    );

    expect(decided).toBeNull();
    // The victim chapter's queue is untouched.
    expect(await listPendingMembershipRequests(env.DB, victimChapter.id)).toHaveLength(1);
  });

  it("only one of two concurrent decisions applies", async () => {
    const chapter = await seedChapter(env.DB, { slug: "race-mem", displayName: "Race" });
    const applicant = await seedUser(env.DB, "race-applicant@example.com");
    const admin = await seedUser(env.DB, "race-admin@example.com");
    await createMembershipRequest(env.DB, applicant.id, chapter.id);
    const [pending] = await listPendingMembershipRequests(env.DB, chapter.id);

    const results = await Promise.all([
      decideMembershipRequest(env.DB, pending!.id, chapter.id, "approved", admin.id),
      decideMembershipRequest(env.DB, pending!.id, chapter.id, "denied", admin.id),
    ]);

    expect(results.filter((r) => r !== null)).toHaveLength(1);
  });
});
