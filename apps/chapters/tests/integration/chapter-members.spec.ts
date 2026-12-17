import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { chairIdsOf, seedChairs, seedChapter, seedRole, seedUser } from "../helpers/seed";
import {
  CHAPTER_MEMBER_PAGE_SIZE,
  countChapterMembers,
  getUserRoles,
  grantRole,
  listChapterMemberPage,
  type ChapterPosition,
} from "@sortitionusa/accounts/db/roles";
import {
  getUsersByIds,
  setUserDisplayName,
  setUserNotifications,
  setUserProfile,
} from "@sortitionusa/accounts/db/users";
import { chapterNotices, grantNews } from "@sortitionusa/accounts/accounts/chapterNotice";
import {
  removeFromChapterEndingSessions,
  setPositionEndingSessions,
} from "@sortitionusa/accounts/oidc/backchannelLogout";

/** What ending someone's wiki sessions needs: these have none to end. */
const SCOPE = { env: env as never, issuer: "https://accounts.example", waitUntil: () => {} };

describe("a chapter's member list", () => {
  it("lists each of the chapter's people once, with the role they are shown as, and no one else's", async () => {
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
      withNames: false,
      viewer: "admin",
      page: 1,
    });

    expect(await countChapterMembers(env.DB, chapter.id)).toBe(1);
    expect(more).toBe(false);
    expect(members).toHaveLength(1);
    expect(members[0]).toMatchObject({
      user_id: both.id,
      display_name: "Roster Both",
      email: "roster-both@example.com",
      position: "admin",
    });
  });

  it("neither returns nor searches addresses for a reader who may not see them", async () => {
    const chapter = await seedChapter(env.DB, { slug: "roster-quiet", displayName: "Quiet" });
    const user = await seedUser(env.DB, "roster-hidden@example.com");
    await setUserDisplayName(env.DB, user.id, "Quiet Person");
    await seedRole(env.DB, user.id, chapter.id, "member");

    const search = (q: string, withEmails: boolean) =>
      listChapterMemberPage(env.DB, chapter.id, {
        search: q,
        withEmails,
        withNames: false,
        viewer: "admin",
        page: 1,
      }).then((r) => r.members);
    expect(await search("roster-hidden", false)).toEqual([]);
    expect(await search("roster-hidden", true)).toHaveLength(1);
    const [byName] = await search("Quiet", false);
    expect(byName?.email).toBeNull();
  });

  it("neither returns nor searches first and last names for a reader who may not see them", async () => {
    const chapter = await seedChapter(env.DB, { slug: "roster-given", displayName: "Given" });
    const user = await seedUser(env.DB, "roster-given@example.com");
    await setUserProfile(env.DB, user.id, { firstName: "Jennifer", lastName: "Okafor", displayName: "Jen" });
    await seedRole(env.DB, user.id, chapter.id, "member");

    const search = (q: string, withNames: boolean) =>
      listChapterMemberPage(env.DB, chapter.id, {
        search: q,
        withEmails: false,
        withNames,
        viewer: "admin",
        page: 1,
      }).then((r) => r.members);
    // Across the two names, as an admin would type them.
    expect(await search("Jennifer Okafor", false)).toEqual([]);
    expect(await search("Jennifer Okafor", true)).toHaveLength(1);
    expect(await search("Okafor", true)).toHaveLength(1);
    expect(await search("Okafor Jennifer", true)).toHaveLength(1);
    const [hidden] = await search("Jen", false);
    expect(hidden).toMatchObject({ first_name: null, last_name: null });
    const [shown] = await search("Jen", true);
    expect(shown).toMatchObject({ first_name: "Jennifer", last_name: "Okafor" });
  });

  it("puts the chairs first, then by role, a page at a time", async () => {
    const chapter = await seedChapter(env.DB, { slug: "roster-pages", displayName: "Pages" });
    const chair = await seedUser(env.DB, "roster-pages-chair@example.com");
    await seedRole(env.DB, chair.id, chapter.id, "admin");
    for (let i = 0; i < CHAPTER_MEMBER_PAGE_SIZE; i++) {
      const user = await seedUser(env.DB, `roster-pages-${i}@example.com`);
      await seedRole(env.DB, user.id, chapter.id, i === 0 ? "editor" : "member");
    }
    await seedChairs(env.DB, chapter.id, [chair.id]);

    const list = (page: number) =>
      listChapterMemberPage(env.DB, chapter.id, {
        search: "",
        withEmails: false,
        withNames: false,
        viewer: "admin",
        page,
      });
    const first = await list(1);
    const second = await list(2);

    expect(first.members.slice(0, 3).map((member) => member.position)).toEqual(["chair", "editor", "member"]);
    expect(first.members).toHaveLength(CHAPTER_MEMBER_PAGE_SIZE);
    expect([first.more, second.more]).toEqual([true, false]);
    const everyone = [...first.members, ...second.members].map((member) => member.user_id);
    expect(new Set(everyone).size).toBe(CHAPTER_MEMBER_PAGE_SIZE + 1);
  });

  it("removes every role in the chapter and keeps the national membership", async () => {
    const chapter = await seedChapter(env.DB, { slug: "roster-remove", displayName: "Remove" });
    const user = await seedUser(env.DB, "roster-removed@example.com");
    await grantRole(env.DB, user.id, chapter.id, "member", null);
    await grantRole(env.DB, user.id, chapter.id, "editor", null);

    await removeFromChapterEndingSessions(SCOPE, user.id, chapter.id);

    expect((await getUserRoles(env.DB, user.id)).map((r) => [r.chapter_id, r.role])).toEqual([
      [null, "member"],
    ]);
  });
});

describe("giving one of a chapter's people a role", () => {
  async function chapterWith(slug: string, ...names: string[]) {
    const chapter = await seedChapter(env.DB, { slug, displayName: slug });
    const actor = await seedUser(env.DB, `${slug}-actor@example.com`);
    const users = await Promise.all(names.map((name) => seedUser(env.DB, `${slug}-${name}@example.com`)));
    for (const user of users) await grantRole(env.DB, user.id, chapter.id, "member", null);
    const set = (userId: string, position: ChapterPosition) =>
      setPositionEndingSessions(SCOPE, { userId, chapterId: chapter.id, position, grantedBy: actor.id });
    const rolesOf = async (userId: string) =>
      (await getUserRoles(env.DB, userId)).filter((r) => r.chapter_id === chapter.id).map((r) => r.role);
    const chairs = () => chairIdsOf(env.DB, chapter.id);
    return { chapter, users, set, rolesOf, chairs };
  }

  it("leaves them that role alone, and says whether it raised them", async () => {
    const { chapter, users, set, rolesOf } = await chapterWith("position-one", "ann");
    const ann = users[0]!;
    // Two grants at once, as a grant beside the member one makes.
    await grantRole(env.DB, ann.id, chapter.id, "editor", null);

    expect(await set(ann.id, "admin")).toEqual({ raised: true });
    expect(await rolesOf(ann.id)).toEqual(["admin"]);
    expect(await set(ann.id, "admin")).toEqual({ raised: false });
    expect(await set(ann.id, "member")).toEqual({ raised: false });
    expect(await rolesOf(ann.id)).toEqual(["member"]);
  });

  it("makes a chair by its own role, and any other role in its place stops them being one", async () => {
    const { users, set, rolesOf, chairs } = await chapterWith("position-chair", "ann", "ben");
    const [ann, ben] = [users[0]!, users[1]!];

    expect(await set(ann.id, "chair")).toEqual({ raised: true });
    expect(await set(ben.id, "chair")).toEqual({ raised: true });
    expect(await rolesOf(ann.id)).toEqual(["chair"]);
    expect(await chairs()).toEqual([ann.id, ben.id]);
    // Asked again, nothing changes.
    expect(await set(ann.id, "chair")).toEqual({ raised: false });
    expect(await chairs()).toEqual([ann.id, ben.id]);

    expect(await set(ann.id, "admin")).toEqual({ raised: false });
    expect(await rolesOf(ann.id)).toEqual(["admin"]);
    expect(await chairs()).toEqual([ben.id]);
  });

  it("makes as many chairs as asked, in the order they became chairs", async () => {
    const { users, set, rolesOf, chairs } = await chapterWith("position-many", "ann", "ben", "cy");
    const [ann, ben, cy] = [users[0]!, users[1]!, users[2]!];
    for (const user of [ann, cy, ben]) expect(await set(user.id, "chair")).toEqual({ raised: true });

    expect(await rolesOf(ben.id)).toEqual(["chair"]);
    expect(await chairs()).toEqual([ann.id, cy.id, ben.id]);
  });

  it("names a chair granted directly, as the global admin's people page adds one", async () => {
    const chapter = await seedChapter(env.DB, { slug: "position-grant", displayName: "Grant" });
    const user = await seedUser(env.DB, "position-grant-ann@example.com");
    await setUserProfile(env.DB, user.id, { firstName: "Ann", lastName: "Arbor", displayName: "" });

    const { chapterGrant } = await grantRole(env.DB, user.id, chapter.id, "chair", null);

    expect(chapterGrant).toBe("new-member");
    expect(await chairIdsOf(env.DB, chapter.id)).toEqual([user.id]);
    expect((await getUsersByIds(env.DB, [user.id])).get(user.id)!.display_name).toBe("Ann A.");
  });

  it("gives a new chair with no public name one from their account's names", async () => {
    const { users, set } = await chapterWith("position-name", "ann", "ben", "cy", "dee");
    const [ann, ben, cy, dee] = [users[0]!, users[1]!, users[2]!, users[3]!];
    await setUserProfile(env.DB, ann.id, { firstName: "Ann", lastName: "Arbor", displayName: "" });
    await setUserProfile(env.DB, ben.id, { firstName: "Ben", lastName: "Bell", displayName: "Benny" });
    await setUserProfile(env.DB, cy.id, { firstName: "Cy", lastName: "Cole", displayName: "" });
    await setUserProfile(env.DB, dee.id, { firstName: "Dee", lastName: "", displayName: "" });
    const nameOf = async (userId: string) =>
      (await getUsersByIds(env.DB, [userId])).get(userId)!.display_name;

    await set(ann.id, "chair");
    await set(ben.id, "chair");
    // Not for someone who is only made an admin: an admin isn't named publicly.
    await set(cy.id, "admin");

    expect(await nameOf(ann.id)).toBe("Ann A.");
    expect(await nameOf(ben.id)).toBe("Benny");
    expect(await nameOf(cy.id)).toBe("");
    // With no last name, the first alone.
    await set(dee.id, "chair");
    expect(await nameOf(dee.id)).toBe("Dee");
  });

  it("writes nothing for someone who isn't one of the chapter's people", async () => {
    const { set, rolesOf, chairs } = await chapterWith("position-stranger");
    const other = await seedChapter(env.DB, { slug: "position-elsewhere", displayName: "Elsewhere" });
    const stranger = await seedUser(env.DB, "position-stranger@example.com");
    await grantRole(env.DB, stranger.id, other.id, "admin", null);

    for (const position of ["member", "admin", "chair"] as const) {
      expect(await set(stranger.id, position), position).toBeNull();
    }
    expect(await rolesOf(stranger.id)).toEqual([]);
    expect(await chairs()).toEqual([]);
  });
});

describe("removing someone from a chapter", () => {
  it("takes them out as its co-chair, and no one else", async () => {
    const chapter = await seedChapter(env.DB, { slug: "roster-cochair", displayName: "Cochair" });
    const removed = await seedUser(env.DB, "roster-cochair-removed@example.com");
    const kept = await seedUser(env.DB, "roster-cochair-kept@example.com");
    for (const user of [removed, kept]) await grantRole(env.DB, user.id, chapter.id, "member", null);
    await seedChairs(env.DB, chapter.id, [kept.id, removed.id]);

    await removeFromChapterEndingSessions(SCOPE, removed.id, chapter.id);

    expect(await chairIdsOf(env.DB, chapter.id)).toEqual([kept.id]);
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
  const links = {
    chapterOrigin: (slug: string) => `https://${slug}.example`,
    accountUrl: "https://website.example/account",
  };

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
    return (await chapterNotices(env.DB, news, links)).filter((n) => n.to.startsWith(`${slug}-`));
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
    expect(toAdmin.text).toContain("https://notice-all.example/members");
    expect(toAdmin.text).toContain("because you're an admin of notice-all <Chapter>");
    expect(toAdmin.text).toContain("on your account page: https://website.example/account");
    expect(sent.find((n) => n.to === global.email)!.text).toContain("because you're a global admin");
    // The chapter's name is operator input, and escaped in the HTML.
    expect(toAdmin.html).toContain("notice-all &lt;Chapter&gt;");
    expect(toAdmin.html).not.toContain("<Chapter>");
  });

  it("points a request at the Members page, where it is decided", async () => {
    const { chapter, member } = await chapterWithAdmins("notice-request");

    const [sent] = await notices("notice-request", {
      chapterId: chapter.id,
      memberId: member.id,
      change: { kind: "requested" },
    });

    expect(sent!.subject).toBe("Request to join notice-request <Chapter>");
    expect(sent!.text).toContain("asked to join notice-request <Chapter>");
    expect(sent!.text).toContain("https://notice-request.example/members");
  });

  it("leaves out the admin who made the change, and names them to the rest", async () => {
    const { chapter, admins, global, member } = await chapterWithAdmins("notice-actor");

    const sent = await notices("notice-actor", {
      chapterId: chapter.id,
      memberId: member.id,
      change: { kind: "added", by: { ...admins[0]!, display_name: "Acting Admin" }, role: "member" },
    });

    expect(to(sent)).toEqual([admins[1]!.email, global.email, member.email].sort());
    expect(sent.find((n) => n.to === global.email)!.text).toContain(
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

    expect(to(sent)).toEqual([...admins.map((a) => a.email), member.email].sort());
    const toAdmin = sent.find((n) => n.to === admins[0]!.email)!;
    expect(toAdmin.subject).toBe("New editor of notice-global <Chapter>");
    expect(toAdmin.text).toContain("Global Gale added New Person");
    expect(toAdmin.text).toContain("to notice-global <Chapter> as an editor.");
  });

  it("tells someone an admin added, without naming the admin, but not an admin who added themselves", async () => {
    const { chapter, global, member } = await chapterWithAdmins("notice-added");
    const by = { ...global, display_name: "Global Gale" };
    const added = (memberId: string, role: "member" | "editor") =>
      notices("notice-added", { chapterId: chapter.id, memberId, change: { kind: "added", by, role } });

    const toMember = (await added(member.id, "editor")).find((n) => n.to === member.email)!;
    expect(toMember.subject).toBe("You're an editor of notice-added <Chapter>");
    expect(toMember.text).toContain("An admin added you to notice-added <Chapter> as an editor.");
    expect(toMember.text).toContain("https://notice-added.example/members");
    expect(toMember.text).not.toContain("Global Gale");
    expect(to(await added(global.id, "member"))).not.toContain(global.email);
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

  it("leaves out the admin who approved the request, and tells whoever made it", async () => {
    const { chapter, admins, global, member } = await chapterWithAdmins("notice-approver");

    const sent = await notices("notice-approver", {
      chapterId: chapter.id,
      memberId: member.id,
      change: { kind: "approved", by: admins[1]! },
    });

    expect(to(sent)).toEqual([admins[0]!.email, global.email, member.email].sort());
    expect(sent.find((n) => n.to === global.email)!.text).toContain(
      "request to join notice-approver <Chapter>.",
    );
    const toMember = sent.find((n) => n.to === member.email)!;
    expect(toMember.subject).toBe("You're a member of notice-approver <Chapter>");
    expect(toMember.text).toContain("Your request to join notice-approver <Chapter> was approved.");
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

  it("writes to an admin only of what they chose to hear of", async () => {
    const { chapter, admins, global, member } = await chapterWithAdmins("notice-off");
    const [joins, roles] = admins;
    await setUserNotifications(env.DB, joins!.id, { joined: true, givenRole: false });
    await setUserNotifications(env.DB, roles!.id, { joined: false, givenRole: true });
    await setUserNotifications(env.DB, global.id, { joined: false, givenRole: false });

    const by = { ...global, display_name: "Global Gale" };
    const told = async (change: Parameters<typeof chapterNotices>[1]["change"]) =>
      to(await notices("notice-off", { chapterId: chapter.id, memberId: member.id, change })).filter(
        (address) => address !== member.email,
      );

    expect(await told({ kind: "signed-up" })).toEqual([joins!.email]);
    expect(await told({ kind: "requested" })).toEqual([joins!.email]);
    expect(await told({ kind: "approved", by })).toEqual([joins!.email]);
    expect(await told({ kind: "added", by, role: "member" })).toEqual([joins!.email]);
    expect(await told({ kind: "promoted", by, role: "admin" })).toEqual([roles!.email]);
    // Someone new with a role is news of both.
    expect(await told({ kind: "added", by, role: "editor" })).toEqual([joins!.email, roles!.email].sort());
  });
});
