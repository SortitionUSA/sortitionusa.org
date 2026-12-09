import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { getUserRoles, grantRole, listChapterMemberPage } from "@sortitionusa/accounts/db/roles";
import { setUserDisplayName } from "@sortitionusa/accounts/db/users";
import { getChapterById, updateChapterDesign } from "@sortitionusa/accounts/db/chapters";
import { newMemberNotices } from "@sortitionusa/accounts/accounts/newMemberNotice";
import { removeFromChapterEndingSessions } from "@sortitionusa/accounts/oidc/backchannelLogout";

describe("a chapter's member list", () => {
  it("lists each of the chapter's people once, with their roles, and no one else's", async () => {
    const chapter = await seedChapter(env.DB, { slug: "roster-list", displayName: "Roster" });
    const other = await seedChapter(env.DB, { slug: "roster-other", displayName: "Other" });
    const both = await seedUser(env.DB, "roster-both@example.com");
    await setUserDisplayName(env.DB, both.id, "Roster Both");
    await seedRole(env.DB, both.id, chapter.id, "member");
    await seedRole(env.DB, both.id, chapter.id, "admin");
    const elsewhere = await seedUser(env.DB, "roster-elsewhere@example.com");
    await seedRole(env.DB, elsewhere.id, other.id, "member");

    const { members, more } = await listChapterMemberPage(env.DB, chapter.id, {
      search: "",
      withEmails: true,
    });

    expect(more).toBe(false);
    expect(members).toHaveLength(1);
    expect(members[0]).toMatchObject({
      user_id: both.id,
      display_name: "Roster Both",
      email: "roster-both@example.com",
      roles: "admin, member",
    });
  });

  it("neither returns nor searches addresses for a reader who may not see them", async () => {
    const chapter = await seedChapter(env.DB, { slug: "roster-quiet", displayName: "Quiet" });
    const user = await seedUser(env.DB, "roster-hidden@example.com");
    await setUserDisplayName(env.DB, user.id, "Quiet Person");
    await seedRole(env.DB, user.id, chapter.id, "member");

    const search = (q: string, withEmails: boolean) =>
      listChapterMemberPage(env.DB, chapter.id, { search: q, withEmails }).then((r) => r.members);
    expect(await search("roster-hidden", false)).toEqual([]);
    expect(await search("roster-hidden", true)).toHaveLength(1);
    const [byName] = await search("Quiet", false);
    expect(byName?.email).toBeNull();
  });

  it("removes every role in the chapter and keeps the national membership", async () => {
    const chapter = await seedChapter(env.DB, { slug: "roster-remove", displayName: "Remove" });
    const user = await seedUser(env.DB, "roster-removed@example.com");
    await grantRole(env.DB, user.id, chapter.id, "member", null);
    await grantRole(env.DB, user.id, chapter.id, "editor", null);

    await removeFromChapterEndingSessions(
      { env: env as never, issuer: "https://accounts.example", waitUntil: () => {} },
      user.id,
      chapter.id,
    );

    expect((await getUserRoles(env.DB, user.id)).map((r) => [r.chapter_id, r.role])).toEqual([
      [null, "member"],
    ]);
  });
});

describe("removing someone from a chapter", () => {
  it("unlinks them as its co-chair, and no one else", async () => {
    const chapter = await seedChapter(env.DB, { slug: "roster-cochair", displayName: "Cochair" });
    const removed = await seedUser(env.DB, "roster-cochair-removed@example.com");
    const kept = await seedUser(env.DB, "roster-cochair-kept@example.com");
    for (const user of [removed, kept]) await grantRole(env.DB, user.id, chapter.id, "member", null);
    await updateChapterDesign(env.DB, chapter.id, {
      cochairs: { 1: { kind: "member", userId: kept.id }, 2: { kind: "member", userId: removed.id } },
    });

    await removeFromChapterEndingSessions(
      { env: env as never, issuer: "https://accounts.example", waitUntil: () => {} },
      removed.id,
      chapter.id,
    );

    const row = await getChapterById(env.DB, chapter.id);
    expect(row?.cochair_1_user_id).toBe(kept.id);
    expect(row?.cochair_2_user_id).toBeNull();
  });
});

describe("a grant joining someone to a chapter", () => {
  it("says so only for someone who held no role there", async () => {
    const chapter = await seedChapter(env.DB, { slug: "joined-flag", displayName: "Joined" });
    const user = await seedUser(env.DB, "joined-flag@example.com");

    expect(await grantRole(env.DB, user.id, chapter.id, "member", null)).toEqual({ joinedChapter: true });
    expect(await grantRole(env.DB, user.id, chapter.id, "member", null)).toEqual({ joinedChapter: false });
    expect(await grantRole(env.DB, user.id, chapter.id, "editor", null)).toEqual({ joinedChapter: false });
    expect(await grantRole(env.DB, user.id, null, "admin", null)).toEqual({ joinedChapter: false });
  });
});

describe("telling a chapter's admins of a new member", () => {
  const membersUrl = (slug: string) => `https://${slug}.example/admin/members`;
  async function chapterWithAdmins(slug: string) {
    const chapter = await seedChapter(env.DB, { slug, displayName: `${slug} <Chapter>` });
    const admins = await Promise.all(
      ["one", "two"].map(async (name) => {
        const admin = await seedUser(env.DB, `${slug}-admin-${name}@example.com`);
        await seedRole(env.DB, admin.id, chapter.id, "admin");
        return admin;
      }),
    );
    const editor = await seedUser(env.DB, `${slug}-editor@example.com`);
    await seedRole(env.DB, editor.id, chapter.id, "editor");
    const member = await seedUser(env.DB, `${slug}-new@example.com`);
    await setUserDisplayName(env.DB, member.id, "New Person");
    return { chapter, admins, member };
  }

  it("writes to each of its admins, and only them", async () => {
    const { chapter, admins, member } = await chapterWithAdmins("notice-all");

    const notices = await newMemberNotices(
      env.DB,
      {
        chapterId: chapter.id,
        memberId: member.id,
        how: { kind: "joined" },
      },
      membersUrl,
    );

    expect(notices.map((n) => n.to).sort()).toEqual(admins.map((a) => a.email).sort());
    expect(notices[0]!.subject).toBe("New member of notice-all <Chapter>");
    expect(notices[0]!.text).toContain(
      "New Person (notice-all-new@example.com) joined notice-all <Chapter> by signing up on the Sortition USA website.",
    );
    expect(notices[0]!.text).toContain("https://notice-all.example/admin/members");
    // The chapter's name is operator input, and escaped in the HTML.
    expect(notices[0]!.html).toContain("notice-all &lt;Chapter&gt;");
    expect(notices[0]!.html).not.toContain("<Chapter>");
  });

  it("leaves out the admin who made the change", async () => {
    const { chapter, admins, member } = await chapterWithAdmins("notice-actor");

    const notices = await newMemberNotices(
      env.DB,
      {
        chapterId: chapter.id,
        memberId: member.id,
        how: {
          kind: "added",
          by: { ...admins[0]!, display_name: "Acting Admin" },
          role: "member",
          from: "chapter",
        },
      },
      membersUrl,
    );

    expect(notices.map((n) => n.to)).toEqual([admins[1]!.email]);
    expect(notices[0]!.subject).toBe("New member of notice-actor <Chapter>");
    expect(notices[0]!.text).toContain(
      "Acting Admin added New Person (notice-actor-new@example.com) to notice-actor <Chapter>, from the chapter's Roles page.",
    );
  });

  it("names a role that is more than membership, and a global admin's grant as theirs", async () => {
    const { chapter, admins, member } = await chapterWithAdmins("notice-role");
    const global = await seedUser(env.DB, "notice-role-global@example.com");

    const notices = await newMemberNotices(
      env.DB,
      {
        chapterId: chapter.id,
        memberId: member.id,
        how: {
          kind: "added",
          by: { ...global, display_name: "Global Gale" },
          role: "editor",
          from: "global",
        },
      },
      membersUrl,
    );

    expect(notices.map((n) => n.to).sort()).toEqual(admins.map((a) => a.email).sort());
    expect(notices[0]!.subject).toBe("New editor of notice-role <Chapter>");
    expect(notices[0]!.text).toContain("to notice-role <Chapter> as an editor, from the global admin.");
  });

  it("leaves out the admin who approved the request", async () => {
    const { chapter, admins, member } = await chapterWithAdmins("notice-approver");

    const notices = await newMemberNotices(
      env.DB,
      { chapterId: chapter.id, memberId: member.id, how: { kind: "approved", by: admins[1]! } },
      membersUrl,
    );

    expect(notices.map((n) => n.to)).toEqual([admins[0]!.email]);
    expect(notices[0]!.text).toContain("request to join notice-approver <Chapter>.");
  });

  it("doesn't tell a new admin about themselves", async () => {
    const { chapter, admins } = await chapterWithAdmins("notice-self");

    const notices = await newMemberNotices(
      env.DB,
      {
        chapterId: chapter.id,
        memberId: admins[0]!.id,
        how: { kind: "joined" },
      },
      membersUrl,
    );

    expect(notices.map((n) => n.to)).toEqual([admins[1]!.email]);
  });
});
