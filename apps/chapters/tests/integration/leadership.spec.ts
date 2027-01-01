import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { revokeMembership } from "@sortitionusa/accounts/accounts/revoke";
import { leadershipOf, listBoard, listLeadership } from "@sortitionusa/accounts/db/leadership";
import {
  assignTeamRole,
  listTeamRoles,
  offerTeamRole,
  setVolunteering,
} from "@sortitionusa/accounts/db/teams";
import { listTitles, listTitlesOf, setTitlesStatements } from "@sortitionusa/accounts/db/titles";
import { setUserPhotoKey, setUserPrivacy, setUserProfile } from "@sortitionusa/accounts/db/users";
import { seedChairs, seedChapter, seedRole, seedUser } from "../helpers/seed";

/** A member with everything the leadership page needs but something to lead. */
async function readyToLead(slug: string, name: string) {
  const user = await seedUser(env.DB, `${slug}@example.com`);
  await seedRole(env.DB, user.id, null, "member");
  await setUserPhotoKey(env.DB, user.id, `users/${slug}.png`);
  await setUserProfile(env.DB, user.id, {
    firstName: "",
    lastName: "",
    displayName: name,
    bio: `About ${name}.`,
  });
  await chooseLeadership(user.id, true);
  return user;
}

/** Whether the leadership page shows them, with nothing shown to anyone elsewhere. */
const chooseLeadership = (userId: string, showOnLeadership: boolean) =>
  setUserPrivacy(env.DB, userId, { photo: "admins", handle: "admins", bio: "admins", showOnLeadership });

const setTitles = (userId: string, titleIds: string[]) =>
  env.DB.batch(setTitlesStatements(env.DB, { userId, titleIds, assignedBy: userId }));
const named = async () => (await listLeadership(env.DB)).map(({ name, leads }) => ({ name, leads }));

describe("the leadership page", () => {
  it("is who leads something, by title, then team, then chapter, with all each leads", async () => {
    const [cora, tess, sid, ed, idle] = await Promise.all([
      readyToLead("lead-cora", "Cora Chair"),
      readyToLead("lead-tess", "Tess Team"),
      readyToLead("lead-sid", "Sid Secretary"),
      readyToLead("lead-ed", "Ed Director"),
      readyToLead("lead-idle", "Ida Idle"),
    ]);
    const chapter = await seedChapter(env.DB, { slug: "lead-chapter", displayName: "Lead Chapter" });
    await seedChairs(env.DB, chapter.id, [cora.id, sid.id]);
    const lead = (await listTeamRoles(env.DB)).find((role) => role.team_id === "tech" && role.is_lead)!;
    await assignTeamRole(env.DB, { userId: tess.id, roleId: lead.id, assignedBy: tess.id });
    await setTitles(sid.id, ["secretary"]);
    await setTitles(ed.id, ["board-member", "executive-director"]);

    expect(await named()).toEqual([
      { name: "Ed Director", leads: ["Executive Director", "Board Member"] },
      { name: "Sid Secretary", leads: ["Secretary", "Lead Chapter Chair"] },
      { name: "Tess Team", leads: ["Tech Team Lead"] },
      { name: "Cora Chair", leads: ["Lead Chapter Chair"] },
    ]);
    expect(await leadershipOf(env.DB, idle.id)).toEqual([]);

    // A chapter closed since is led by nobody.
    await env.DB.prepare("UPDATE chapters SET status = 'removed' WHERE id = ?").bind(chapter.id).run();
    expect((await named()).map(({ name }) => name)).toEqual(["Ed Director", "Sid Secretary", "Tess Team"]);
  });

  it("shows nobody who hasn't chosen to be there, or lacks a photo, a handle or a bio", async () => {
    const user = await readyToLead("lead-partial", "Pat Partial");
    await setTitles(user.id, ["treasurer"]);
    const shown = async () => (await named()).some(({ leads }) => leads.includes("Treasurer"));
    const profile = { firstName: "", lastName: "", displayName: "Pat Partial", bio: "About Pat." };
    expect(await shown()).toBe(true);

    await chooseLeadership(user.id, false);
    expect(await shown()).toBe(false);
    await chooseLeadership(user.id, true);

    await setUserProfile(env.DB, user.id, { ...profile, bio: "" });
    expect(await shown()).toBe(false);
    await setUserProfile(env.DB, user.id, { ...profile, displayName: "" });
    expect(await shown()).toBe(false);
    await setUserProfile(env.DB, user.id, profile);
    expect(await shown()).toBe(true);
    await setUserPhotoKey(env.DB, user.id, null);
    expect(await shown()).toBe(false);
  });

  it("calls each of two leads of a team a co-lead, and one alone its lead", async () => {
    const [ann, ben] = await Promise.all([
      readyToLead("lead-pair-ann", "Ann Pair"),
      readyToLead("lead-pair-ben", "Ben Pair"),
    ]);
    const lead = (await listTeamRoles(env.DB)).find(
      (role) => role.team_id === "event-planning" && role.is_lead,
    )!;
    await assignTeamRole(env.DB, { userId: ann.id, roleId: lead.id, assignedBy: ann.id });
    // Someone offering isn't a second lead yet.
    await setVolunteering(env.DB, ben.id, "event-planning", true);
    await offerTeamRole(env.DB, ben.id, lead.id);
    expect(await leadershipOf(env.DB, ann.id)).toEqual(["Event Planning Team Lead"]);

    await assignTeamRole(env.DB, { userId: ben.id, roleId: lead.id, assignedBy: ann.id });
    expect(await leadershipOf(env.DB, ann.id)).toEqual(["Event Planning Team Co-Lead"]);
    expect(await leadershipOf(env.DB, ben.id)).toEqual(["Event Planning Team Co-Lead"]);
  });

  it("doesn't take an offer to lead a team for leading it", async () => {
    const user = await readyToLead("lead-offer", "Olive Offer");
    const lead = (await listTeamRoles(env.DB)).find(
      (role) => role.team_id === "fundraising" && role.is_lead,
    )!;
    await setVolunteering(env.DB, user.id, "fundraising", true);
    expect(await offerTeamRole(env.DB, user.id, lead.id)).toBe(true);
    expect(await leadershipOf(env.DB, user.id)).toEqual([]);
  });
});

describe("the board", () => {
  it("is everyone with a board title, chair first, showing the reader only what each lets them see", async () => {
    // The file's tests share a database, and an earlier one leaves someone on the board.
    await env.DB.prepare("DELETE FROM user_titles").run();
    const [zoe, abe, hal, tia] = await Promise.all([
      readyToLead("board-zoe", "Zoe Chair"),
      readyToLead("board-abe", "Abe Member"),
      readyToLead("board-hal", "Hal Hidden"),
      readyToLead("board-tia", "Tia Treasurer"),
    ]);
    await setTitles(zoe.id, ["board-chair", "board-member"]);
    await setTitles(abe.id, ["treasurer", "board-member"]);
    await setTitles(hal.id, ["board-member"]);
    await setTitles(tia.id, ["treasurer"]);
    for (const { id } of [zoe, abe]) {
      await setUserPrivacy(env.DB, id, {
        photo: "members",
        handle: "members",
        bio: "members",
        showOnLeadership: false,
      });
    }

    expect(await listBoard(env.DB, "member")).toMatchObject([
      { display_name: "Zoe Chair", photo_hidden: 0, leads: ["Board Chair", "Board Member"] },
      { display_name: "Abe Member", bio: "About Abe Member.", leads: ["Treasurer", "Board Member"] },
      { display_name: "", photo_key: null, photo_hidden: 1, bio: "", leads: ["Board Member"] },
    ]);
    expect((await listBoard(env.DB, "admin")).map((member) => member.display_name)).toEqual([
      "Zoe Chair",
      "Abe Member",
      "Hal Hidden",
    ]);
  });
});

describe("titles", () => {
  it("are set as a whole, to ones that exist, and only for a member", async () => {
    expect((await listTitles(env.DB)).map((title) => title.name)).toEqual([
      "Executive Director",
      "Secretary",
      "Treasurer",
      "Board Chair",
      "Board Member",
    ]);
    const member = await readyToLead("title-member", "Mel Member");
    const outsider = await seedUser(env.DB, "title-outsider@example.com");
    const held = async (userId: string) => (await listTitlesOf(env.DB, [userId])).map((title) => title.id);

    await setTitles(member.id, ["board-chair", "treasurer", "made-up"]);
    expect(await held(member.id)).toEqual(["treasurer", "board-chair"]);
    await setTitles(member.id, ["board-chair"]);
    expect(await held(member.id)).toEqual(["board-chair"]);
    await setTitles(outsider.id, ["board-chair"]);
    expect(await held(outsider.id)).toEqual([]);

    // They go with the membership.
    await revokeMembership(env.DB, member.id, outsider.id);
    expect(await held(member.id)).toEqual([]);
  });

  it("leaves out the chair of a chapter that isn't published", async () => {
    const chair = await readyToLead("lead-early", "Early Chair");
    const chapter = await seedChapter(env.DB, { slug: "lead-early", displayName: "Early", published: false });
    await seedChairs(env.DB, chapter.id, [chair.id]);
    expect(await leadershipOf(env.DB, chair.id)).toEqual([]);
    expect((await named()).map(({ name }) => name)).not.toContain("Early Chair");
  });
});
