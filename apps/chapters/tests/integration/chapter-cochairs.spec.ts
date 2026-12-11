import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { updateChapterDesign } from "@sortitionusa/accounts/db/chapters";
import { getUserRoles, isChapterMember, listChapterMemberPage } from "@sortitionusa/accounts/db/roles";
import { can } from "@sortitionusa/accounts/rbac/authorize";
import {
  getUsersByIds,
  setUserDisplayName,
  setUserProfile,
  setUserShowOnAbout,
} from "@sortitionusa/accounts/db/users";
import { cochairUserIds, describeCochairs, readCochairs } from "@sortitionusa/accounts/chapters/cochairs";
import type { ChapterRow } from "@sortitionusa/accounts/db/types";

async function reload(chapterId: string): Promise<ChapterRow> {
  const row = await env.DB.prepare("SELECT * FROM chapters WHERE id = ?").bind(chapterId).first<ChapterRow>();
  return row!;
}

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

    await updateChapterDesign(env.DB, chapter.id, { description: "Edited" });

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

    // Their own public name, once they set one, wins.
    await setUserDisplayName(env.DB, ethan.id, "Ethan E");
    const renamed = await getUsersByIds(env.DB, [ethan.id]);
    expect(describeCochairs(row, renamed).named[0]?.name).toBe("Ethan E");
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

describe("who a chapter's list of members shows an email address to", () => {
  it("is an admin, and not an editor, who sees the same people", async () => {
    const chapter = await seedChapter(env.DB, { slug: "cc-cap", displayName: "Cap" });
    const here = { chapterId: chapter.id };

    for (const role of ["editor", "admin"] as const) {
      const user = await seedUser(env.DB, `cc-cap-${role}@example.com`);
      await seedRole(env.DB, user.id, chapter.id, role);
      const roles = await getUserRoles(env.DB, user.id);

      expect(can(roles, "chapter.members.view", here), role).toBe(true);
      expect(can(roles, "chapter.emails.view", here), role).toBe(role === "admin");
    }
  });
});

describe("a member who would rather not be listed", () => {
  it("is counted to the chapter's other members, and still listed to who looks after it", async () => {
    const chapter = await seedChapter(env.DB, { slug: "roster-opt-out", displayName: "Roster" });
    const listed = await seedUser(env.DB, "listed@example.com");
    const hidden = await seedUser(env.DB, "hidden@example.com");
    for (const user of [listed, hidden]) await seedRole(env.DB, user.id, chapter.id, "member");
    await setUserDisplayName(env.DB, hidden.id, "Hana Hidden");

    const list = async (everyone: boolean, search = "") => {
      const page = await listChapterMemberPage(env.DB, chapter.id, {
        search,
        withEmails: false,
        everyone,
        page: 1,
      });
      return { ids: page.members.map((member) => member.user_id).sort(), hidden: page.hidden };
    };
    // Opt-out: everyone starts shown.
    expect(await list(false)).toEqual({ ids: [listed.id, hidden.id].sort(), hidden: 0 });

    await setUserShowOnAbout(env.DB, hidden.id, false);
    expect(await list(false)).toEqual({ ids: [listed.id], hidden: 1 });
    expect(await list(true)).toEqual({ ids: [listed.id, hidden.id].sort(), hidden: 0 });
    // Nor can they be found by name: not even as a count, which would confirm the guess.
    expect(await list(false, "Hana")).toEqual({ ids: [], hidden: 0 });
    expect((await list(true, "Hana")).ids).toEqual([hidden.id]);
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
