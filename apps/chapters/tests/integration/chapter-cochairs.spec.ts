import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { updateChapterDesign } from "@sortitionusa/accounts/db/chapters";
import { getUserRoles, isChapterMember, listChapterMembers } from "@sortitionusa/accounts/db/roles";
import { can } from "@sortitionusa/accounts/rbac/authorize";
import { memberLabel } from "@sortitionusa/accounts/accounts/profile";
import {
  getUsersByIds,
  setUserDisplayName,
  setUserProfile,
  setUserShowOnAbout,
} from "@sortitionusa/accounts/db/users";
import { cochairUserIds, describeCochairs, readCochairs } from "@sortitionusa/accounts/chapters/cochairs";
import { describeRoster } from "../../src/lib/chapters/roster";
import type { ChapterRow } from "@sortitionusa/accounts/db/types";

async function reload(chapterId: string): Promise<ChapterRow> {
  const row = await env.DB.prepare("SELECT * FROM chapters WHERE id = ?").bind(chapterId).first<ChapterRow>();
  return row!;
}

describe("chapter goal", () => {
  it("starts empty and persists without disturbing the other settings", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "goal", displayName: "Goal" },
      { description: "Original", themeAccentKey: "teal" },
    );
    expect(chapter.goal).toBe("");

    await updateChapterDesign(env.DB, chapter.id, { goal: "Local Meet Ups" });

    expect(await reload(chapter.id)).toMatchObject({
      goal: "Local Meet Ups",
      description: "Original",
      theme_accent_key: "teal",
    });
  });
});

describe("co-chair slots", () => {
  it("stores a member link and a plain name in separate slots", async () => {
    const chapter = await seedChapter(env.DB, { slug: "cc-both", displayName: "Both" });
    const dana = await seedUser(env.DB, "dana@example.com");
    await seedRole(env.DB, dana.id, chapter.id, "member");

    await updateChapterDesign(env.DB, chapter.id, {
      cochairs: { 1: { kind: "member", userId: dana.id }, 2: { kind: "text", name: "Sam Patel" } },
    });

    const row = await reload(chapter.id);
    expect(readCochairs(row)).toEqual({
      1: { kind: "member", userId: dana.id },
      2: { kind: "text", name: "Sam Patel" },
    });
  });

  it("clears the half it is switching away from", async () => {
    // The slot is written whole, so the abandoned half can't survive the
    // change — a stale user id left behind would keep naming the old person
    // on the home page, since the member link is what readCochair prefers.
    const chapter = await seedChapter(env.DB, { slug: "cc-switch", displayName: "Switch" });
    const dana = await seedUser(env.DB, "switch-dana@example.com");
    await seedRole(env.DB, dana.id, chapter.id, "member");

    await updateChapterDesign(env.DB, chapter.id, { cochairs: { 1: { kind: "member", userId: dana.id } } });
    await updateChapterDesign(env.DB, chapter.id, { cochairs: { 1: { kind: "text", name: "Sam Patel" } } });

    const row = await reload(chapter.id);
    expect(row.cochair_1_user_id).toBeNull();
    expect(readCochairs(row)[1]).toEqual({ kind: "text", name: "Sam Patel" });
  });

  it("clears a slot back to unset", async () => {
    const chapter = await seedChapter(env.DB, { slug: "cc-clear", displayName: "Clear" });
    await updateChapterDesign(env.DB, chapter.id, { cochairs: { 1: { kind: "text", name: "Sam Patel" } } });

    await updateChapterDesign(env.DB, chapter.id, { cochairs: { 1: { kind: "none" } } });

    const row = await reload(chapter.id);
    expect(row.cochair_1_user_id).toBeNull();
    expect(row.cochair_1_name).toBe("");
  });

  it("leaves the slots alone when an update doesn't mention them", async () => {
    const chapter = await seedChapter(env.DB, { slug: "cc-untouched", displayName: "Untouched" });
    await updateChapterDesign(env.DB, chapter.id, { cochairs: { 1: { kind: "text", name: "Sam Patel" } } });

    await updateChapterDesign(env.DB, chapter.id, { goal: "Local Meet Ups" });

    expect(readCochairs(await reload(chapter.id))[1]).toEqual({ kind: "text", name: "Sam Patel" });
  });

  it("refuses a row holding both halves of one slot", async () => {
    // The database is the backstop for the invariant the db layer maintains:
    // nothing that gets past it can leave two competing co-chairs in a slot.
    const chapter = await seedChapter(env.DB, { slug: "cc-check", displayName: "Check" });
    const dana = await seedUser(env.DB, "check-dana@example.com");

    await expect(
      env.DB.prepare("UPDATE chapters SET cochair_1_user_id = ?, cochair_1_name = ? WHERE id = ?")
        .bind(dana.id, "Sam Patel", chapter.id)
        .run(),
    ).rejects.toThrow();
  });

  it("retires a slot with the account it names", async () => {
    // ON DELETE SET NULL rather than a copied name: an account that is gone
    // must stop being published, not linger as text nobody can now edit away
    // from the person it names.
    const chapter = await seedChapter(env.DB, { slug: "cc-deleted", displayName: "Deleted" });
    const dana = await seedUser(env.DB, "deleted-dana@example.com");
    await seedRole(env.DB, dana.id, chapter.id, "member");
    await updateChapterDesign(env.DB, chapter.id, { cochairs: { 1: { kind: "member", userId: dana.id } } });

    await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(dana.id).run();

    const row = await reload(chapter.id);
    expect(row.cochair_1_user_id).toBeNull();
    expect(readCochairs(row)[1]).toEqual({ kind: "none" });
  });
});

describe("an account with no public name, on the leadership page", () => {
  // The leadership page already names them, so chapters does too, wherever
  // it names anyone — rather than counting them as "one other".
  it("is named by the leadership page's name, and sorted with the named", async () => {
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
    await updateChapterDesign(env.DB, chapter.id, {
      cochairs: { 1: { kind: "member", userId: ethan.id }, 2: { kind: "member", userId: nameless.id } },
    });

    const row = await reload(chapter.id);
    const users = await getUsersByIds(env.DB, cochairUserIds(row));
    expect(describeCochairs(row, users)).toEqual({
      named: [{ name: "Ethan Example", photo: null }],
      others: 1,
    });
    expect((await listChapterMembers(env.DB, chapter.id)).map((user) => user.id)).toEqual([
      ethan.id,
      nameless.id,
    ]);

    // Their own public name, once they set one, wins.
    await setUserDisplayName(env.DB, ethan.id, "Ethan E");
    const renamed = await getUsersByIds(env.DB, [ethan.id]);
    expect(describeCochairs(row, renamed).named[0]?.name).toBe("Ethan E");
  });
});

describe("who a chapter may name as a co-chair", () => {
  it("accepts someone holding any role in this chapter", async () => {
    const chapter = await seedChapter(env.DB, { slug: "cc-member", displayName: "Member" });
    const editor = await seedUser(env.DB, "editor@example.com");
    await seedRole(env.DB, editor.id, chapter.id, "editor");

    expect(await isChapterMember(env.DB, chapter.id, editor.id)).toBe(true);
  });

  it("rejects a user id belonging to another chapter", async () => {
    // The guard behind the Design form's co-chair picker: the chapter id is
    // the authorized one from defineChapterAction, so a forged user id in the
    // form can't publish a stranger's account on this chapter's home page.
    const chapter = await seedChapter(env.DB, { slug: "cc-victim", displayName: "Victim" });
    const other = await seedChapter(env.DB, { slug: "cc-other", displayName: "Other" });
    const stranger = await seedUser(env.DB, "stranger@example.com");
    await seedRole(env.DB, stranger.id, other.id, "admin");

    expect(await isChapterMember(env.DB, chapter.id, stranger.id)).toBe(false);
  });

  it("rejects a user with an account but no role anywhere", async () => {
    const chapter = await seedChapter(env.DB, { slug: "cc-roleless", displayName: "Roleless" });
    const nobody = await seedUser(env.DB, "nobody@example.com");

    expect(await isChapterMember(env.DB, chapter.id, nobody.id)).toBe(false);
  });

  it("rejects a global admin who holds no role in the chapter", async () => {
    // A global admin can edit this form, but the person being *named* on the
    // page is a separate question: the picker only offers this chapter's own
    // people, and a global grant (chapter_id IS NULL) isn't one of them.
    const chapter = await seedChapter(env.DB, { slug: "cc-global", displayName: "Global" });
    const globalAdmin = await seedUser(env.DB, "global@example.com");
    await seedRole(env.DB, globalAdmin.id, null, "admin");

    expect(await isChapterMember(env.DB, chapter.id, globalAdmin.id)).toBe(false);
  });

  it("lists each of the chapter's people once, whatever roles they hold", async () => {
    const chapter = await seedChapter(env.DB, { slug: "cc-list", displayName: "List" });
    const dana = await seedUser(env.DB, "list-dana@example.com");
    const sam = await seedUser(env.DB, "list-sam@example.com");
    const outsider = await seedUser(env.DB, "list-outsider@example.com");
    await seedRole(env.DB, dana.id, chapter.id, "admin");
    await seedRole(env.DB, dana.id, chapter.id, "member");
    await seedRole(env.DB, sam.id, chapter.id, "member");
    await seedRole(env.DB, outsider.id, null, "admin");

    const members = await listChapterMembers(env.DB, chapter.id);

    expect(members.map((m) => m.email)).toEqual(["list-dana@example.com", "list-sam@example.com"]);
  });
});

describe("what the home page renders", () => {
  it("shows a linked member by their own name, once they set one", async () => {
    const chapter = await seedChapter(env.DB, { slug: "cc-render", displayName: "Render" });
    const dana = await seedUser(env.DB, "render-dana@example.com");
    await seedRole(env.DB, dana.id, chapter.id, "member");
    await updateChapterDesign(env.DB, chapter.id, {
      cochairs: { 1: { kind: "member", userId: dana.id }, 2: { kind: "text", name: "Sam Patel" } },
    });

    const before = await reload(chapter.id);
    // Dana is counted, not named: an unnamed member is never rendered as
    // their email address.
    expect(describeCochairs(before, await getUsersByIds(env.DB, cochairUserIds(before)))).toEqual({
      named: [{ name: "Sam Patel", photo: null }],
      others: 1,
    });

    await setUserDisplayName(env.DB, dana.id, "Dana Ruiz");

    const after = await reload(chapter.id);
    expect(describeCochairs(after, await getUsersByIds(env.DB, cochairUserIds(after)))).toEqual({
      named: [
        { name: "Dana Ruiz", photo: null },
        { name: "Sam Patel", photo: null },
      ],
      others: 0,
    });
  });

  it("never renders a member's email, whatever their name is set to", async () => {
    const chapter = await seedChapter(env.DB, { slug: "cc-no-email", displayName: "No email" });
    const dana = await seedUser(env.DB, "secret@example.com");
    await seedRole(env.DB, dana.id, chapter.id, "member");
    await updateChapterDesign(env.DB, chapter.id, { cochairs: { 1: { kind: "member", userId: dana.id } } });
    await setUserDisplayName(env.DB, dana.id, "Dana Ruiz");

    const row = await reload(chapter.id);
    const rendered = describeCochairs(row, await getUsersByIds(env.DB, cochairUserIds(row)))
      .named.map(({ name }) => name)
      .join(" ");

    expect(rendered).not.toContain("secret@example.com");
    expect(rendered).toContain("Dana Ruiz");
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

describe("who the co-chair picker shows an email address to", () => {
  // Regression: the picker labelled every option with adminLabelFor, which
  // always emits the address. /admin/design is reached with
  // chapter.design.view, which an editor holds, so that published the whole
  // chapter roster to a role with no claim on the addresses. Reading one is
  // now its own capability, chapter.emails.view, which an editor lacks.
  async function labelsSeenBy(role: "admin" | "editor", slug: string): Promise<string[]> {
    const chapter = await seedChapter(env.DB, { slug, displayName: slug });
    const named = await seedUser(env.DB, `${slug}-named@example.com`);
    const unnamed = await seedUser(env.DB, `${slug}-unnamed@example.com`);
    await seedRole(env.DB, named.id, chapter.id, "member");
    await seedRole(env.DB, unnamed.id, chapter.id, "member");
    await setUserDisplayName(env.DB, named.id, "Dana Ruiz");

    // The viewer holds a role here too, so they appear in their own picker.
    const viewer = await seedUser(env.DB, `${slug}-viewer@example.com`);
    await seedRole(env.DB, viewer.id, chapter.id, role);
    await setUserDisplayName(env.DB, viewer.id, "Viewer");

    const roles = await getUserRoles(env.DB, viewer.id);
    const withEmail = can(roles, "chapter.emails.view", { chapterId: chapter.id });
    const members = await listChapterMembers(env.DB, chapter.id);
    return members.map((m) => memberLabel(m, { withEmail }));
  }

  it("shows an editor names only, never an address", async () => {
    const labels = await labelsSeenBy("editor", "cc-editor");

    expect(labels).toEqual(["Dana Ruiz", "Viewer", "Member (no name set)"]);
    expect(labels.join(" ")).not.toContain("@");
  });

  it("still shows an admin the address, which is what tells two people apart", async () => {
    const labels = await labelsSeenBy("admin", "cc-admin");

    expect(labels).toEqual([
      "Dana Ruiz (cc-admin-named@example.com)",
      "Viewer (cc-admin-viewer@example.com)",
      "cc-admin-unnamed@example.com",
    ]);
  });

  it("is a capability an editor lacks, not a side effect of the page gate", async () => {
    const chapter = await seedChapter(env.DB, { slug: "cc-cap", displayName: "Cap" });
    const editor = await seedUser(env.DB, "cc-cap-editor@example.com");
    const admin = await seedUser(env.DB, "cc-cap-admin@example.com");
    await seedRole(env.DB, editor.id, chapter.id, "editor");
    await seedRole(env.DB, admin.id, chapter.id, "admin");

    const editorRoles = await getUserRoles(env.DB, editor.id);
    const adminRoles = await getUserRoles(env.DB, admin.id);

    // The editor still reaches the Design page and still sees who the members
    // are — it is the address, not the page or the roster, that
    // chapter.emails.view withholds.
    expect(can(editorRoles, "chapter.design.view", { chapterId: chapter.id })).toBe(true);
    expect(can(editorRoles, "chapter.members.view", { chapterId: chapter.id })).toBe(true);
    expect(can(editorRoles, "chapter.emails.view", { chapterId: chapter.id })).toBe(false);
    expect(can(adminRoles, "chapter.emails.view", { chapterId: chapter.id })).toBe(true);
  });
});

describe("the roster on About", () => {
  it("counts a member who opted out rather than showing them, while the co-chair picker still offers them", async () => {
    const chapter = await seedChapter(env.DB, { slug: "roster-opt-out", displayName: "Roster" });
    const listed = await seedUser(env.DB, "listed@example.com");
    const hidden = await seedUser(env.DB, "hidden@example.com");
    await seedRole(env.DB, listed.id, chapter.id, "member");
    await seedRole(env.DB, hidden.id, chapter.id, "member");
    await setUserDisplayName(env.DB, listed.id, "Lee Listed");
    await setUserDisplayName(env.DB, hidden.id, "Hana Hidden");

    const roster = async () => describeRoster(await listChapterMembers(env.DB, chapter.id));
    // Opt-out: everyone starts shown.
    expect((await roster()).hidden).toBe(0);

    await setUserShowOnAbout(env.DB, hidden.id, false);
    expect(await roster()).toEqual({
      shown: [{ name: "Lee Listed", photo: null, label: "Lee Listed" }],
      hidden: 1,
    });
    expect((await listChapterMembers(env.DB, chapter.id)).map((user) => user.id)).toContain(hidden.id);

    await setUserShowOnAbout(env.DB, hidden.id, true);
    expect((await roster()).hidden).toBe(0);
  });

  it("is kept as it is by a profile save that doesn't ask, as /join's doesn't", async () => {
    const user = await seedUser(env.DB, "keeps-choice@example.com");
    const names = { firstName: "Kay", lastName: "Keep", displayName: "Kay Keep" };
    const stored = async () => (await getUsersByIds(env.DB, [user.id])).get(user.id)?.show_on_about;

    await setUserProfile(env.DB, user.id, { ...names, showOnAbout: false });
    expect(await stored()).toBe(0);
    await setUserProfile(env.DB, user.id, names);
    expect(await stored()).toBe(0);
    await setUserProfile(env.DB, user.id, { ...names, showOnAbout: true });
    expect(await stored()).toBe(1);
  });
});
