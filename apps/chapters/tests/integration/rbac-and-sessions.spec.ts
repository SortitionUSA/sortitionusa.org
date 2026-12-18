import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { createCookieJar } from "../helpers/fakeContext";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { getUserRoles, grantRole, revokeRole } from "@sortitionusa/accounts/db/roles";
import {
  can,
  hasChapterAccess,
  isGlobalAdmin,
  isNationalMember,
} from "@sortitionusa/accounts/rbac/authorize";
import { SESSION_COOKIE_NAME, establishSession, loadSession } from "@sortitionusa/accounts/auth/session";
import { generateToken, hashToken } from "@sortitionusa/accounts/auth/tokens";
import { createSessionRecord, getValidSession } from "@sortitionusa/accounts/db/sessions";

describe("role grants persist to D1 and drive real capability checks", () => {
  it("grants and revokes a chapter role", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc", displayName: "DC" });
    const user = await seedUser(env.DB, "granted-editor@example.com");
    await seedRole(env.DB, user.id, chapter.id, "editor");

    let roles = await getUserRoles(env.DB, user.id);
    expect(can(roles, "chapter.content.edit", { chapterId: chapter.id })).toBe(true);
    expect(can(roles, "chapter.roles.grant", { chapterId: chapter.id })).toBe(false);

    await revokeRole(env.DB, user.id, chapter.id, "editor");
    roles = await getUserRoles(env.DB, user.id);
    expect(can(roles, "chapter.content.edit", { chapterId: chapter.id })).toBe(false);
  });

  it("granting the same role twice doesn't duplicate the row", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc2", displayName: "DC2" });
    const user = await seedUser(env.DB, "editor@example.com");
    await grantRole(env.DB, user.id, chapter.id, "editor", null);
    await grantRole(env.DB, user.id, chapter.id, "editor", null);

    const roles = await getUserRoles(env.DB, user.id);
    expect(roles.filter((r) => r.role === "editor" && r.chapter_id === chapter.id)).toHaveLength(1);
  });

  it("every chapter grant makes a national member, and leaving the chapter doesn't undo it", async () => {
    const chapter = await seedChapter(env.DB, { slug: "nat", displayName: "Nat" });
    const user = await seedUser(env.DB, "national@example.com");
    await grantRole(env.DB, user.id, chapter.id, "editor", null);
    await grantRole(env.DB, user.id, chapter.id, "member", null);

    let roles = await getUserRoles(env.DB, user.id);
    expect(roles.filter((r) => r.chapter_id === null && r.role === "member")).toHaveLength(1);
    expect(can(roles, "global.wiki.edit")).toBe(true);

    await revokeRole(env.DB, user.id, chapter.id, "editor");
    await revokeRole(env.DB, user.id, chapter.id, "member");
    roles = await getUserRoles(env.DB, user.id);
    expect(hasChapterAccess(roles, chapter.id)).toBe(false);
    expect(isNationalMember(roles)).toBe(true);
  });

  it("a global admin grant makes a national member, and revoking it doesn't undo it", async () => {
    const user = await seedUser(env.DB, "admin-only@example.com");
    await grantRole(env.DB, user.id, null, "admin", null);
    let roles = await getUserRoles(env.DB, user.id);
    expect(isGlobalAdmin(roles)).toBe(true);
    expect(isNationalMember(roles)).toBe(true);

    await revokeRole(env.DB, user.id, null, "admin");
    roles = await getUserRoles(env.DB, user.id);
    expect(isGlobalAdmin(roles)).toBe(false);
    expect(isNationalMember(roles)).toBe(true);
  });

  it("making a national member a global admin adds no second national grant", async () => {
    const user = await seedUser(env.DB, "member-then-admin@example.com");
    await grantRole(env.DB, user.id, null, "member", null);
    await grantRole(env.DB, user.id, null, "admin", null);
    const roles = await getUserRoles(env.DB, user.id);
    expect(roles.filter((r) => r.chapter_id === null && r.role === "member")).toHaveLength(1);
  });

  it("a global admin passes every chapter capability check without a per-chapter grant", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc3", displayName: "DC3" });
    const user = await seedUser(env.DB, "root@example.com");
    await seedRole(env.DB, user.id, null, "admin");

    const roles = await getUserRoles(env.DB, user.id);
    expect(isGlobalAdmin(roles)).toBe(true);
    expect(hasChapterAccess(roles, chapter.id)).toBe(true);
    expect(can(roles, "chapter.roles.grant", { chapterId: chapter.id })).toBe(true);
    expect(can(roles, "global.chapters.create")).toBe(true);
  });

  it("satisfies an all-of requirement from the grants a user actually holds", async () => {
    // `can` is `and` over a list, and the list is answered by every grant the
    // user holds rather than by one role. A chapter role comes with a national
    // membership (grantRole), so an editor here clears a pair whose halves are
    // the two grants', and still not on a chapter where only one of them holds.
    const chapter = await seedChapter(env.DB, { slug: "both", displayName: "Both" });
    const other = await seedChapter(env.DB, { slug: "other", displayName: "Other" });
    const user = await seedUser(env.DB, "both-roles@example.com");
    await seedRole(env.DB, user.id, chapter.id, "editor");
    const pair = ["chapter.content.edit", "global.wiki.edit"] as const;

    const roles = await getUserRoles(env.DB, user.id);
    expect(roles.map((r) => r.chapter_id).sort()).toEqual([chapter.id, null].sort());
    expect(can(roles, pair, { chapterId: chapter.id })).toBe(true);
    expect(can(roles, pair, { chapterId: other.id })).toBe(false);
  });

  it("a user can hold independent roles on two different chapters", async () => {
    const chapterA = await seedChapter(env.DB, { slug: "a", displayName: "A" });
    const chapterB = await seedChapter(env.DB, { slug: "b", displayName: "B" });
    const user = await seedUser(env.DB, "multi@example.com");
    await seedRole(env.DB, user.id, chapterA.id, "member");
    await seedRole(env.DB, user.id, chapterB.id, "editor");

    const roles = await getUserRoles(env.DB, user.id);
    expect(hasChapterAccess(roles, chapterA.id)).toBe(true);
    expect(can(roles, "chapter.content.edit", { chapterId: chapterA.id })).toBe(false);
    expect(can(roles, "chapter.content.edit", { chapterId: chapterB.id })).toBe(true);
    // Each chapter answers by its own grant: B's editor role edits B's pages, not A's.
    expect(can(roles, "chapter.design.view", { chapterId: chapterA.id })).toBe(false);
    expect(can(roles, "chapter.roles.grant", { chapterId: chapterB.id })).toBe(false);
  });
});

describe("sessions are host-scoped in D1", () => {
  it("a session is only valid for the host it was issued on", async () => {
    const user = await seedUser(env.DB, "host-scoped@example.com");
    const raw = generateToken();
    const hashed = await hashToken(raw);
    await createSessionRecord(env.DB, user.id, "dc.sortitionusa.org", hashed);

    const validOnIssuingHost = await getValidSession(env.DB, hashed, "dc.sortitionusa.org");
    expect(validOnIssuingHost?.user_id).toBe(user.id);

    const invalidOnOtherHost = await getValidSession(env.DB, hashed, "nyc.sortitionusa.org");
    expect(invalidOnOtherHost).toBeNull();
  });
});

describe("sessions slide", () => {
  const HOST = "dc.sortitionusa.org";
  const THIRTY_DAYS_SECONDS = 30 * 24 * 60 * 60;

  /** Loads a session last seen `hoursAgo` and due to expire in a day. */
  async function loadLastSeen(hoursAgo: number) {
    const user = await seedUser(env.DB, `seen-${hoursAgo}h-ago@example.com`);
    const signIn = createCookieJar();
    await establishSession(env.DB, signIn, user.id, HOST);
    const raw = signIn.get(SESSION_COOKIE_NAME)!.value;
    const id = await hashToken(raw);
    await env.DB.prepare(
      `UPDATE sessions SET last_seen_at = datetime('now', ?), expires_at = datetime('now', '+1 day')
       WHERE id = ?`,
    )
      .bind(`-${hoursAgo} hours`, id)
      .run();

    const cookies = createCookieJar({ [SESSION_COOKIE_NAME]: raw });
    const pending: Promise<unknown>[] = [];
    const loaded = await loadSession(env.DB, cookies, HOST, { waitUntil: (p) => pending.push(p) });
    await Promise.all(pending);
    expect(loaded?.user.id).toBe(user.id);

    const row = await env.DB.prepare(
      "SELECT expires_at > datetime('now', '+29 days') AS renewed FROM sessions WHERE id = ?",
    )
      .bind(id)
      .first<{ renewed: number }>();
    return { raw, signIn, cookies, rowRenewed: row?.renewed === 1 };
  }

  it("renews the cookie along with the row, as the sign-in set it", async () => {
    const { raw, signIn, cookies, rowRenewed } = await loadLastSeen(25);

    expect(rowRenewed).toBe(true);
    expect(cookies.writes).toEqual([
      expect.objectContaining({
        name: SESSION_COOKIE_NAME,
        value: raw,
        deleted: false,
        options: expect.objectContaining({ maxAge: THIRTY_DAYS_SECONDS }) as unknown,
      }),
    ]);
    expect(cookies.writes[0]).toEqual(signIn.writes.find((w) => w.name === SESSION_COOKIE_NAME));
  });

  it("leaves both alone within a day of the last renewal", async () => {
    const { cookies, rowRenewed } = await loadLastSeen(23);

    expect(rowRenewed).toBe(false);
    expect(cookies.writes).toEqual([]);
  });
});
