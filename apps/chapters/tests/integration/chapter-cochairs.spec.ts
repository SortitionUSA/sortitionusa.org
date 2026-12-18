import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { chairIdsOf, seedChairs, seedChapter, seedRole, seedUser } from "../helpers/seed";
import {
  getUserRoles,
  isChapterMember,
  listChapterChairs,
  listChapterMemberPage,
  listChapterMembers,
} from "@sortitionusa/accounts/db/roles";
import { can } from "@sortitionusa/accounts/rbac/authorize";
import {
  getUsersByIds,
  setUserDisplayName,
  setUserPhotoKey,
  setUserPrivacy,
  setUserProfile,
} from "@sortitionusa/accounts/db/users";
import { listTeamPeople, setVolunteering } from "@sortitionusa/accounts/db/teams";
import { VISIBILITIES, type Viewer } from "@sortitionusa/accounts/accounts/visibility";
import { readRoster } from "../../src/lib/chapters/roster";

/** The chapter's chairs' names, as `viewer` is shown them. */
const chairNames = async (chapterId: string, viewer: Viewer = "member") =>
  (await readRoster(env.DB, chapterId, viewer)).chairs.map(({ name }) => name);

describe("a chapter's chairs", () => {
  it("go with their accounts", async () => {
    // A role, not a copied name: an account that is gone must stop being
    // published, not linger as text nobody can now edit away from the person.
    const chapter = await seedChapter(env.DB, { slug: "cc-deleted", displayName: "Deleted" });
    const dana = await seedUser(env.DB, "deleted-dana@example.com");
    await seedRole(env.DB, dana.id, chapter.id, "member");
    await seedChairs(env.DB, chapter.id, [dana.id]);

    await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(dana.id).run();

    expect(await chairIdsOf(env.DB, chapter.id)).toEqual([]);
  });

  it("are recorded only as roles", async () => {
    // A chair is a role in user_roles; migration 0041 took away the slots on
    // the chapter that once named them as well.
    const { results } = await env.DB.prepare("SELECT name FROM pragma_table_info('chapters')").all<{
      name: string;
    }>();
    expect(results.map((column) => column.name).filter((name) => name.startsWith("cochair_"))).toEqual([]);
  });
});

describe("an account with no public name, linked to a person", () => {
  it("is named by that person's name, and sorted with the named", async () => {
    const chapter = await seedChapter(env.DB, { slug: "cc-leader", displayName: "Leader" });
    const ethan = await seedUser(env.DB, "leader-ethan@example.com");
    const nameless = await seedUser(env.DB, "leader-nameless@example.com");
    await seedRole(env.DB, nameless.id, chapter.id, "member");
    await seedRole(env.DB, ethan.id, chapter.id, "member");
    await env.DB.prepare(
      "INSERT INTO people (id, name, section, position, user_id) VALUES ('cc-ethan', 'Ethan Example', 'staff', 9001, ?)",
    )
      .bind(ethan.id)
      .run();
    await seedChairs(env.DB, chapter.id, [ethan.id, nameless.id]);

    expect(await chairNames(chapter.id)).toEqual(["Ethan Example", null]);

    // Their own public name, once they set one, wins.
    await setUserDisplayName(env.DB, ethan.id, "Ethan E");
    expect((await chairNames(chapter.id))[0]).toBe("Ethan E");
  });
});

describe("who is one of a chapter's people", () => {
  it("is anyone holding a role in it, and no one else", async () => {
    const chapter = await seedChapter(env.DB, { slug: "cc-member", displayName: "Member" });
    const other = await seedChapter(env.DB, { slug: "cc-other", displayName: "Other" });
    const editor = await seedUser(env.DB, "editor@example.com");
    const stranger = await seedUser(env.DB, "stranger@example.com");
    const nobody = await seedUser(env.DB, "nobody@example.com");
    const globalAdmin = await seedUser(env.DB, "global@example.com");
    await seedRole(env.DB, editor.id, chapter.id, "editor");
    await seedRole(env.DB, stranger.id, other.id, "admin");
    await seedRole(env.DB, globalAdmin.id, null, "admin");

    expect(await isChapterMember(env.DB, chapter.id, editor.id)).toBe(true);
    for (const user of [stranger, nobody, globalAdmin]) {
      expect(await isChapterMember(env.DB, chapter.id, user.id), user.email).toBe(false);
    }
  });
});

describe("what the home page renders", () => {
  it("never holds a member's email, whatever their name is set to", async () => {
    const chapter = await seedChapter(env.DB, { slug: "cc-no-email", displayName: "No email" });
    const dana = await seedUser(env.DB, "secret@example.com");
    await seedChairs(env.DB, chapter.id, [dana.id]);
    expect(await chairNames(chapter.id, "admin")).toEqual([null]);

    await setUserDisplayName(env.DB, dana.id, "Dana Ruiz");
    const roster = await readRoster(env.DB, chapter.id, "admin");
    expect(roster.chairs.map(({ name }) => name)).toEqual(["Dana Ruiz"]);
    expect(JSON.stringify(roster)).not.toContain("secret@example.com");
  });
});

describe("a user's display name", () => {
  it("starts empty and is set by the user themselves", async () => {
    const dana = await seedUser(env.DB, "profile-dana@example.com");
    expect(dana.display_name).toBe("");

    await setUserDisplayName(env.DB, dana.id, "Dana Ruiz");

    const row = await env.DB.prepare("SELECT display_name FROM users WHERE id = ?")
      .bind(dana.id)
      .first<{ display_name: string }>();
    expect(row!.display_name).toBe("Dana Ruiz");
  });

  it("can be cleared again", async () => {
    const dana = await seedUser(env.DB, "clear-dana@example.com");
    await setUserDisplayName(env.DB, dana.id, "Dana Ruiz");

    await setUserDisplayName(env.DB, dana.id, "");

    const users = await getUsersByIds(env.DB, [dana.id]);
    expect(users.get(dana.id)!.display_name).toBe("");
  });

  it("touches only the named account", async () => {
    const dana = await seedUser(env.DB, "only-dana@example.com");
    const sam = await seedUser(env.DB, "only-sam@example.com");

    await setUserDisplayName(env.DB, dana.id, "Dana Ruiz");

    const users = await getUsersByIds(env.DB, [dana.id, sam.id]);
    expect(users.get(sam.id)!.display_name).toBe("");
  });
});

describe("who a chapter's list of members shows an email address to", () => {
  it("is an admin, and not an editor", async () => {
    const chapter = await seedChapter(env.DB, { slug: "cc-cap", displayName: "Cap" });
    for (const role of ["editor", "admin"] as const) {
      const user = await seedUser(env.DB, `cc-cap-${role}@example.com`);
      await seedRole(env.DB, user.id, chapter.id, role);
      const roles = await getUserRoles(env.DB, user.id);
      expect(can(roles, "chapter.emails.view", { chapterId: chapter.id }), role).toBe(role === "admin");
    }
  });
});

describe("what someone lets others see of them", () => {
  const VIEWERS = ["visitor", "member", "admin"] as const;
  const names = { firstName: "", lastName: "", displayName: "Hana Hidden" };

  it("starts with their photo public and their handle and bio for members", async () => {
    const user = await seedUser(env.DB, "starts@example.com");
    expect(user).toMatchObject({
      photo_visibility: "public",
      handle_visibility: "members",
      bio_visibility: "members",
      show_on_leadership: 0,
    });
  });

  it("is all that a query gives a page to show: each choice reaches its readers and nobody before them", async () => {
    const chapter = await seedChapter(env.DB, { slug: "visible", displayName: "Visible" });
    const hana = await seedUser(env.DB, "hana@example.com");
    await seedChairs(env.DB, chapter.id, [hana.id]);
    // On two teams: Tech, and Chapters as a chair.
    await setVolunteering(env.DB, hana.id, "tech", true);
    await setUserProfile(env.DB, hana.id, names);
    await setUserPhotoKey(env.DB, hana.id, "users/hana.png");

    for (const [least, visibility] of VISIBILITIES.entries()) {
      await setUserPrivacy(env.DB, hana.id, {
        photo: visibility,
        handle: visibility,
        bio: visibility,
        showOnLeadership: false,
      });
      for (const [rank, viewer] of VIEWERS.entries()) {
        const list = (search = "") =>
          listChapterMemberPage(env.DB, chapter.id, {
            search,
            withEmails: false,
            withNames: false,
            viewer,
            page: 1,
          });
        const seen = rank >= least;
        const rows = [
          ...(await listChapterChairs(env.DB, chapter.id, viewer)),
          ...(await listChapterMembers(env.DB, chapter.id, viewer)),
          ...(await list()).members,
          ...(await listTeamPeople(env.DB, { viewer, userIds: [hana.id] })).volunteers,
        ];
        expect(rows).toHaveLength(5);
        for (const row of rows) {
          expect(row, `${visibility} to a ${viewer}`).toMatchObject({
            display_name: seen ? "Hana Hidden" : "",
            photo_key: seen ? "users/hana.png" : null,
            photo_hidden: seen ? 0 : 1,
          });
        }
        // Nor found by a name they may not see, which would confirm the guess.
        expect((await list("Hana")).members).toHaveLength(seen ? 1 : 0);
      }
    }
  });

  it("is kept as it is by a profile save", async () => {
    const user = await seedUser(env.DB, "keeps-choice@example.com");
    await setUserPrivacy(env.DB, user.id, {
      photo: "admins",
      handle: "members",
      bio: "public",
      showOnLeadership: true,
    });
    await setUserProfile(env.DB, user.id, names);
    expect((await getUsersByIds(env.DB, [user.id])).get(user.id)).toMatchObject({
      photo_visibility: "admins",
      handle_visibility: "members",
      bio_visibility: "public",
      show_on_leadership: 1,
    });
  });
});
