import { newId } from "../ids";
import { getUserById, LINKED_PERSON, shortPublicName } from "./users";
import { isEmailBlocked, standingBlockOn } from "./revocations";
import { BlockedEmailError, emailBlockKey } from "../accounts/blocks";
import { CHAPTER_ADMIN_ROLES } from "../rbac/authorize";
import { seenBy, visiblePerson, type Viewer, type VisiblePerson } from "../accounts/visibility";
import type { DisclosedColumns, DisclosedPerson, Role, UserRoleRow, UserRow } from "./types";

/** CHAPTER_ADMIN_ROLES as an SQL list, for `role IN ${ADMIN_ROLES}`. */
const ADMIN_ROLES = `(${CHAPTER_ADMIN_ROLES.map((role) => `'${role}'`).join(", ")})`;

export async function getUserRoles(db: D1Database, userId: string): Promise<UserRoleRow[]> {
  const { results } = await db
    .prepare("SELECT * FROM user_roles WHERE user_id = ?")
    .bind(userId)
    .all<UserRoleRow>();
  return results;
}

/** How many people a chapter has: everyone holding any role in it. */
export async function countChapterMembers(db: D1Database, chapterId: string): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(DISTINCT user_id) AS members FROM user_roles WHERE chapter_id = ?")
    .bind(chapterId)
    .first<{ members: number }>();
  return row?.members ?? 0;
}

/**
 * Everyone holding any role in a chapter, one row per person.
 *
 * DISTINCT because a role grant is per role: someone who is both an admin and
 * a member would otherwise appear twice in the roster on a chapter's page
 * that reads this. Each carries only what they let `viewer` see, and they are
 * sorted by that too, named people first, so a hidden name can't be read
 * from where it falls.
 */
export async function listChapterMembers(
  db: D1Database,
  chapterId: string,
  viewer: Viewer,
): Promise<ShownPerson[]> {
  const { results } = await db
    .prepare(
      `SELECT id, display_name, person_name, photo_key, photo_hidden
       FROM (SELECT DISTINCT users.id AS id, ${visiblePerson(viewer)}
             FROM users
             JOIN user_roles ON user_roles.user_id = users.id
             ${LINKED_PERSON}
             WHERE user_roles.chapter_id = ?)
       ORDER BY COALESCE(NULLIF(trim(display_name), ''), person_name) IS NULL,
                COALESCE(NULLIF(trim(display_name), ''), person_name), id`,
    )
    .bind(chapterId)
    .all<ShownPerson>();
  return results;
}

/** One of a chapter's people as its page shows them to others. */
export type ShownPerson = VisiblePerson & { id: string };

/**
 * Whether a user holds any role in a chapter.
 *
 * The chapter id is the caller's authorized one, never a form field, so this
 * answers "is this one of this chapter's people" and not "does this id exist".
 */
export async function isChapterMember(db: D1Database, chapterId: string, userId: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT 1 as present FROM user_roles WHERE chapter_id = ? AND user_id = ? LIMIT 1")
    .bind(chapterId, userId)
    .first();
  return row !== null;
}

/** Who holds a global role other than membership — the global admins, or the librarians — with what `opts` lets the reader see of each. */
export async function listGlobalRoleHolders(
  db: D1Database,
  role: "admin" | "librarian",
  opts: MemberDisclosure,
): Promise<(UserRoleRow & DisclosedPerson)[]> {
  const { results } = await db
    .prepare(
      `SELECT user_roles.*, users.display_name as display_name, people.name as person_name,
              users.photo_key as photo_key, ${disclosedColumns(opts)}
       FROM user_roles
       JOIN users ON users.id = user_roles.user_id
       ${LINKED_PERSON}
       WHERE user_roles.chapter_id IS NULL AND user_roles.role = ?
       ORDER BY ${opts.withEmails ? "users.email" : "users.display_name, users.id"}`,
    )
    .bind(role)
    .all<UserRoleRow & DisclosedPerson>();
  return results;
}

/**
 * Grants a role, doing nothing if it is already held, and says what a
 * chapter grant did (ChapterGrant) — the news its admins are sent
 * (../accounts/chapterNotice.ts).
 *
 * Throws BlockedEmailError for an address whose membership was revoked.
 *
 * Every other grant — any chapter role, or global admin — also makes its
 * holder a national member, a global `member` grant, in the same batch:
 * everyone who holds a role is a national member, always. grantStatements
 * below is the app's only SQL that grants a role, with nationalGrantStatements,
 * which grants national membership alone, in bulk, under the same block — so
 * there is no way to grant a role that skips either. Revoking a role leaves the national grant:
 * leaving a chapter, or the global admins, isn't leaving Sortition USA.
 */
export async function grantRole(
  db: D1Database,
  userId: string,
  chapterId: string | null,
  role: Role,
  grantedBy: string | null,
): Promise<{ chapterGrant: ChapterGrant | null }> {
  // Refused for an address whose membership was revoked, here rather than at
  // each caller, because every way into a chapter or Sortition USA comes
  // through this function: a sign-up, an approval, an admin granting by email.
  // The block is a condition of the insert itself, not a read before it, so a
  // revocation landing between the two can't be slipped past.
  const user = await getUserById(db, userId);
  const key = user ? emailBlockKey(user.email) : null;
  const batch = grantBatch(db, { userId, chapterId, role, grantedBy }, key);
  const results = await db.batch(batch.statements);
  // Nothing written is either every grant already held or the block; only
  // then is it worth asking which.
  if (key && batch.grants(results).every((r) => r.meta.changes === 0) && (await isEmailBlocked(db, key))) {
    throw new BlockedEmailError();
  }
  if (role === "chair" && chapterId) await chairPublicNameStatement(db, userId, chapterId).run();
  return { chapterGrant: batch.chapterGrant(results) };
}

/**
 * What a chapter grant did, when it wrote a row: made someone one of the
 * chapter's people who held no role there (`new-member`), or gave one of
 * them another role beside theirs (`new-role`). Nothing written is null.
 */
export type ChapterGrant = "new-member" | "new-role";

/**
 * grantStatements, led for a chapter grant by a read of whether the person
 * held any role there: asked in the same batch, so two grants at once can't
 * both find them new to the chapter. The results are read back through
 * `grants` and `chapterGrant`, which alone know where each statement sits;
 * a caller may append statements of its own after them.
 */
export function grantBatch(
  db: D1Database,
  grant: Grant,
  blockKey: string | null,
  onlyIf?: { sql: string; binds: unknown[] },
): {
  statements: D1PreparedStatement[];
  grants: (results: D1Result[]) => D1Result[];
  chapterGrant: (results: D1Result[]) => ChapterGrant | null;
} {
  const grants = grantStatements(db, grant, blockKey, onlyIf);
  if (!grant.chapterId) {
    return {
      statements: grants,
      grants: (results) => results.slice(0, grants.length),
      chapterGrant: () => null,
    };
  }
  const held = db
    .prepare("SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = ? AND chapter_id = ?) AS held")
    .bind(grant.userId, grant.chapterId);
  return {
    statements: [held, ...grants],
    grants: (results) => results.slice(1, 1 + grants.length),
    // grantStatements writes the chapter grant first.
    chapterGrant: (results) =>
      results[1]!.meta.changes === 0
        ? null
        : (results[0]!.results[0] as { held: number }).held === 0
          ? "new-member"
          : "new-role",
  };
}

export interface Grant {
  userId: string;
  chapterId: string | null;
  role: Role;
  grantedBy: string | null;
}

/**
 * grantRole's writes, for a caller that needs them in a batch of its own:
 * the grant, and with any but the national grant itself, the national one.
 * Each is skipped for an address blocked under `blockKey`, and for one already
 * held, and — given `onlyIf`, a condition on the database — unless it holds.
 */
export function grantStatements(
  db: D1Database,
  grant: Grant,
  blockKey: string | null,
  onlyIf: { sql: string; binds: unknown[] } = { sql: "1", binds: [] },
): D1PreparedStatement[] {
  // ON CONFLICT with no target covers both partial unique indexes, so an
  // already-held grant is skipped by the database rather than by a read that
  // a concurrent grant could slip past. It answers only uniqueness: a bad
  // role or a missing user still fails.
  const insert = (scope: string | null, role: Role) =>
    db
      .prepare(
        `INSERT INTO user_roles (id, user_id, chapter_id, role, granted_by)
         SELECT ?, ?, ?, ?, ?
         WHERE NOT ${standingBlockOn("?")}
           AND (${onlyIf.sql})
         ON CONFLICT DO NOTHING`,
      )
      .bind(newId(), grant.userId, scope, role, grant.grantedBy, blockKey, ...onlyIf.binds);
  const own = insert(grant.chapterId, grant.role);
  // grantBatch reads a chapter grant's result as the first of these.
  return grant.chapterId || grant.role !== "member" ? [own, insert(null, "member")] : [own];
}

/** A national grant to make in bulk: whose, with what id if it is new, and dated when, or now for null. */
export interface NationalGrant {
  email: string;
  emailKey: string;
  grantId: string;
  since: string | null;
}

/**
 * National membership for each account `grants` names by address, in two
 * statements for one batch: the grant, made under the block as
 * grantStatements makes one, and dated `since`; then the date of a grant
 * already held moved back to `since` if that is earlier, as migration 0020
 * dated chapter members by their first grant. Only ever earlier.
 */
export function nationalGrantStatements(
  db: D1Database,
  grants: readonly NationalGrant[],
  grantedBy: string,
): [grant: D1PreparedStatement, backdate: D1PreparedStatement] {
  const json = JSON.stringify(grants);
  const granted = `SELECT users.id AS user_id, json_extract(value, '$.grantId') AS grant_id,
                          json_extract(value, '$.emailKey') AS block_key, json_extract(value, '$.since') AS since
                   FROM json_each(?1) JOIN users ON users.email = json_extract(value, '$.email')`;
  return [
    db
      .prepare(
        `INSERT INTO user_roles (id, user_id, chapter_id, role, granted_by, created_at)
         SELECT grant_id, user_id, NULL, 'member', ?2, COALESCE(since, datetime('now'))
         FROM (${granted}) AS granted
         WHERE NOT ${standingBlockOn("granted.block_key")}
         ON CONFLICT DO NOTHING`,
      )
      .bind(json, grantedBy),
    db
      .prepare(
        `UPDATE user_roles SET created_at = granted.since
         FROM (${granted}) AS granted
         WHERE user_roles.user_id = granted.user_id AND user_roles.chapter_id IS NULL
           AND user_roles.role = 'member' AND granted.since < user_roles.created_at`,
      )
      .bind(json),
  ];
}

export async function revokeRole(
  db: D1Database,
  userId: string,
  chapterId: string | null,
  role: Role,
): Promise<void> {
  await db
    .prepare(
      chapterId
        ? "DELETE FROM user_roles WHERE user_id = ? AND chapter_id = ? AND role = ?"
        : "DELETE FROM user_roles WHERE user_id = ? AND chapter_id IS NULL AND role = ?",
    )
    .bind(...(chapterId ? [userId, chapterId, role] : [userId, role]))
    .run();
}

/** `text` escaped for a LIKE pattern written with `ESCAPE '\\'`, so `%`, `_` and `\\` match themselves. */
function likeLiteral(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** One of a member list's people: the address and first and last names null unless the caller asked for them — see listNationalMembers. */
export interface NationalMember extends DisclosedPerson {
  user_id: string;
  /** When their national grant was made: when they joined Sortition USA. */
  joined_at: string;
}

/** The most rows a member list shows at once; a search narrows it. */
export const MEMBER_PAGE_SIZE = 100;

/**
 * A page of national members, most recently joined first, optionally
 * narrowed by a search, and whether there are more than the page holds.
 *
 * `withEmails` is the caller's `global.members.emails.view` answer, and it
 * governs the search as well as the column: matching on addresses the reader
 * may not see would tell them whose address it is, one guess at a time. So
 * without it the address is neither returned nor searched. `withNames`, their
 * `global.members.names.view`, governs the first and last names the same way.
 */
export async function listNationalMembers(
  db: D1Database,
  opts: MemberDisclosure & { search: string } & MemberFilters,
): Promise<{ members: NationalMember[]; more: boolean }> {
  const search = memberSearch({ ...opts, viewer: "admin" });
  const filters = memberFilters(opts);

  // Every interpolated fragment is chosen from literals, never from input.
  // One row past the page, to know whether there is more without counting.
  const { results } = await db
    .prepare(
      `SELECT users.id AS user_id, users.display_name AS display_name, people.name AS person_name,
              users.photo_key AS photo_key,
              ${disclosedColumns(opts)},
              user_roles.created_at AS joined_at
       FROM user_roles
       JOIN users ON users.id = user_roles.user_id
       ${LINKED_PERSON}
       WHERE user_roles.chapter_id IS NULL AND user_roles.role = 'member' ${search.sql} ${filters.sql}
       ORDER BY user_roles.created_at DESC, user_roles.user_id
       LIMIT ?`,
    )
    .bind(...search.binds, ...filters.binds, MEMBER_PAGE_SIZE + 1)
    .all<NationalMember>();
  return pageOf(results, MEMBER_PAGE_SIZE);
}

/**
 * Each narrows the list to the members it names, and together they mean _and_: a role in a
 * chapter is a role in that chapter. A chapter or team id that names nothing matches nobody.
 */
export interface MemberFilters {
  role?: MemberRoleFilter | null;
  chapterId?: string | null;
  teamId?: string | null;
}

/** The `AND ...` narrowing a member list to `filters`, and its binds; the SQL is all literals. */
function memberFilters(filters: MemberFilters): { sql: string; binds: string[] } {
  const clauses: string[] = [];
  const binds: string[] = [];
  const inChapter = filters.chapterId ? " AND held.chapter_id = ?" : "";
  const globalRole =
    filters.role === "global-admin" ? "admin" : filters.role === "librarian" ? "librarian" : null;
  if (globalRole) {
    clauses.push(
      `EXISTS (SELECT 1 FROM user_roles held
               WHERE held.user_id = users.id AND held.chapter_id IS NULL AND held.role = ?)`,
    );
    binds.push(globalRole);
  } else if (filters.role) {
    clauses.push(
      `EXISTS (SELECT 1 FROM user_roles held
               WHERE held.user_id = users.id AND held.chapter_id IS NOT NULL AND held.role = ?${inChapter})`,
    );
    binds.push(filters.role, ...(filters.chapterId ? [filters.chapterId] : []));
  }
  // A chapter alone is anyone holding a role there; with a role, the role's clause said where.
  if (filters.chapterId && (!filters.role || globalRole)) {
    clauses.push(`EXISTS (SELECT 1 FROM user_roles held WHERE held.user_id = users.id${inChapter})`);
    binds.push(filters.chapterId);
  }
  // On a team is volunteering for it, chairing a chapter for the Chapters team, or holding one of
  // its roles; an offer isn't any of them yet.
  if (filters.teamId) {
    clauses.push(
      `(EXISTS (SELECT 1 FROM team_volunteers volunteered
                WHERE volunteered.user_id = users.id AND volunteered.team_id = ?)
        OR EXISTS (SELECT 1 FROM user_team_roles held JOIN team_roles ON team_roles.id = held.role_id
                   WHERE held.user_id = users.id AND team_roles.team_id = ? AND held.assigned_at IS NOT NULL))`,
    );
    binds.push(filters.teamId, filters.teamId);
  }
  return { sql: clauses.map((clause) => `AND ${clause}`).join(" "), binds };
}

/** The global admin's people, counted: the head of its people page. */
export interface PeopleCounts {
  /** National members: everyone who has joined Sortition USA. */
  members: number;
  /** Members holding a role in at least one chapter. */
  inChapters: number;
  /** Members on at least one team, a chapter's chairs among them. */
  volunteers: number;
  globalAdmins: number;
  /** Addresses blocked by a revoked membership and not yet unblocked. */
  blocked: number;
}

export async function countPeople(db: D1Database): Promise<PeopleCounts> {
  const row = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM user_roles WHERE chapter_id IS NULL AND role = 'member') AS members,
         (SELECT COUNT(*) FROM user_roles national
            WHERE national.chapter_id IS NULL AND national.role = 'member'
              AND EXISTS (SELECT 1 FROM user_roles held
                          WHERE held.user_id = national.user_id AND held.chapter_id IS NOT NULL)) AS inChapters,
         (SELECT COUNT(*) FROM user_roles national
            WHERE national.chapter_id IS NULL AND national.role = 'member'
              AND EXISTS (SELECT 1 FROM team_volunteers WHERE team_volunteers.user_id = national.user_id)) AS volunteers,
         (SELECT COUNT(*) FROM user_roles WHERE chapter_id IS NULL AND role = 'admin') AS globalAdmins,
         (SELECT COUNT(*) FROM membership_revocations WHERE lifted_at IS NULL) AS blocked`,
    )
    .first<PeopleCounts>();
  return row ?? { members: 0, inChapters: 0, volunteers: 0, globalAdmins: 0, blocked: 0 };
}

/**
 * What a member list may disclose beyond the public names: the address, with
 * `*.emails.view`, and the first and last name given, with `*.names.view`.
 */
export interface MemberDisclosure {
  withEmails: boolean;
  withNames: boolean;
}

/** DisclosedColumns' SELECT list, each column itself or NULL as `opts` allows; all literals. */
export function disclosedColumns(opts: MemberDisclosure): string {
  return [
    `${opts.withEmails ? "users.email" : "NULL"} AS email`,
    `${opts.withNames ? "users.first_name" : "NULL"} AS first_name`,
    `${opts.withNames ? "users.last_name" : "NULL"} AS last_name`,
  ].join(", ");
}

/**
 * The `AND (...)` narrowing a member list to a search, and its binds. The
 * address is matched only `withEmails`, and the first and last names only
 * `withNames`: matching on what the reader may not see would tell them
 * whose it is, one guess at a time. So are the public names, where the person
 * hides them from `viewer`. The first and last names are matched together too,
 * either way round, so "Jane Smith" and "Smith Jane" both find her.
 */
function memberSearch(opts: MemberDisclosure & { search: string; viewer: Viewer }): {
  sql: string;
  binds: string[];
} {
  const search = opts.search.trim();
  const named = seenBy(opts.viewer, "handle_visibility");
  const columns = !search
    ? []
    : [
        `CASE WHEN ${named} THEN users.display_name END`,
        `CASE WHEN ${named} THEN people.name END`,
        ...(opts.withEmails ? ["users.email"] : []),
        ...(opts.withNames
          ? ["(users.first_name || ' ' || users.last_name)", "(users.last_name || ' ' || users.first_name)"]
          : []),
      ];
  return {
    sql: columns.length
      ? `AND (${columns.map((column) => `${column} LIKE ? ESCAPE '\\'`).join(" OR ")})`
      : "",
    binds: columns.map(() => `%${likeLiteral(search)}%`),
  };
}

/** A page of a member list read one row past it, and whether that row was there. */
function pageOf<T>(rows: T[], size: number): { members: T[]; more: boolean } {
  return { members: rows.slice(0, size), more: rows.length > size };
}

/**
 * What someone is in a chapter: the one role shown and set on its members'
 * page, and held in user_roles. A chair is an admin the chapter names as one
 * of its chairs, and each role can do what the next can: every chair is
 * an admin, every admin an editor, every editor a member.
 */
export const CHAPTER_POSITIONS = ["chair", "admin", "editor", "member"] as const;
export type ChapterPosition = (typeof CHAPTER_POSITIONS)[number];

/**
 * What the global admin's people list can be narrowed to, besides being a member: a global
 * admin, a librarian, or a position in a chapter (any chapter, or the one also filtered on).
 */
export const MEMBER_ROLE_FILTERS = ["global-admin", "librarian", ...CHAPTER_POSITIONS] as const;
export type MemberRoleFilter = (typeof MEMBER_ROLE_FILTERS)[number];

/** How many people the members' page lists at once. */
export const CHAPTER_MEMBER_PAGE_SIZE = 20;

/** One of a chapter's people; `joined_at` is their earliest grant there still standing. */
export interface ChapterMember extends VisiblePerson, DisclosedColumns {
  user_id: string;
  joined_at: string;
  position: ChapterPosition;
}

/** Most chapters' people hold one role there, but a grant on top of a position adds a row. */
const POSITION = `MIN(CASE
  WHEN user_roles.role = 'chair' THEN 0
  WHEN user_roles.role = 'admin' THEN 1
  WHEN user_roles.role = 'editor' THEN 2
  ELSE 3 END)`;

/**
 * A page of a chapter's people — everyone holding any role in it, one row
 * each — by position, then most recently joined, optionally narrowed by a
 * search. `withEmails` and `withNames` are the caller's `chapter.emails.view`
 * and `chapter.names.view` answers, and govern the search as they do in
 * listNationalMembers. Everyone is listed, each with what they let `viewer`
 * see of their handle and photo, and nobody is found by a name it hides.
 */
export async function listChapterMemberPage(
  db: D1Database,
  chapterId: string,
  opts: MemberDisclosure & { search: string; viewer: Viewer; page: number },
): Promise<{ members: ChapterMember[]; more: boolean }> {
  const search = memberSearch(opts);
  // Every interpolated fragment is chosen from literals, never from input.
  const { results } = await db
    .prepare(
      `SELECT users.id AS user_id, ${visiblePerson(opts.viewer)},
              ${disclosedColumns(opts)},
              MIN(user_roles.created_at) AS joined_at,
              ${POSITION} AS position
       FROM user_roles
       JOIN users ON users.id = user_roles.user_id
       ${LINKED_PERSON}
       WHERE user_roles.chapter_id = ? ${search.sql}
       GROUP BY users.id
       ORDER BY position, joined_at DESC, users.id
       LIMIT ? OFFSET ?`,
    )
    .bind(
      chapterId,
      ...search.binds,
      CHAPTER_MEMBER_PAGE_SIZE + 1,
      (opts.page - 1) * CHAPTER_MEMBER_PAGE_SIZE,
    )
    .all<Omit<ChapterMember, "position"> & { position: number }>();
  const members = results.map((row) => ({ ...row, position: CHAPTER_POSITIONS[row.position]! }));
  return pageOf(members, CHAPTER_MEMBER_PAGE_SIZE);
}

/** Where each of `userIds` stands in the chapter now; someone holding no role there is absent. */
export async function getChapterPositions(
  db: D1Database,
  chapterId: string,
  userIds: readonly string[],
): Promise<Map<string, ChapterPosition>> {
  if (userIds.length === 0) return new Map();
  const { results } = await db
    .prepare(
      `SELECT users.id AS user_id, ${POSITION} AS position
       FROM user_roles
       JOIN users ON users.id = user_roles.user_id
       WHERE user_roles.chapter_id = ? AND users.id IN (${userIds.map(() => "?").join(", ")})
       GROUP BY users.id`,
    )
    .bind(chapterId, ...userIds)
    .all<{ user_id: string; position: number }>();
  return new Map(results.map((row) => [row.user_id, CHAPTER_POSITIONS[row.position]!]));
}

/** Where someone stands in one chapter, for the global admin's people page. */
export interface HeldPosition {
  user_id: string;
  chapter_id: string;
  chapter_slug: string;
  chapter_name: string;
  position: ChapterPosition;
}

/**
 * The roles each of `userIds` holds, as the global admin's people page lists them: their position
 * in each chapter they're in, by chapter subdomain, and which of them are global admins and librarians.
 */
export async function listRolesOf(
  db: D1Database,
  userIds: readonly string[],
): Promise<{ positions: HeldPosition[]; globalAdmins: Set<string>; librarians: Set<string> }> {
  if (userIds.length === 0) return { positions: [], globalAdmins: new Set(), librarians: new Set() };
  const ids = userIds.map(() => "?").join(", ");
  const [positions, globals] = await db.batch([
    db
      .prepare(
        `SELECT users.id AS user_id, chapters.id AS chapter_id, chapters.slug AS chapter_slug,
                chapters.display_name AS chapter_name, ${POSITION} AS position
         FROM user_roles
         JOIN users ON users.id = user_roles.user_id
         JOIN chapters ON chapters.id = user_roles.chapter_id
         WHERE users.id IN (${ids})
         GROUP BY users.id, chapters.id
         ORDER BY chapters.slug`,
      )
      .bind(...userIds),
    db
      .prepare(
        `SELECT user_id, role FROM user_roles
         WHERE chapter_id IS NULL AND role IN ('admin', 'librarian') AND user_id IN (${ids})`,
      )
      .bind(...userIds),
  ]);
  const holding = (role: "admin" | "librarian") =>
    new Set(
      (globals!.results as { user_id: string; role: string }[])
        .filter((row) => row.role === role)
        .map((row) => row.user_id),
    );
  return {
    positions: (positions!.results as (Omit<HeldPosition, "position"> & { position: number })[]).map(
      (row) => ({ ...row, position: CHAPTER_POSITIONS[row.position]! }),
    ),
    globalAdmins: holding("admin"),
    librarians: holding("librarian"),
  };
}

/**
 * The batch that makes one of a chapter's people `position`, and nothing else
 * there: the role it is, in place of any others they hold. Led by a read of
 * their roles before it, and one of whether it may happen at all — they must
 * hold a role here already — which every write repeats as its own condition,
 * so none can land without the others.
 */
export function setPositionStatements(
  db: D1Database,
  change: { userId: string; chapterId: string; position: ChapterPosition; grantedBy: string },
  blockKey: string | null,
): D1PreparedStatement[] {
  const { userId, chapterId, position: role, grantedBy } = change;
  const allowed = {
    sql: "EXISTS (SELECT 1 FROM user_roles WHERE user_id = ? AND chapter_id = ?)",
    binds: [userId, chapterId],
  };
  return [
    db.prepare("SELECT * FROM user_roles WHERE user_id = ?").bind(userId),
    db.prepare(`SELECT (${allowed.sql}) AS allowed`).bind(...allowed.binds),
    ...grantStatements(db, { userId, chapterId, role, grantedBy }, blockKey, allowed),
    // After the grant, so they are never without a role between the two.
    db
      .prepare(
        `DELETE FROM user_roles WHERE user_id = ? AND chapter_id = ? AND role <> ? AND (${allowed.sql})`,
      )
      .bind(userId, chapterId, role, ...allowed.binds),
    ...(role === "chair" ? [chairPublicNameStatement(db, userId, chapterId)] : []),
  ];
}

/**
 * A chair is named on the chapter's pages, to whoever they let see their
 * handle, so becoming one gives someone with
 * no public name (displayNameOf: neither their own nor a leadership page's) one
 * from the names on their account: "Dana R.", their first name and the first
 * letter of their last. Only once the role is theirs, and never over a name
 * they chose, which /account lets them change.
 */
function chairPublicNameStatement(db: D1Database, userId: string, chapterId: string): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE users SET display_name = ${shortPublicName("first_name", "last_name")}
       WHERE id = ?1 AND trim(display_name) = '' AND trim(first_name) <> ''
         AND NOT EXISTS (SELECT 1 FROM people WHERE people.user_id = ?1)
         AND EXISTS (SELECT 1 FROM user_roles WHERE user_id = ?1 AND chapter_id = ?2 AND role = 'chair')`,
    )
    .bind(userId, chapterId);
}

/**
 * A chapter's chairs, in the order they became chairs, each with what they
 * let `viewer` see.
 */
export async function listChapterChairs(
  db: D1Database,
  chapterId: string,
  viewer: Viewer,
): Promise<ShownPerson[]> {
  const { results } = await db
    .prepare(
      `SELECT users.id AS id, ${visiblePerson(viewer)}
       FROM user_roles
       JOIN users ON users.id = user_roles.user_id
       ${LINKED_PERSON}
       WHERE user_roles.chapter_id = ? AND user_roles.role = 'chair'
       ORDER BY user_roles.created_at, user_roles.rowid`,
    )
    .bind(chapterId)
    .all<ShownPerson>();
  return results;
}

/** A chapter's admins: everyone holding its `admin` role, or `chair`, which is one. */
export async function listChapterAdmins(
  db: D1Database,
  chapterId: string,
): Promise<Pick<UserRow, "id" | "email">[]> {
  const { results } = await db
    .prepare(
      `SELECT users.id, users.email
       FROM user_roles JOIN users ON users.id = user_roles.user_id
       WHERE user_roles.chapter_id = ? AND user_roles.role IN ${ADMIN_ROLES}`,
    )
    .bind(chapterId)
    .all<Pick<UserRow, "id" | "email">>();
  return results;
}

/**
 * Who hears of a chapter's people changing (../accounts/chapterNotice.ts):
 * its admins and every global admin, who administers every chapter, less
 * anyone who turned off emails of all that happened: `joined`, someone joining
 * or asking to (users.notify_chapter_changes), and `givenRole`
 * (users.notify_chapter_roles). One row each; `global` is 0 for anyone who is
 * the chapter's own admin.
 */
export async function listChapterNoticeRecipients(
  db: D1Database,
  chapterId: string,
  { joined, givenRole }: { joined: boolean; givenRole: boolean },
): Promise<(Pick<UserRow, "id" | "email"> & { global: 0 | 1 })[]> {
  const { results } = await db
    .prepare(
      `SELECT users.id, users.email, MIN(user_roles.chapter_id IS NULL) AS global
       FROM user_roles JOIN users ON users.id = user_roles.user_id
       WHERE (user_roles.chapter_id = ? OR user_roles.chapter_id IS NULL) AND user_roles.role IN ${ADMIN_ROLES}
         AND ((? AND users.notify_chapter_changes) OR (? AND users.notify_chapter_roles))
       GROUP BY users.id`,
    )
    .bind(chapterId, joined ? 1 : 0, givenRole ? 1 : 0)
    .all<Pick<UserRow, "id" | "email"> & { global: 0 | 1 }>();
  return results;
}

/**
 * Who hears of an offer to take a team role (../accounts/teamNotice.ts): every global admin, less
 * anyone who turned these emails off (users.notify_team_offers).
 */
export async function listTeamNoticeRecipients(db: D1Database): Promise<Pick<UserRow, "id" | "email">[]> {
  const { results } = await db
    .prepare(
      `SELECT users.id, users.email FROM user_roles JOIN users ON users.id = user_roles.user_id
       WHERE user_roles.chapter_id IS NULL AND user_roles.role = 'admin' AND users.notify_team_offers = 1`,
    )
    .all<Pick<UserRow, "id" | "email">>();
  return results;
}

/** Takes someone out of a chapter: every role they hold in it, a chair's included. */
export function removeFromChapterStatement(
  db: D1Database,
  userId: string,
  chapterId: string,
): D1PreparedStatement {
  return db.prepare("DELETE FROM user_roles WHERE user_id = ? AND chapter_id = ?").bind(userId, chapterId);
}

export interface ChapterGrantHeld {
  chapter_name: string;
  role: Role;
  /** This grant is the chapter's only admin: revoking it leaves the chapter none. */
  sole_admin: 0 | 1;
}

/** Every chapter grant someone holds — what revoking their membership takes away. */
export async function listChapterGrantsHeld(db: D1Database, userId: string): Promise<ChapterGrantHeld[]> {
  const { results } = await db
    .prepare(
      `SELECT chapters.display_name AS chapter_name, user_roles.role AS role,
              (user_roles.role IN ${ADMIN_ROLES} AND (
                SELECT COUNT(DISTINCT admins.user_id) FROM user_roles AS admins
                WHERE admins.chapter_id = user_roles.chapter_id AND admins.role IN ${ADMIN_ROLES}
              ) = 1) AS sole_admin
       FROM user_roles
       JOIN chapters ON chapters.id = user_roles.chapter_id
       WHERE user_roles.user_id = ?
       ORDER BY chapters.display_name, user_roles.role`,
    )
    .bind(userId)
    .all<ChapterGrantHeld>();
  return results;
}

/**
 * Deletes someone's national grant and every chapter grant — the role half of
 * revoking a membership, which ../accounts/revoke.ts batches with the rest.
 * A `librarian` grant goes with it, since only a member suggests or reviews the
 * library. A global `admin` grant is authority rather than membership, and stays.
 */
export function revokeMembershipStatement(db: D1Database, userId: string): D1PreparedStatement {
  return db
    .prepare(
      "DELETE FROM user_roles WHERE user_id = ? AND (chapter_id IS NOT NULL OR role IN ('member', 'librarian'))",
    )
    .bind(userId);
}
