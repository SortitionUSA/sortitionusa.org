import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedUser } from "../helpers/seed";
import { createUserIfNew, getUserById, setUserProfile } from "@sortitionusa/accounts/db/users";
import {
  listTeams,
  listUserTeamIds,
  setTeamDescription,
  setUserTeams,
} from "@sortitionusa/accounts/db/teams";
import { SURVEY_FIELDS, saveMemberSurvey, type SurveyAnswers } from "@sortitionusa/accounts/db/memberSurveys";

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
  it("are listed by name", async () => {
    expect((await listTeams(env.DB)).map((team) => team.name)).toEqual([
      "Chapters",
      "Community Development",
      "Event Planning",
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

  it("have descriptions only an existing team takes", async () => {
    expect(await setTeamDescription(env.DB, "tech", "Builds the sites.")).toBe(true);
    expect(await setTeamDescription(env.DB, "no-such-team", "x")).toBe(false);
    expect((await listTeams(env.DB)).find((team) => team.id === "tech")?.description).toBe(
      "Builds the sites.",
    );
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
});
