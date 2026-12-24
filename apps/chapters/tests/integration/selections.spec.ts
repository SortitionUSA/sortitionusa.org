import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { saveMemberSurvey, type SurveyAnswers } from "@sortitionusa/accounts/db/memberSurveys";
import {
  cancelSelection,
  claimInvitees,
  countFrozenCells,
  countInvited,
  createSelection,
  deleteDraft,
  drawSelection,
  freezePool,
  getCandidate,
  getPoolEntry,
  getSelection,
  listCandidates,
  listDrawn,
  listRemovals,
  listSelections,
  publishSelection,
  releaseInvitees,
  removeSelected,
  respondToSelection,
  setShares,
  updateDraft,
  type SelectionDraft,
} from "@sortitionusa/accounts/db/selections";
import type { ChapterRow, SelectionRow, UserRow } from "@sortitionusa/accounts/db/types";

const ALL = { withEmails: true, withNames: true };
const DRAFT: SelectionDraft = {
  title: "Board",
  description: "",
  seats: 2,
  alternates: 2,
  features: '["gender"]',
  shares: null,
  participation: "opt_out",
  min_age: null,
  min_days_member: null,
  residences: null,
  exclude_board: 0,
  confirmed_email_only: 0,
};
const said = (gender: string): SurveyAnswers => ({
  state_code: null,
  location: null,
  birth_year: null,
  gender_choice: gender,
  gender: null,
  races: null,
  race_ethnicity: null,
  political_choice: null,
  political_orientation: null,
  phone: null,
  heard_from: null,
  referrer_first_name: null,
  referrer_last_name: null,
});

let chapters = 0;
/** A chapter of `genders.length` members who each said so, and a selection of them, published. */
async function published(
  genders: string[],
  draft: Partial<SelectionDraft> = {},
): Promise<{ chapter: ChapterRow; members: UserRow[]; selection: SelectionRow }> {
  const slug = `selects-${++chapters}`;
  const chapter = await seedChapter(env.DB, { slug, displayName: slug });
  const members: UserRow[] = [];
  for (const [i, gender] of genders.entries()) {
    const member = await seedUser(env.DB, `${slug}-${i}@example.com`);
    await seedRole(env.DB, member.id, chapter.id, "member");
    await saveMemberSurvey(env.DB, member.id, said(gender));
    members.push(member);
  }
  const id = await createSelection(env.DB, {
    chapterId: chapter.id,
    title: "Board",
    createdBy: members[0]!.id,
  });
  await updateDraft(env.DB, id, { ...DRAFT, ...draft });
  await publishSelection(env.DB, id);
  return { chapter, members, selection: (await getSelection(env.DB, id))! };
}
const read = async (selection: SelectionRow) => (await getSelection(env.DB, selection.id))!;

/** Someone who has the first of everything: never anyone but the first person of each cell. */
const first = () => 0;

describe("a selection's steps", () => {
  it("go one way: a published one can't be edited, deleted or published again", async () => {
    const { selection } = await published(["woman"]);
    await expect(updateDraft(env.DB, selection.id, DRAFT)).rejects.toThrow("can't be changed");
    await expect(deleteDraft(env.DB, selection.id)).rejects.toThrow("can't be changed");
    await expect(publishSelection(env.DB, selection.id)).rejects.toThrow("already published");
  });

  it("freeze the pool once, and no answer or response changes it after", async () => {
    const { members, selection } = await published(["woman", "man", "man"]);
    await respondToSelection(env.DB, selection.id, members[2]!.id, false);
    await freezePool(env.DB, selection);
    await expect(freezePool(env.DB, selection)).rejects.toThrow();

    await saveMemberSurvey(env.DB, members[0]!.id, said("man"));
    await expect(respondToSelection(env.DB, selection.id, members[2]!.id, true)).rejects.toThrow("too late");
    expect(Object.fromEntries(await countFrozenCells(env.DB, selection.id))).toEqual({ woman: 1, man: 1 });
    expect(await getPoolEntry(env.DB, selection.id, members[0]!.id)).toEqual({
      cell: "woman",
      outcome: null,
    });
    expect(await getPoolEntry(env.DB, selection.id, members[2]!.id)).toBeNull();
  });

  it("draw once, however many ask at the same time", async () => {
    const { selection } = await published(Array(8).fill("woman"), { seats: 3, alternates: 2 });
    await freezePool(env.DB, selection);
    const frozen = await read(selection);
    const draws = await Promise.allSettled([drawSelection(env.DB, frozen), drawSelection(env.DB, frozen)]);
    expect(draws.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    const drawn = await listDrawn(env.DB, selection.id, ALL);
    expect(drawn.map(({ outcome, alternate_rank }) => [outcome, alternate_rank])).toEqual([
      ["selected", null],
      ["selected", null],
      ["selected", null],
      ["alternate", 1],
      ["alternate", 2],
    ]);
  });

  it("don't draw someone who left since the pool was frozen", async () => {
    const { members, selection } = await published(["woman", "woman"], { seats: 2, alternates: 0 });
    await freezePool(env.DB, selection);
    await env.DB.prepare("DELETE FROM user_roles WHERE user_id = ?").bind(members[0]!.id).run();
    await drawSelection(env.DB, await read(selection));
    const drawn = await listDrawn(env.DB, selection.id, ALL);
    expect(drawn.map(({ user_id }) => user_id)).toEqual([members[1]!.id]);
  });

  it("refuse an empty pool, and percentages that don't make 100", async () => {
    const empty = await published(["woman"], { participation: "opt_in" });
    await expect(freezePool(env.DB, empty.selection)).rejects.toThrow("Nobody");
    const { selection } = await published(["woman"], { shares: '{"woman":60}' });
    await expect(freezePool(env.DB, selection)).rejects.toThrow("100");
    await setShares(env.DB, selection.id, '{"woman":100}');
    // Read before the percentages were saved, so they aren't the ones being frozen.
    await expect(freezePool(env.DB, { ...selection, shares: '{"woman":99,"man":1}' })).rejects.toThrow(
      "changed",
    );
    expect((await countFrozenCells(env.DB, selection.id)).size).toBe(0);
    await freezePool(env.DB, await read(selection));
    expect((await read(selection)).status).toBe("frozen");
  });

  it("end in cancelling, which keeps its reason, except for a draft", async () => {
    const { chapter, members, selection } = await published(["woman"]);
    await cancelSelection(env.DB, selection.id, "Wrong title");
    expect(await read(selection)).toMatchObject({ status: "cancelled", cancel_reason: "Wrong title" });
    await expect(freezePool(env.DB, selection)).rejects.toThrow();
    const draft = await createSelection(env.DB, {
      chapterId: chapter.id,
      title: "Draft",
      createdBy: members[0]!.id,
    });
    await expect(cancelSelection(env.DB, draft, "No")).rejects.toThrow();
  });
});

describe("a selection's pool", () => {
  it("is its own chapter's people, or every national member", async () => {
    const { members, selection } = await published(["woman"]);
    const { members: others } = await published(["man"]);
    const ids = (await listCandidates(env.DB, selection)).map(({ userId }) => userId);
    expect(ids).toEqual([members[0]!.id]);
    const id = await createSelection(env.DB, { chapterId: null, title: "All", createdBy: members[0]!.id });
    const national = (await listCandidates(env.DB, (await getSelection(env.DB, id))!)).map((c) => c.userId);
    expect(national).toEqual(expect.arrayContaining([members[0]!.id, others[0]!.id]));
  });

  it("groups nobody by answers they haven't confirmed are for this", async () => {
    const { members, selection } = await published(["woman"]);
    await env.DB.prepare("UPDATE member_surveys SET confirmed_at = NULL WHERE user_id = ?")
      .bind(members[0]!.id)
      .run();
    expect((await listCandidates(env.DB, selection))[0]!.cell).toBe("");
  });

  it("holds one person once, whatever tags their addresses carry", async () => {
    const { chapter, members, selection } = await published(["woman"]);
    const [inbox] = members[0]!.email.split("@");
    const again = await seedUser(env.DB, `${inbox}+again@example.com`);
    await seedRole(env.DB, again.id, chapter.id, "member");
    await env.DB.prepare("UPDATE user_roles SET created_at = datetime('now', '-9 days') WHERE user_id = ?")
      .bind(members[0]!.id)
      .run();
    const exclusions = (await listCandidates(env.DB, selection)).map((c) => [c.userId, c.exclusion]);
    expect(exclusions).toEqual([
      [members[0]!.id, null],
      [again.id, "duplicate"],
    ]);
  });

  it("takes one account's no, or place on the board, as the person's", async () => {
    const { chapter, members, selection } = await published(["woman", "man"], { exclude_board: 1 });
    for (const [i, member] of members.entries()) {
      const again = await seedUser(env.DB, member.email.replace("@", "+again@"));
      await seedRole(env.DB, again.id, chapter.id, "member");
      if (i === 0) await respondToSelection(env.DB, selection.id, again.id, false);
      else {
        await env.DB.prepare("INSERT INTO user_titles (user_id, title_id) VALUES (?, 'board-member')")
          .bind(again.id)
          .run();
      }
    }
    const exclusions = (await listCandidates(env.DB, selection)).map(({ exclusion }) => exclusion);
    expect(exclusions.sort()).toEqual(["board", "board", "declined", "declined"]);
  });

  it("leaves out someone who says no while it is being frozen", async () => {
    const { members, selection } = await published(["woman", "man"]);
    // The answer lands between the pool being read and being copied.
    const db = new Proxy(env.DB, {
      get: (target, name) =>
        name === "batch"
          ? async (statements: D1PreparedStatement[]) => {
              await respondToSelection(env.DB, selection.id, members[0]!.id, false);
              return target.batch(statements);
            }
          : (Reflect.get(target, name) as () => unknown).bind(target),
    });
    await freezePool(db, selection);
    expect(await getPoolEntry(env.DB, selection.id, members[0]!.id)).toBeNull();
    expect(await getPoolEntry(env.DB, selection.id, members[1]!.id)).not.toBeNull();
  });

  it("is only of those who live where it includes, going by answers they confirmed", async () => {
    const { members, selection } = await published(["woman", "woman", "woman", "woman"], {
      residences: '["CA","PR"]',
    });
    for (const [i, state_code] of ["PR", "NY", "outside_us", "CA"].entries()) {
      await saveMemberSurvey(env.DB, members[i]!.id, { ...said("woman"), state_code });
    }
    await env.DB.prepare("UPDATE member_surveys SET confirmed_at = NULL WHERE user_id = ?")
      .bind(members[3]!.id)
      .run();
    const exclusions = new Map(
      (await listCandidates(env.DB, selection)).map(({ userId, exclusion }) => [userId, exclusion]),
    );
    expect(members.map(({ id }) => exclusions.get(id))).toEqual([
      null,
      "residence",
      "residence",
      "residence",
    ]);
  });

  it("isn't frozen when no percentage is for anyone in it", async () => {
    const { selection } = await published(["woman"], { shares: '{"man":100}' });
    await expect(freezePool(env.DB, selection)).rejects.toThrow("group with a percentage");
  });

  it("leaves out board members, and those whose address nobody has confirmed, when asked to", async () => {
    const { members, selection } = await published(["woman", "man"], {
      exclude_board: 1,
      confirmed_email_only: 1,
    });
    await env.DB.prepare("UPDATE users SET email_verified = 1 WHERE id = ?").bind(members[0]!.id).run();
    await env.DB.prepare("INSERT INTO user_titles (user_id, title_id) VALUES (?, 'board-member')")
      .bind(members[0]!.id)
      .run();
    expect((await listCandidates(env.DB, selection)).map(({ exclusion }) => exclusion).sort()).toEqual([
      "board",
      "email",
    ]);
  });
});

describe("removing selected members", () => {
  async function drawnOf(genders: string[], seats: number, alternates: number) {
    const made = await published(genders, { seats, alternates });
    await freezePool(env.DB, made.selection);
    await drawSelection(env.DB, await read(made.selection), first);
    return made;
  }
  const remove = (selectionId: string, poolIds: string[], removedBy: string) =>
    removeSelected(env.DB, selectionId, { poolIds, reason: "Declined", removedBy });

  it("seats an alternate of the same group ahead of one earlier in line, then whoever is next", async () => {
    const { members, selection } = await published(["woman", "woman", "man", "man"], { seats: 1 });
    await freezePool(env.DB, selection);
    // A draw set by hand: one woman selected, then a man and a woman standing by, in that order.
    const set = (user: UserRow, outcome: string, rank: number | null) =>
      env.DB.prepare(
        "UPDATE selection_pool SET outcome = ?, alternate_rank = ? WHERE selection_id = ? AND user_id = ?",
      )
        .bind(outcome, rank, selection.id, user.id)
        .run();
    await set(members[0]!, "selected", null);
    await set(members[2]!, "alternate", 1);
    await set(members[1]!, "alternate", 2);
    await env.DB.prepare("UPDATE selections SET status = 'drawn' WHERE id = ?").bind(selection.id).run();

    const [woman] = await listDrawn(env.DB, selection.id, ALL);
    expect(await remove(selection.id, [woman!.pool_id], members[3]!.id)).toEqual([members[1]!.id]);
    const [second] = await listDrawn(env.DB, selection.id, ALL);
    expect(await remove(selection.id, [second!.pool_id], members[3]!.id)).toEqual([members[2]!.id]);
  });

  it("fills as many seats as it empties, and no more for pressing twice or for an alternate", async () => {
    const { members, selection } = await drawnOf(Array(9).fill("woman"), 3, 3);
    const before = await listDrawn(env.DB, selection.id, ALL);
    const ids = [before[0]!, before[1]!, before[3]!].map(({ pool_id }) => pool_id);
    const results = await Promise.allSettled([
      remove(selection.id, ids, members[0]!.id),
      remove(selection.id, ids, members[0]!.id),
    ]);
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    const after = await listDrawn(env.DB, selection.id, ALL);
    expect(after.filter(({ outcome }) => outcome === "selected")).toHaveLength(3);
    expect(after.filter(({ outcome }) => outcome === "alternate")).toHaveLength(0);
  });

  it("passes over an alternate who has left", async () => {
    const { members, selection } = await drawnOf(Array(3).fill("woman"), 1, 2);
    const [seated, next, last] = await listDrawn(env.DB, selection.id, ALL);
    await env.DB.prepare("DELETE FROM user_roles WHERE user_id = ?").bind(next!.user_id).run();
    expect(await remove(selection.id, [seated!.pool_id], members[0]!.id)).toEqual([last!.user_id]);
  });

  it("tells members the group, the reason and which is them, and never who", async () => {
    const { members, selection } = await drawnOf(["woman"], 1, 0);
    const [woman] = await listDrawn(env.DB, selection.id, ALL);
    await remove(selection.id, [woman!.pool_id], members[0]!.id);
    const seenBy = (userId: string) => listRemovals(env.DB, selection.id, { userId, viewer: "member" });
    const row = { cell: "woman", reason: "Declined", from: "selected", by: null };
    expect(await seenBy(members[0]!.id)).toEqual([{ ...row, you: 1 }]);
    expect(await seenBy("someone-else")).toEqual([{ ...row, you: 0 }]);
  });

  it("touches only the selection it is of", async () => {
    const mine = await drawnOf(["woman", "woman"], 1, 1);
    const theirs = await drawnOf(["man", "man"], 1, 1);
    const [man] = await listDrawn(env.DB, theirs.selection.id, ALL);
    await expect(remove(mine.selection.id, [man!.pool_id], mine.members[0]!.id)).rejects.toThrow();
    expect((await listDrawn(env.DB, theirs.selection.id, ALL))[0]!.outcome).toBe("selected");
  });

  it("keeps a deleted account's place in the counts, naming nobody", async () => {
    const { members, selection } = await drawnOf(["woman", "woman"], 1, 1);
    await env.DB.prepare("UPDATE selections SET created_by = NULL WHERE id = ?").bind(selection.id).run();
    await env.DB.prepare("DELETE FROM users WHERE id IN (?, ?)").bind(members[0]!.id, members[1]!.id).run();
    expect((await countFrozenCells(env.DB, selection.id)).get("woman")).toBe(2);
    expect((await listDrawn(env.DB, selection.id, ALL)).map(({ user_id }) => user_id)).toEqual([null, null]);
  });
});

describe("a member's own place", () => {
  it("is what the whole pool says of them, with another account of theirs counted", async () => {
    const { chapter, members, selection } = await published(["woman", "man"]);
    const [inbox] = members[0]!.email.split("@");
    const again = await seedUser(env.DB, `${inbox}+again@example.com`);
    await env.DB.prepare(
      `INSERT INTO user_roles (id, user_id, chapter_id, role, created_at)
       VALUES ('later', ?, ?, 'member', datetime('now', '+1 day'))`,
    )
      .bind(again.id, chapter.id)
      .run();
    const all = await listCandidates(env.DB, selection);
    for (const user of [...members, again]) {
      expect(await getCandidate(env.DB, selection, user)).toEqual(
        all.find(({ userId }) => userId === user.id),
      );
    }
    expect((await getCandidate(env.DB, selection, again))?.exclusion).toBe("duplicate");
  });

  it("is nowhere for someone the selection isn't of, who can't answer it", async () => {
    const { selection } = await published(["woman"]);
    const other = await seedUser(env.DB, `outsider-${selection.id}@example.com`);
    await seedRole(env.DB, other.id, null, "admin");
    expect(await getCandidate(env.DB, selection, other)).toBeNull();
    await expect(respondToSelection(env.DB, selection.id, other.id, true)).rejects.toThrow("too late");
  });
});

describe("invitations", () => {
  it("reach each member once, and again those whose email failed", async () => {
    const { selection } = await published(["woman", "man", "man"]);
    const some = await claimInvitees(env.DB, selection.id, 2);
    expect(some).toHaveLength(2);
    expect(some[0]!.email).toContain("@");
    const rest = await claimInvitees(env.DB, selection.id, 100);
    expect(rest).toHaveLength(1);
    expect(await countInvited(env.DB, selection)).toEqual({ invited: 3, members: 3 });
    await releaseInvitees(
      env.DB,
      selection.id,
      some.map(({ id }) => id),
    );
    expect((await claimInvitees(env.DB, selection.id, 100)).map(({ id }) => id).sort()).toEqual(
      some.map(({ id }) => id).sort(),
    );
  });

  it("go out only while the selection is open", async () => {
    const { selection } = await published(["woman"]);
    await freezePool(env.DB, selection);
    expect(await claimInvitees(env.DB, selection.id, 100)).toEqual([]);
  });
});

describe("listing selections", () => {
  it("reads only the scopes asked for", async () => {
    const { chapter, members, selection } = await published(["woman"]);
    const national = await createSelection(env.DB, {
      chapterId: null,
      title: "All",
      createdBy: members[0]!.id,
    });
    const listed = async (scope: Parameters<typeof listSelections>[1]) =>
      (await listSelections(env.DB, scope)).map(({ id }) => id);
    expect(await listed({ national: false, chapterIds: [chapter.id] })).toEqual([selection.id]);
    expect(await listed({ national: false, chapterIds: [] })).toEqual([]);
    const everyones = await listed({ national: true, chapterIds: "all" });
    expect(everyones).toEqual(expect.arrayContaining([selection.id, national]));
  });
});
