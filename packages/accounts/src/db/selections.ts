import { emailBlockKey } from "../accounts/blocks";
import { chunks } from "../chunks";
import { seenBy, type Viewer } from "../accounts/visibility";
import { newId } from "../ids";
import { Refusal } from "../refusal";
import { draw, secureRandom, type Random } from "../selections/draw";
import { exclusionOf, sharesProblem, type Exclusion } from "../selections/eligibility";
import { cellOf, featuresNamed, type Facts } from "../selections/features";
import { disclosedColumns, type MemberDisclosure } from "./roles";
import { LINKED_PERSON, listUsersByEmailKey } from "./users";
import type { DisclosedPerson, SelectionRow, UserRow } from "./types";

// Selections (migration 0051 says what each is and the steps it goes through). Every step is a
// conditional write, so two admins pressing one button at once take it once.

/** The titles whose holders are the board (migration 0042). */
const BOARD_TITLES = "('board-chair', 'board-member')";

/** The keys of the features a selection groups by. */
export const featureKeysOf = (selection: Pick<SelectionRow, "features">) =>
  JSON.parse(selection.features) as string[];

/** Whose members a selection is of, by name. */
export const ownerOf = (selection: Pick<SelectionRow, "chapter_name">) =>
  selection.chapter_name ?? "Sortition USA";

/** Each cell's percentage, or null for one that follows its pool's makeup. */
export function sharesOf(selection: Pick<SelectionRow, "shares">): Map<string, number> | null {
  return selection.shares
    ? new Map(Object.entries(JSON.parse(selection.shares) as Record<string, number>))
    : null;
}

export async function getSelection(db: D1Database, id: string): Promise<SelectionRow | null> {
  return db
    .prepare(
      `SELECT selections.*, chapters.display_name AS chapter_name
       FROM selections LEFT JOIN chapters ON chapters.id = selections.chapter_id
       WHERE selections.id = ?`,
    )
    .bind(id)
    .first<SelectionRow>();
}

/** Every selection, newest first, for the caller to keep those its reader may see. */
export async function listSelections(
  db: D1Database,
  scope: { national: boolean; chapterIds: readonly string[] | "all" },
): Promise<SelectionRow[]> {
  const { results } = await db
    .prepare(
      `SELECT selections.*, chapters.display_name AS chapter_name
       FROM selections LEFT JOIN chapters ON chapters.id = selections.chapter_id
       WHERE CASE WHEN selections.chapter_id IS NULL THEN ?1
                  ELSE ?2 IS NULL OR selections.chapter_id IN (SELECT value FROM json_each(?2)) END
       ORDER BY selections.created_at DESC, selections.id`,
    )
    .bind(scope.national ? 1 : 0, scope.chapterIds === "all" ? null : JSON.stringify(scope.chapterIds))
    .all<SelectionRow>();
  return results;
}

export async function createSelection(
  db: D1Database,
  made: { chapterId: string | null; title: string; createdBy: string },
): Promise<string> {
  const id = newId();
  await db
    .prepare("INSERT INTO selections (id, chapter_id, title, created_by) VALUES (?, ?, ?, ?)")
    .bind(id, made.chapterId, made.title, made.createdBy)
    .run();
  return id;
}

/** What a draft's form sets. */
const DRAFT_COLUMNS = [
  "title",
  "description",
  "seats",
  "alternates",
  "features",
  "shares",
  "participation",
  "min_age",
  "min_days_member",
  "residences",
  "exclude_board",
  "confirmed_email_only",
] as const;
export type SelectionDraft = Pick<SelectionRow, (typeof DRAFT_COLUMNS)[number]>;

function changedOr(refusal: string, result: D1Result): void {
  if (result.meta.changes === 0) throw new Refusal(refusal);
}
const PAST_DRAFT = "This selection is published, and can't be changed.";

export async function updateDraft(db: D1Database, id: string, draft: SelectionDraft): Promise<void> {
  const result = await db
    .prepare(
      `UPDATE selections SET ${DRAFT_COLUMNS.map((column) => `${column} = ?`).join(", ")}
       WHERE id = ? AND status = 'draft'`,
    )
    .bind(...DRAFT_COLUMNS.map((column) => draft[column]), id)
    .run();
  changedOr(PAST_DRAFT, result);
}

export async function deleteDraft(db: D1Database, id: string): Promise<void> {
  changedOr(
    PAST_DRAFT,
    await db.prepare("DELETE FROM selections WHERE id = ? AND status = 'draft'").bind(id).run(),
  );
}

export async function publishSelection(db: D1Database, id: string): Promise<void> {
  const result = await db
    .prepare(
      "UPDATE selections SET status = 'published', published_at = datetime('now') WHERE id = ? AND status = 'draft'",
    )
    .bind(id)
    .run();
  changedOr("This selection is already published.", result);
}

/** Sets the percentages, which stay open until the pool they are for is frozen and shown with them. */
export async function setShares(db: D1Database, id: string, shares: string): Promise<void> {
  const result = await db
    .prepare("UPDATE selections SET shares = ? WHERE id = ? AND status = 'published' AND shares IS NOT NULL")
    .bind(shares, id)
    .run();
  changedOr("The pool is frozen, and its percentages can't be changed.", result);
}

export async function cancelSelection(db: D1Database, id: string, reason: string): Promise<void> {
  const result = await db
    .prepare(
      `UPDATE selections SET status = 'cancelled', cancelled_at = datetime('now'), cancel_reason = ?
       WHERE id = ? AND status IN ('published', 'frozen', 'drawn')`,
    )
    .bind(reason, id)
    .run();
  changedOr("This selection can't be cancelled.", result);
}

/**
 * Records whether someone wants to take part, replacing what they said before. Only of someone the
 * selection is for: a global admin may see one that isn't.
 */
export async function respondToSelection(
  db: D1Database,
  id: string,
  userId: string,
  takingPart: boolean,
): Promise<void> {
  const result = await db
    .prepare(
      `INSERT INTO selection_responses (selection_id, user_id, taking_part)
       SELECT id, ?2, ?3 FROM selections WHERE id = ?1 AND status = 'published'
         AND EXISTS (SELECT 1 FROM user_roles
                     WHERE user_id = ?2 AND user_roles.chapter_id IS selections.chapter_id)
       ON CONFLICT DO UPDATE SET taking_part = excluded.taking_part, responded_at = datetime('now')`,
    )
    .bind(id, userId, takingPart ? 1 : 0)
    .run();
  changedOr("It's too late to change this.", result);
}

/** A member a selection could draw, and what keeps them out of its pool, if anything. */
export interface Candidate {
  userId: string;
  cell: string;
  takingPart: 0 | 1 | null;
  exclusion: Exclusion | null;
}

interface CandidateRow extends Facts {
  user_id: string;
  email: string;
  email_verified: 0 | 1;
  days_member: number;
  on_board: 0 | 1;
  taking_part: 0 | 1 | null;
}

/**
 * Everyone the selection is for, a chapter's people or every national member, each with the cell
 * they fall in and whether they're in the pool as things stand. Only answers confirmed as being
 * for this are read. Two accounts of one inbox (emailBlockKey) are one person: on the board by
 * either, out of it by saying no with either, unless the other said yes, and in the pool once, by
 * the account that has been a member longest.
 */
export function listCandidates(db: D1Database, selection: SelectionRow): Promise<Candidate[]> {
  return candidates(db, selection, null);
}

/** One person's place in it, or null if the selection isn't for them. */
export async function getCandidate(
  db: D1Database,
  selection: SelectionRow,
  user: Pick<UserRow, "id" | "email">,
): Promise<Candidate | null> {
  // Every account of their inbox, since which of them is in the pool depends on them all.
  const accounts = await listUsersByEmailKey(db, emailBlockKey(user.email));
  const placed = await candidates(
    db,
    selection,
    accounts.map(({ id }) => id),
  );
  return placed.find(({ userId }) => userId === user.id) ?? null;
}

async function candidates(
  db: D1Database,
  selection: SelectionRow,
  userIds: readonly string[] | null,
): Promise<Candidate[]> {
  // The `+` keeps the few accounts asked for from being found by walking every member.
  const whose = userIds
    ? "+user_roles.chapter_id IS ?2 AND user_roles.user_id IN (SELECT value FROM json_each(?3))"
    : "user_roles.chapter_id IS ?2";
  const { results } = await db
    .prepare(
      `SELECT users.id AS user_id, users.email, users.email_verified,
              CAST(julianday('now') - julianday(MIN(user_roles.created_at)) AS INTEGER) AS days_member,
              EXISTS (SELECT 1 FROM user_titles
                      WHERE user_titles.user_id = users.id AND title_id IN ${BOARD_TITLES}) AS on_board,
              responses.taking_part,
              about.gender_choice, about.races, about.political_choice, about.birth_year, about.state_code
       FROM user_roles
       JOIN users ON users.id = user_roles.user_id
       LEFT JOIN selection_responses AS responses
         ON responses.user_id = users.id AND responses.selection_id = ?1
       LEFT JOIN member_surveys AS about ON about.user_id = users.id AND about.confirmed_at IS NOT NULL
       WHERE ${whose}
       GROUP BY users.id
       ORDER BY MIN(user_roles.created_at), users.id`,
    )
    .bind(selection.id, selection.chapter_id, ...(userIds ? [JSON.stringify(userIds)] : []))
    .all<CandidateRow>();

  const features = featuresNamed(featureKeysOf(selection));
  const year = new Date().getUTCFullYear();
  const inboxesWhere = (holds: (row: CandidateRow) => boolean) =>
    new Set(results.filter(holds).map(({ email }) => emailBlockKey(email)));
  const onBoard = inboxesWhere((row) => row.on_board === 1);
  const declined = inboxesWhere((row) => row.taking_part === 0);
  const inboxes = new Set<string>();
  return results.map((row) => {
    const inbox = emailBlockKey(row.email);
    const person = {
      ...row,
      on_board: onBoard.has(inbox) ? (1 as const) : (0 as const),
      taking_part: row.taking_part ?? (declined.has(inbox) ? (0 as const) : null),
    };
    let exclusion = exclusionOf(person, selection, year);
    if (!exclusion && inboxes.has(inbox)) exclusion = "duplicate";
    if (!exclusion) inboxes.add(inbox);
    return {
      userId: row.user_id,
      cell: cellOf(features, row, `${selection.id}:${row.user_id}`, year),
      takingPart: row.taking_part,
      exclusion,
    };
  });
}

/** How many of `people` are in each cell. */
export function countCells(people: readonly { cell: string }[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { cell } of people) counts.set(cell, (counts.get(cell) ?? 0) + 1);
  return counts;
}

/** Rows to a statement (../chunks.ts). */
const ROWS_PER_STATEMENT = 5000;

/** Copies the pool as it stands, which nothing changes after. */
export async function freezePool(db: D1Database, selection: SelectionRow): Promise<void> {
  if (selection.status !== "published") throw new Refusal("The pool is already frozen.");
  const pool = (await listCandidates(db, selection)).filter(({ exclusion }) => !exclusion);
  if (pool.length === 0) throw new Refusal("Nobody is in the pool yet.");
  const shares = sharesOf(selection);
  const problem = shares && sharesProblem(shares.values());
  if (problem) throw new Refusal(problem);
  if (shares && !pool.some(({ cell }) => shares.get(cell))) {
    throw new Refusal("Nobody in the pool is in a group with a percentage.");
  }
  // The copy is made only while the selection is still published, in one transaction with the step
  // that ends that, and as `selection` was read: percentages saved since would not be these. Someone
  // who has said no since was told they're out, so they are.
  const rows = pool.map(({ userId, cell }) => ({ id: newId(), userId, cell }));
  const results = await db.batch([
    ...chunks(rows, ROWS_PER_STATEMENT).map((chunk) =>
      db
        .prepare(
          `INSERT INTO selection_pool (id, selection_id, user_id, cell)
           SELECT value ->> 'id', ?1, value ->> 'userId', value ->> 'cell' FROM json_each(?2)
           WHERE EXISTS (SELECT 1 FROM selections WHERE id = ?1 AND status = 'published' AND shares IS ?3)
             AND EXISTS (SELECT 1 FROM users WHERE id = value ->> 'userId')
             AND NOT EXISTS (SELECT 1 FROM selection_responses
                             WHERE selection_id = ?1 AND user_id = value ->> 'userId' AND taking_part = 0)`,
        )
        .bind(selection.id, JSON.stringify(chunk), selection.shares),
    ),
    db
      .prepare(
        `UPDATE selections SET status = 'frozen', frozen_at = datetime('now')
         WHERE id = ? AND status = 'published' AND shares IS ?`,
      )
      .bind(selection.id, selection.shares),
  ]);
  changedOr("This selection changed while its pool was being frozen. Try again.", results.at(-1)!);
}

/** How many of the frozen pool are in each cell. */
export async function countFrozenCells(db: D1Database, selectionId: string): Promise<Map<string, number>> {
  const { results } = await db
    .prepare("SELECT cell, COUNT(*) AS n FROM selection_pool WHERE selection_id = ? GROUP BY cell")
    .bind(selectionId)
    .all<{ cell: string; n: number }>();
  return new Map(results.map(({ cell, n }) => [cell, n]));
}

/**
 * Draws the seats and alternates, once, from the frozen pool. Someone who has left since it was
 * frozen still counts toward its makeup, and can't be drawn. Answers the accounts given seats.
 */
export async function drawSelection(
  db: D1Database,
  selection: SelectionRow,
  random: Random = secureRandom,
): Promise<string[]> {
  if (selection.status !== "frozen") throw new Refusal("Only a frozen pool can be drawn from, once.");
  const [counts, { results: pool }] = await Promise.all([
    countFrozenCells(db, selection.id),
    db
      .prepare(
        `SELECT id, user_id, cell FROM selection_pool
         WHERE selection_id = ?1
           AND user_id IN (SELECT user_id FROM user_roles WHERE user_roles.chapter_id IS ?2)`,
      )
      .bind(selection.id, selection.chapter_id)
      .all<{ id: string; user_id: string; cell: string }>(),
  ]);
  const shares = sharesOf(selection) ?? counts;
  const { selected, alternates } = draw(
    pool,
    { seats: selection.seats, alternates: selection.alternates, shares },
    random,
  );
  const rows = [
    ...selected.map(({ id }) => ({ id, outcome: "selected", rank: null as number | null })),
    ...alternates.map(({ id }, i) => ({ id, outcome: "alternate", rank: i + 1 })),
  ];
  const results = await db.batch([
    ...chunks(rows, ROWS_PER_STATEMENT).map((chunk) =>
      db
        .prepare(
          `UPDATE selection_pool SET outcome = drawn.value ->> 'outcome', alternate_rank = drawn.value ->> 'rank'
           FROM json_each(?2) AS drawn
           WHERE selection_pool.id = drawn.value ->> 'id' AND selection_pool.selection_id = ?1
             AND EXISTS (SELECT 1 FROM selections WHERE id = ?1 AND status = 'frozen')`,
        )
        .bind(selection.id, JSON.stringify(chunk)),
    ),
    db
      .prepare(
        "UPDATE selections SET status = 'drawn', drawn_at = datetime('now') WHERE id = ? AND status = 'frozen'",
      )
      .bind(selection.id),
  ]);
  changedOr("This selection has already been drawn.", results.at(-1)!);
  return selected.map(({ user_id }) => user_id);
}

/**
 * Removes selected members and alternates, and gives each seat left empty to an alternate: the
 * first in line from the same cell, or, once every seat that can be is filled that way, the first
 * from any. An alternate who has left since is passed over. Answers the accounts given seats.
 */
export async function removeSelected(
  db: D1Database,
  selectionId: string,
  removal: { poolIds: readonly string[]; reason: string; removedBy: string },
): Promise<string[]> {
  const ids = JSON.stringify(removal.poolIds);
  const fill = (poolId: string, sameCell: boolean) =>
    db
      .prepare(
        `UPDATE selection_pool SET outcome = 'selected', replaces = ?2
         WHERE id = (SELECT standby.id FROM selection_pool AS standby
                     JOIN selection_pool AS vacated ON vacated.id = ?2
                     WHERE standby.selection_id = ?1 AND standby.outcome = 'alternate'
                       AND standby.user_id IN (
                         SELECT user_id FROM user_roles
                         WHERE chapter_id IS (SELECT chapter_id FROM selections WHERE id = ?1))
                       ${sameCell ? "AND standby.cell = vacated.cell" : ""}
                     ORDER BY standby.alternate_rank LIMIT 1)
           AND EXISTS (SELECT 1 FROM selection_pool
                       WHERE id = ?2 AND selection_id = ?1 AND removed_from = 'selected')
           AND NOT EXISTS (SELECT 1 FROM selection_pool WHERE replaces = ?2)
         RETURNING user_id`,
      )
      .bind(selectionId, poolId);
  const [removed, ...filled] = await db.batch<{ user_id: string }>([
    db
      .prepare(
        `UPDATE selection_pool
         SET removed_from = outcome, outcome = 'removed', removed_reason = ?3, removed_by = ?4,
             removed_at = datetime('now')
         WHERE selection_id = ?1 AND id IN (SELECT value FROM json_each(?2))
           AND outcome IN ('selected', 'alternate')
           AND EXISTS (SELECT 1 FROM selections WHERE id = ?1 AND status = 'drawn')`,
      )
      .bind(selectionId, ids, removal.reason, removal.removedBy),
    ...removal.poolIds.map((id) => fill(id, true)),
    ...removal.poolIds.map((id) => fill(id, false)),
  ]);
  changedOr("Choose who to remove.", removed!);
  return filled.flatMap(({ results }) => results.map(({ user_id }) => user_id));
}

/** Someone drawn, as the admins who may see names are shown them. */
export interface DrawnPerson extends DisclosedPerson {
  pool_id: string;
  user_id: string | null;
  outcome: "selected" | "alternate";
  alternate_rank: number | null;
}

/** Who holds a seat, then the alternates in line. */
export async function listDrawn(
  db: D1Database,
  selectionId: string,
  opts: MemberDisclosure,
): Promise<DrawnPerson[]> {
  const { results } = await db
    .prepare(
      `SELECT selection_pool.id AS pool_id, selection_pool.user_id, outcome, alternate_rank,
              COALESCE(users.display_name, '') AS display_name, people.name AS person_name,
              users.photo_key AS photo_key, ${disclosedColumns(opts)}
       FROM selection_pool LEFT JOIN users ON users.id = selection_pool.user_id ${LINKED_PERSON}
       WHERE selection_id = ? AND outcome IN ('selected', 'alternate')
       ORDER BY outcome = 'alternate', CASE outcome WHEN 'alternate' THEN alternate_rank END,
                users.display_name, selection_pool.id`,
    )
    .bind(selectionId)
    .all<DrawnPerson>();
  return results;
}

/** Someone an admin removed, as members are told: their cell, and never who they are. */
export interface Removal {
  cell: string;
  reason: string;
  from: "selected" | "alternate";
  /** The admin, by the name they let `viewer` see; null for none. */
  by: string | null;
  /** Whether it is the reader. */
  you: 0 | 1;
}

export async function listRemovals(
  db: D1Database,
  selectionId: string,
  reader: { userId: string; viewer: Viewer },
): Promise<Removal[]> {
  const { results } = await db
    .prepare(
      `SELECT cell, removed_reason AS reason, removed_from AS "from",
              CASE WHEN ${seenBy(reader.viewer, "handle_visibility")} THEN NULLIF(trim(users.display_name), '') END AS by,
              selection_pool.user_id IS ?2 AS you
       FROM selection_pool LEFT JOIN users ON users.id = removed_by
       WHERE selection_id = ?1 AND outcome = 'removed'
       ORDER BY removed_at, selection_pool.cell, selection_pool.id`,
    )
    .bind(selectionId, reader.userId)
    .all<Removal>();
  return results;
}

/** The reader's own place in a frozen pool, or null if they aren't in it. */
export async function getPoolEntry(
  db: D1Database,
  selectionId: string,
  userId: string,
): Promise<{ cell: string; outcome: "selected" | "alternate" | "removed" | null } | null> {
  return db
    .prepare("SELECT cell, outcome FROM selection_pool WHERE selection_id = ? AND user_id = ?")
    .bind(selectionId, userId)
    .first();
}

/** How many of those the selection is for were emailed an invitation, and how many there are. */
export async function countInvited(
  db: D1Database,
  selection: Pick<SelectionRow, "id" | "chapter_id">,
): Promise<{ invited: number; members: number }> {
  const row = await db
    .prepare(
      `SELECT COUNT(DISTINCT user_roles.user_id) AS members,
              COUNT(DISTINCT selection_invites.user_id) AS invited
       FROM user_roles
       LEFT JOIN selection_invites
         ON selection_invites.user_id = user_roles.user_id AND selection_invites.selection_id = ?1
       WHERE user_roles.chapter_id IS ?2`,
    )
    .bind(selection.id, selection.chapter_id)
    .first<{ invited: number; members: number }>();
  return row!;
}

/** Marks up to `limit` members not yet invited as invited, for the caller to email; see migration 0051. */
export async function claimInvitees(
  db: D1Database,
  selectionId: string,
  limit: number,
): Promise<{ id: string; email: string }[]> {
  const { results } = await db
    .prepare(
      `INSERT INTO selection_invites (selection_id, user_id)
       SELECT DISTINCT selections.id, user_roles.user_id
       FROM selections JOIN user_roles ON user_roles.chapter_id IS selections.chapter_id
       WHERE selections.id = ?1 AND selections.status = 'published'
         AND NOT EXISTS (SELECT 1 FROM selection_invites
                         WHERE selection_id = ?1 AND user_id = user_roles.user_id)
       LIMIT ?2
       ON CONFLICT DO NOTHING
       RETURNING user_id AS id, (SELECT email FROM users WHERE users.id = user_id) AS email`,
    )
    .bind(selectionId, limit)
    .all<{ id: string; email: string }>();
  return results;
}

/** Takes back claimInvitees' marks, for emails that weren't sent. */
export async function releaseInvitees(
  db: D1Database,
  selectionId: string,
  userIds: readonly string[],
): Promise<void> {
  await db
    .prepare(
      "DELETE FROM selection_invites WHERE selection_id = ? AND user_id IN (SELECT value FROM json_each(?))",
    )
    .bind(selectionId, JSON.stringify(userIds))
    .run();
}

/** The addresses of these accounts, however many. */
export async function listEmails(db: D1Database, userIds: readonly string[]): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT email FROM users WHERE id IN (SELECT value FROM json_each(?))")
    .bind(JSON.stringify(userIds))
    .all<{ email: string }>();
  return results.map(({ email }) => email);
}
