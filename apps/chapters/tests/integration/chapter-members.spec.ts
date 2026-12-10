import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { getUserRoles, grantRole, listChapterMemberPage } from "@sortitionusa/accounts/db/roles";
import { setUserDisplayName, setUserNotifyChapterChanges } from "@sortitionusa/accounts/db/users";
import { getChapterById, updateChapterDesign } from "@sortitionusa/accounts/db/chapters";
import { chapterNotices, grantNews } from "@sortitionusa/accounts/accounts/chapterNotice";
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

describe("what a chapter grant did", () => {
  it("tells a new member from another role, and from nothing written", async () => {
    const chapter = await seedChapter(env.DB, { slug: "grant-kind", displayName: "Grant kind" });
    const user = await seedUser(env.DB, "grant-kind@example.com");
    const grant = (role: "member" | "editor", chapterId: string | null = chapter.id) =>
      grantRole(env.DB, user.id, chapterId, role, null).then((r) => r.chapterGrant);

    expect(await grant("member")).toBe("new-member");
    expect(await grant("member")).toBeNull();
    expect(await grant("editor")).toBe("new-role");
    expect(await grant("editor", null)).toBeNull();
  });

  it("is news of an admin's grant only when it adds someone or a role beyond membership", () => {
    const by = { id: "actor", display_name: "Actor", person_name: null };
    expect(grantNews("new-member", by, "member")).toEqual({ kind: "added", by, role: "member" });
    expect(grantNews("new-role", by, "editor")).toEqual({ kind: "promoted", by, role: "editor" });
    expect(grantNews("new-role", by, "member")).toBeNull();
    expect(grantNews(null, by, "admin")).toBeNull();
  });
});

describe("telling a chapter's admins of a change to its people", () => {
  const chapterOrigin = (slug: string) => `https://${slug}.example`;

  /** A chapter with two admins and an editor, a global admin, and someone new; only their addresses carry `slug`. */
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
    const global = await seedUser(env.DB, `${slug}-global@example.com`);
    await seedRole(env.DB, global.id, null, "admin");
    const member = await seedUser(env.DB, `${slug}-new@example.com`);
    await setUserDisplayName(env.DB, member.id, "New Person");
    return { chapter, admins, global, member };
  }

  /** The notices sent to this test's people: other tests' global admins hear of every chapter too. */
  async function notices(slug: string, news: Parameters<typeof chapterNotices>[1]) {
    return (await chapterNotices(env.DB, news, chapterOrigin)).filter((n) => n.to.startsWith(`${slug}-`));
  }
  const to = (sent: { to: string }[]) => sent.map((n) => n.to).sort();

  it("writes to the chapter's admins and every global admin, saying which they are", async () => {
    const { chapter, admins, global, member } = await chapterWithAdmins("notice-all");

    const sent = await notices("notice-all", {
      chapterId: chapter.id,
      memberId: member.id,
      change: { kind: "signed-up" },
    });

    expect(to(sent)).toEqual([...admins.map((a) => a.email), global.email].sort());
    const toAdmin = sent.find((n) => n.to === admins[0]!.email)!;
    expect(toAdmin.subject).toBe("New member of notice-all <Chapter>");
    expect(toAdmin.text).toContain(
      "New Person (notice-all-new@example.com) joined notice-all <Chapter> by signing up on the Sortition USA website.",
    );
    expect(toAdmin.text).toContain("https://notice-all.example/admin/members");
    expect(toAdmin.text).toContain("because you're an admin of notice-all <Chapter>");
    expect(sent.find((n) => n.to === global.email)!.text).toContain("because you're a global admin");
    // The chapter's name is operator input, and escaped in the HTML.
    expect(toAdmin.html).toContain("notice-all &lt;Chapter&gt;");
    expect(toAdmin.html).not.toContain("<Chapter>");
  });

  it("points a request at the Roles page, where it is decided", async () => {
    const { chapter, member } = await chapterWithAdmins("notice-request");

    const [sent] = await notices("notice-request", {
      chapterId: chapter.id,
      memberId: member.id,
      change: { kind: "requested" },
    });

    expect(sent!.subject).toBe("Request to join notice-request <Chapter>");
    expect(sent!.text).toContain("asked to join notice-request <Chapter>");
    expect(sent!.text).toContain("https://notice-request.example/admin/roles");
  });

  it("leaves out the admin who made the change, and names them to the rest", async () => {
    const { chapter, admins, global, member } = await chapterWithAdmins("notice-actor");

    const sent = await notices("notice-actor", {
      chapterId: chapter.id,
      memberId: member.id,
      change: { kind: "added", by: { ...admins[0]!, display_name: "Acting Admin" }, role: "member" },
    });

    expect(to(sent)).toEqual([admins[1]!.email, global.email].sort());
    expect(sent[0]!.text).toContain(
      "Acting Admin added New Person (notice-actor-new@example.com) to notice-actor <Chapter>.",
    );
  });

  it("leaves out the global admin who made the change", async () => {
    const { chapter, admins, global, member } = await chapterWithAdmins("notice-global");

    const sent = await notices("notice-global", {
      chapterId: chapter.id,
      memberId: member.id,
      change: { kind: "added", by: { ...global, display_name: "Global Gale" }, role: "editor" },
    });

    expect(to(sent)).toEqual(admins.map((a) => a.email).sort());
    expect(sent[0]!.subject).toBe("New editor of notice-global <Chapter>");
    expect(sent[0]!.text).toContain("Global Gale added New Person");
    expect(sent[0]!.text).toContain("to notice-global <Chapter> as an editor.");
  });

  it("tells of a promotion", async () => {
    const { chapter, admins, member } = await chapterWithAdmins("notice-promote");

    const [sent] = await notices("notice-promote", {
      chapterId: chapter.id,
      memberId: member.id,
      change: { kind: "promoted", by: { ...admins[0]!, display_name: "Acting Admin" }, role: "admin" },
    });

    expect(sent!.subject).toBe("New admin of notice-promote <Chapter>");
    expect(sent!.text).toContain("Acting Admin made New Person (notice-promote-new@example.com) an admin");
  });

  it("leaves out the admin who approved the request", async () => {
    const { chapter, admins, global, member } = await chapterWithAdmins("notice-approver");

    const sent = await notices("notice-approver", {
      chapterId: chapter.id,
      memberId: member.id,
      change: { kind: "approved", by: admins[1]! },
    });

    expect(to(sent)).toEqual([admins[0]!.email, global.email].sort());
    expect(sent[0]!.text).toContain("request to join notice-approver <Chapter>.");
  });

  it("doesn't tell someone about themselves", async () => {
    const { chapter, admins, global } = await chapterWithAdmins("notice-self");

    const sent = await notices("notice-self", {
      chapterId: chapter.id,
      memberId: admins[0]!.id,
      change: { kind: "signed-up" },
    });

    expect(to(sent)).toEqual([admins[1]!.email, global.email].sort());
  });

  it("doesn't write to an admin who turned these off", async () => {
    const { chapter, admins, global, member } = await chapterWithAdmins("notice-off");
    await setUserNotifyChapterChanges(env.DB, admins[0]!.id, false);
    await setUserNotifyChapterChanges(env.DB, global.id, false);

    const sent = await notices("notice-off", {
      chapterId: chapter.id,
      memberId: member.id,
      change: { kind: "signed-up" },
    });

    expect(to(sent)).toEqual([admins[1]!.email]);
  });
});
