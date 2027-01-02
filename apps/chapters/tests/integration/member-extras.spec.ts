import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChairs, seedChapter, seedRole, seedUser } from "../helpers/seed";
import { revokeRole } from "@sortitionusa/accounts/db/roles";
import {
  createUserIfNew,
  getUserById,
  setUserDisplayName,
  setUserNotifications,
  setUserProfile,
} from "@sortitionusa/accounts/db/users";
import { teamOfferNotices } from "@sortitionusa/accounts/accounts/teamNotice";
import {
  addTeamRole,
  assignTeamRole,
  createTeam,
  listTeamPeople,
  listTeamRoles,
  listTeams,
  listUserTeamIds,
  offerTeamRole,
  setUserTeams,
  setVolunteering,
  teamRoleTag,
  updateTeam,
  updateTeamRole,
} from "@sortitionusa/accounts/db/teams";
import { Refusal } from "@sortitionusa/accounts/refusal";
import {
  getAboutAnswers,
  readAbout,
  SURVEY_FIELDS,
  saveMemberSurvey,
  type SurveyAnswers,
} from "@sortitionusa/accounts/db/memberSurveys";

/** What /account and /join keep beyond a member's names (migration 0032). */

const blank = Object.fromEntries(SURVEY_FIELDS.map((field) => [field, null])) as SurveyAnswers;

async function survey(userId: string) {
  return env.DB.prepare("SELECT * FROM member_surveys WHERE user_id = ?")
    .bind(userId)
    .first<Record<string, string | null>>();
}

describe("a bio", () => {
  it("is kept by /account and left alone by a write that doesn't name one", async () => {
    const user = await seedUser(env.DB, "bio@example.com");
    const names = { firstName: "Bea", lastName: "Io", displayName: "Bea" };
    await setUserProfile(env.DB, user.id, { ...names, bio: "Organizer in Tucson." });
    await setUserProfile(env.DB, user.id, names);
    expect((await getUserById(env.DB, user.id))?.bio).toBe("Organizer in Tucson.");
  });
});

describe("volunteer teams", () => {
  it("are listed by name, Fundraising among them", async () => {
    expect((await listTeams(env.DB)).map((team) => team.name)).toEqual([
      "Chapters",
      "Community Development",
      "Event Planning",
      "Fundraising",
      "Model Legislation",
      "Outreach and Education",
      "Tech",
    ]);
  });

  it("are replaced as a whole, skipping an id that names no team", async () => {
    const user = await seedUser(env.DB, "teams@example.com");
    await setUserTeams(env.DB, user.id, ["tech", "chapters"]);
    await setUserTeams(env.DB, user.id, ["tech", "no-such-team", "tech"]);
    expect(await listUserTeamIds(env.DB, user.id)).toEqual(["tech"]);
  });

  it("are renamed and described only when they exist, and never to another team's name", async () => {
    expect(await updateTeam(env.DB, "tech", { name: "Tech", description: "Builds the sites." })).toBe(true);
    expect(await updateTeam(env.DB, "no-such-team", { name: "Nobody", description: "x" })).toBe(false);
    await expect(updateTeam(env.DB, "tech", { name: "Chapters", description: "" })).rejects.toThrow(Refusal);
    expect((await listTeams(env.DB)).find((team) => team.id === "tech")?.description).toBe(
      "Builds the sites.",
    );
  });

  it("are made with room for two leads, by an id from their name, and never twice", async () => {
    expect(await createTeam(env.DB, { name: "Grant Writing!", description: "" })).toBe("grant-writing");
    await expect(createTeam(env.DB, { name: "grant writing", description: "" })).rejects.toThrow(Refusal);
    const roles = (await listTeamRoles(env.DB)).filter((role) => role.team_id === "grant-writing");
    expect(roles).toMatchObject([{ name: "Lead", is_lead: 1, max_holders: 2 }]);
  });
});

describe("team roles", () => {
  async function member(email: string) {
    const user = await seedUser(env.DB, email);
    await seedRole(env.DB, user.id, null, "member");
    return user;
  }
  async function roleNamed(teamId: string, name: string) {
    return (await listTeamRoles(env.DB)).find((role) => role.team_id === teamId && role.name === name)!;
  }

  it("hold to their limit, counting only those assigned", async () => {
    const ann = await member("ann-roles@example.com");
    const ben = await member("ben-roles@example.com");
    const cat = await member("cat-roles@example.com");
    await addTeamRole(env.DB, "fundraising", { name: "Grant Writer", maxHolders: 1 });
    const writer = await roleNamed("fundraising", "Grant Writer");
    await setVolunteering(env.DB, ann.id, "fundraising", true);
    await setVolunteering(env.DB, ben.id, "fundraising", true);
    expect(await offerTeamRole(env.DB, ann.id, writer.id)).toBe(true);
    expect(await offerTeamRole(env.DB, ben.id, writer.id)).toBe(true);
    expect(await assignTeamRole(env.DB, { userId: ann.id, roleId: writer.id, assignedBy: cat.id })).toBe(
      true,
    );
    expect(await assignTeamRole(env.DB, { userId: ben.id, roleId: writer.id, assignedBy: cat.id })).toBe(
      false,
    );
    // Ann holding it already is no refusal.
    expect(await assignTeamRole(env.DB, { userId: ann.id, roleId: writer.id, assignedBy: cat.id })).toBe(
      true,
    );

    const { holdings } = await listTeamPeople(env.DB, { viewer: "admin", userIds: [ann.id, ben.id] });
    expect(holdings.map((h) => [h.user_id, Boolean(h.assigned_at)])).toEqual([
      [ann.id, true],
      [ben.id, false],
    ]);

    // Raised, the offer fits; lowered below who holds it, refused.
    await updateTeamRole(env.DB, writer.id, { name: "Grant Writer", maxHolders: 2 });
    expect(await assignTeamRole(env.DB, { userId: ben.id, roleId: writer.id, assignedBy: cat.id })).toBe(
      true,
    );
    await expect(updateTeamRole(env.DB, writer.id, { name: "Grant Writer", maxHolders: 1 })).rejects.toThrow(
      Refusal,
    );
  });

  it("can't be called what every team has, and a lead keeps its name", async () => {
    await expect(addTeamRole(env.DB, "tech", { name: "volunteer", maxHolders: null })).rejects.toThrow(
      Refusal,
    );
    const lead = await roleNamed("tech", "Lead");
    await updateTeamRole(env.DB, lead.id, { name: "Boss", maxHolders: 3 });
    expect(await roleNamed("tech", "Lead")).toMatchObject({ max_holders: 3 });
  });

  it("list, and go to, only national members", async () => {
    const outsider = await seedUser(env.DB, "outsider-roles@example.com");
    const lead = await roleNamed("chapters", "Lead");
    await setVolunteering(env.DB, outsider.id, "chapters", true);
    await offerTeamRole(env.DB, outsider.id, lead.id);
    expect((await listTeamPeople(env.DB, { viewer: "admin", userIds: [outsider.id] })).holdings).toEqual([]);
    expect(
      await assignTeamRole(env.DB, { userId: outsider.id, roleId: lead.id, assignedBy: outsider.id }),
    ).toBe(false);
  });

  it("are offered by a team's volunteers, one role per team, and given up with the team", async () => {
    const dee = await member("dee-roles@example.com");
    const lead = await roleNamed("event-planning", "Lead");
    await addTeamRole(env.DB, "event-planning", { name: "Venue Scout", maxHolders: null });
    const scout = await roleNamed("event-planning", "Venue Scout");
    expect(await offerTeamRole(env.DB, dee.id, lead.id)).toBe(false);
    await setVolunteering(env.DB, dee.id, "event-planning", true);
    expect(await offerTeamRole(env.DB, dee.id, lead.id)).toBe(true);
    expect(await offerTeamRole(env.DB, dee.id, scout.id)).toBe(false);
    await setVolunteering(env.DB, dee.id, "event-planning", false);
    const { holdings, volunteers } = await listTeamPeople(env.DB, { viewer: "admin", userIds: [dee.id] });
    expect([holdings, volunteers]).toEqual([[], []]);
  });

  it("are tagged by team and role", () => {
    expect(teamRoleTag("fundraising", "Grant Writer")).toBe("fundraising:grant-writer");
  });
});

describe("an offer to take a team role", () => {
  it("is emailed to each global admin who takes notices, but not the one offering, until it's decided", async () => {
    const [told, quiet, offering] = await Promise.all(
      ["offer-told", "offer-quiet", "offer-self"].map(async (name) => {
        const user = await seedUser(env.DB, `${name}@example.com`);
        await seedRole(env.DB, user.id, null, "admin");
        return user;
      }),
    );
    await setUserNotifications(env.DB, quiet!.id, { joined: true, givenRole: true, teamOffers: false });
    await setUserDisplayName(env.DB, offering!.id, "Offa Self");
    const lead = (await listTeamRoles(env.DB)).find(
      (role) => role.team_id === "outreach-and-education" && role.is_lead,
    )!;
    await setVolunteering(env.DB, offering!.id, "outreach-and-education", true);
    await offerTeamRole(env.DB, offering!.id, lead.id);

    // Other tests' global admins hear of it too.
    const ours = [told!.email, quiet!.email, offering!.email];
    const notices = async () =>
      (
        await teamOfferNotices(
          env.DB,
          { userId: offering!.id, roleId: lead.id },
          { teamsUrl: "https://example.org/admin/teams", accountUrl: "https://example.org/account" },
        )
      ).filter(({ to }) => ours.includes(to));
    const sent = await notices();
    expect(sent.map(({ to }) => to)).toEqual([told!.email]);
    expect(sent[0]!.subject).toBe("Offer to be Outreach and Education Team Lead");
    expect(sent[0]!.text).toContain("Offa Self (offer-self@example.com) offered to be");
    expect(sent[0]!.text).toContain(
      "https://example.org/admin/teams?open=outreach-and-education#team-outreach-and-education",
    );

    await assignTeamRole(env.DB, { userId: offering!.id, roleId: lead.id, assignedBy: told!.id });
    expect(await notices()).toEqual([]);
  });
});

describe("a chapter's chairs", () => {
  const onChapters = async (userId: string) =>
    (await listTeamPeople(env.DB, { viewer: "admin", userIds: [userId] })).volunteers
      .filter((v) => v.team_id === "chapters")
      .map((v) => v.volunteered);
  const chaptersLead = async () =>
    (await listTeamRoles(env.DB)).find((role) => role.team_id === "chapters" && role.is_lead)!;

  it("are on the Chapters team while they chair one, and may lead it", async () => {
    const chapter = await seedChapter(env.DB, { slug: "team-chair", displayName: "Team Chair" });
    const chair = await seedUser(env.DB, "team-chair@example.com");
    expect(await onChapters(chair.id)).toEqual([]);

    await seedChairs(env.DB, chapter.id, [chair.id]);
    expect(await onChapters(chair.id)).toEqual([0]);
    expect(await listUserTeamIds(env.DB, chair.id)).toEqual([]);
    expect(await offerTeamRole(env.DB, chair.id, (await chaptersLead()).id)).toBe(true);

    await revokeRole(env.DB, chair.id, chapter.id, "chair");
    const { holdings, volunteers } = await listTeamPeople(env.DB, { viewer: "admin", userIds: [chair.id] });
    expect([holdings, volunteers]).toEqual([[], []]);
  });

  it("stay on it after the chair if they volunteered too, and after volunteering while chair", async () => {
    const chapter = await seedChapter(env.DB, { slug: "team-both", displayName: "Team Both" });
    const both = await seedUser(env.DB, "team-both@example.com");
    await seedChairs(env.DB, chapter.id, [both.id]);
    await setVolunteering(env.DB, both.id, "chapters", true);
    await offerTeamRole(env.DB, both.id, (await chaptersLead()).id);
    expect(await onChapters(both.id)).toEqual([1]);

    const held = async () =>
      (await listTeamPeople(env.DB, { viewer: "admin", userIds: [both.id] })).holdings.length;
    await setVolunteering(env.DB, both.id, "chapters", false);
    expect([await onChapters(both.id), await held()]).toEqual([[0], 1]);

    await setVolunteering(env.DB, both.id, "chapters", true);
    await revokeRole(env.DB, both.id, chapter.id, "chair");
    expect([await onChapters(both.id), await held()]).toEqual([[1], 1]);
  });
});

describe("joining signed out", () => {
  it("makes an account only for an address nobody has", async () => {
    const existing = await seedUser(env.DB, "taken@example.com");
    expect(await createUserIfNew(env.DB, "TAKEN@example.com")).toBeNull();
    const made = await createUserIfNew(env.DB, "fresh@example.com");
    expect(made?.email).toBe("fresh@example.com");
    expect(made?.id).not.toBe(existing.id);
  });
});

describe("a signed-in member's answers", () => {
  it("replace any before", async () => {
    const user = await seedUser(env.DB, "signed-in-survey@example.com");
    await saveMemberSurvey(env.DB, user.id, { ...blank, phone: "555", location: "Tucson" });
    await saveMemberSurvey(env.DB, user.id, { ...blank, phone: "556" });
    const row = await survey(user.id);
    expect(row?.phone).toBe("556");
    expect(row?.location).toBeNull();
    expect(row?.submitted_at).not.toBeNull();
  });

  const form = (fields: [string, string][]) => {
    const data = new FormData();
    for (const [name, value] of fields) data.append(name, value);
    return data;
  };

  it("keeps words of their own only beside a choice of other", () => {
    expect(
      readAbout(
        form([
          ["gender_choice", "man"],
          ["gender", "left over"],
          ["races", "white"],
          ["races", "black"],
          ["races", "made up"],
          ["political_choice", "other"],
          ["political_orientation", " Georgist "],
          ["state_code", "ZZ"],
          ["birth_year", "1890"],
        ]),
      ),
    ).toMatchObject({
      gender_choice: "man",
      gender: null,
      races: '["black","white"]',
      race_ethnicity: null,
      political_choice: "other",
      political_orientation: "Georgist",
      state_code: null,
      birth_year: null,
    });
  });

  it("takes a state, a territory or outside the US as where they live", () => {
    for (const place of ["CA", "PR", "outside_us"]) {
      expect(readAbout(form([["state_code", place]]))).toMatchObject({ state_code: place });
    }
  });

  it("takes words without a choice as other, and preferring not to say over anything else", () => {
    expect(
      readAbout(
        form([
          ["gender", "agender"],
          ["races", "asian"],
          ["races", "prefer_not"],
        ]),
      ),
    ).toMatchObject({ gender_choice: "other", gender: "agender", races: '["prefer_not"]' });
  });

  it("changed on /account, leave what only joining asked, and are confirmed", async () => {
    const user = await seedUser(env.DB, "about-survey@example.com");
    await saveMemberSurvey(env.DB, user.id, { ...blank, heard_from: "TikTok", phone: "555" });
    await env.DB.prepare("UPDATE member_surveys SET confirmed_at = NULL WHERE user_id = ?")
      .bind(user.id)
      .run();
    await saveMemberSurvey(env.DB, user.id, readAbout(form([["birth_year", "1980"]])));
    expect(await survey(user.id)).toMatchObject({ heard_from: "TikTok", phone: null });
    expect(await getAboutAnswers(env.DB, user.id)).toMatchObject({
      birth_year: 1980,
      confirmed_at: expect.any(String),
    });
  });
});
