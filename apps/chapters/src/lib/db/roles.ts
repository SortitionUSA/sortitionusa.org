import { newId } from "../ids";
import { getUserById, LINKED_PERSON } from "./users";
import { isEmailBlocked } from "./revocations";
import { BlockedEmailError, emailBlockKey } from "../accounts/blocks";
import type { PersonColumns, Role, UserRoleRow, UserRow } from "./types";

export async function getUserRoles(db: D1Database, userId: string): Promise<UserRoleRow[]> {
  const { results } = await db
    .prepare("SELECT * FROM user_roles WHERE user_id = ?")
    .bind(userId)
    .all<UserRoleRow>();
  return results;
}

export async function listChapterRoleGrants(
  db: D1Database,
  chapterId: string,
): Promise<(UserRoleRow & PersonColumns)[]> {
  const { results } = await db
    .prepare(
      `SELECT user_roles.*, users.email as email, users.display_name as display_name, people.name as person_name,
              users.photo_key as photo_key
       FROM user_roles
       JOIN users ON users.id = user_roles.user_id
       ${LINKED_PERSON}
       WHERE user_roles.chapter_id = ?
       ORDER BY users.email, user_roles.role`,
    )
    .bind(chapterId)
    .all<UserRoleRow & PersonColumns>();
  return results;
}

/**
 * Everyone holding any role in a chapter, one row per person.
 *
 * DISTINCT because a role grant is per role: someone who is both an admin and
 * a member would otherwise appear twice in the co-chair picker and the roster
 * on About that read this. Ordered so named people sort first — an unnamed
 * member can't be shown publicly as a co-chair (see
 * src/lib/chapters/cochairs.ts), so they are the less useful half of the list.
 *
 * Rows carry the address; a page showing them to anyone without
 * chapter.emails.view takes only what personOf gives it — and About, only
 * for those who haven't opted out (describeRoster).
 */
export async function listChapterMembers(db: D1Database, chapterId: string): Promise<UserRow[]> {
  const { results } = await db
    .prepare(
      `SELECT DISTINCT users.*, people.name AS person_name
       FROM users
       JOIN user_roles ON user_roles.user_id = users.id
       ${LINKED_PERSON}
       WHERE user_roles.chapter_id = ?
       ORDER BY COALESCE(NULLIF(trim(users.display_name), ''), people.name) IS NULL,
                COALESCE(NULLIF(trim(users.display_name), ''), people.name), users.email`,
    )
    .bind(chapterId)
    .all<UserRow>();
  return results;
}

/**
 * Whether a user holds any role in a chapter.
 *
 * The chapter id is the caller's authorized one, never a form field, so this
 * answers "may this chapter name this person" and not "does this id exist" —
 * see the co-chair handling in src/actions/design.ts, which uses it to keep a
 * forged user id from linking a stranger's account to a chapter page.
 */
export async function isChapterMember(db: D1Database, chapterId: string, userId: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT 1 as present FROM user_roles WHERE chapter_id = ? AND user_id = ? LIMIT 1")
    .bind(chapterId, userId)
    .first();
  return row !== null;
}

export async function listGlobalAdmins(db: D1Database): Promise<(UserRoleRow & PersonColumns)[]> {
  const { results } = await db
    .prepare(
      `SELECT user_roles.*, users.email as email, users.display_name as display_name, people.name as person_name,
              users.photo_key as photo_key
       FROM user_roles
       JOIN users ON users.id = user_roles.user_id
       ${LINKED_PERSON}
       WHERE user_roles.chapter_id IS NULL AND user_roles.role = 'admin'
       ORDER BY users.email`,
    )
    .all<UserRoleRow & PersonColumns>();
  return results;
}

/**
 * Grants a role, doing nothing if it is already held.
 *
 * Throws BlockedEmailError for an address whose membership was revoked.
 *
 * A chapter grant also makes its holder a national member — a global
 * `member` grant — in the same batch, because every chapter member is a
 * national member, always. grantStatements below is the app's only SQL that
 * writes user_roles, so there is no way to put someone in a chapter that
 * skips it. Revoking a
 * chapter role leaves the national grant: leaving a chapter isn't leaving
 * Sortition USA.
 */
export async function grantRole(
  db: D1Database,
  userId: string,
  chapterId: string | null,
  role: Role,
  grantedBy: string | null,
): Promise<void> {
  // Refused for an address whose membership was revoked, here rather than at
  // each caller, because every way into a chapter or Sortition USA comes
  // through this function: a sign-up, an approval, an admin granting by email.
  // The block is a condition of the insert itself, not a read before it, so a
  // revocation landing between the two can't be slipped past.
  const user = await getUserById(db, userId);
  const key = user ? emailBlockKey(user.email) : null;
  const written = await db.batch(grantStatements(db, { userId, chapterId, role, grantedBy }, key));
  // Nothing written is either every grant already held or the block; only
  // then is it worth asking which.
  if (key && written.every((r) => r.meta.changes === 0) && (await isEmailBlocked(db, key))) {
    throw new BlockedEmailError();
  }
}

export interface Grant {
  userId: string;
  chapterId: string | null;
  role: Role;
  grantedBy: string | null;
}

/**
 * grantRole's writes, for a caller that needs them in a batch of its own:
 * the grant, and with a chapter grant the national one. Each is skipped for
 * an address blocked under `blockKey`, and for one already held, and — given
 * `onlyIf`, a condition on the database — unless it holds.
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
         WHERE NOT EXISTS (SELECT 1 FROM membership_revocations WHERE email_key = ? AND lifted_at IS NULL)
           AND (${onlyIf.sql})
         ON CONFLICT DO NOTHING`,
      )
      .bind(newId(), grant.userId, scope, role, grant.grantedBy, blockKey, ...onlyIf.binds);
  return grant.chapterId
    ? [insert(grant.chapterId, grant.role), insert(null, "member")]
    : [insert(null, grant.role)];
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

export interface NationalMember {
  user_id: string;
  display_name: string;
  person_name: string | null;
  photo_key: string | null;
  /** Null unless the caller asked for addresses — see listNationalMembers. */
  email: string | null;
  /** When their national grant was made: when they joined Sortition USA. */
  joined_at: string;
}

/** The most rows the member list shows at once; a search narrows it. */
export const NATIONAL_MEMBER_PAGE_SIZE = 100;

/**
 * A page of national members, most recently joined first, optionally
 * narrowed by a search, and whether there are more than the page holds.
 *
 * `withEmails` is the caller's `global.members.emails.view` answer, and it
 * governs the search as well as the column: matching on addresses the reader
 * may not see would tell them whose address it is, one guess at a time. So
 * without it the address is neither returned nor searched.
 */
export async function listNationalMembers(
  db: D1Database,
  opts: { search: string; withEmails: boolean },
): Promise<{ members: NationalMember[]; more: boolean }> {
  const search = opts.search.trim();
  const columns = !search
    ? []
    : opts.withEmails
      ? ["users.display_name", "people.name", "users.email"]
      : ["users.display_name", "people.name"];
  const matches = columns.length
    ? `AND (${columns.map((column) => `${column} LIKE ? ESCAPE '\\'`).join(" OR ")})`
    : "";

  // Every interpolated fragment is chosen from literals, never from input.
  // One row past the page, to know whether there is more without counting.
  const { results } = await db
    .prepare(
      `SELECT users.id AS user_id, users.display_name AS display_name, people.name AS person_name,
              users.photo_key AS photo_key,
              ${opts.withEmails ? "users.email" : "NULL"} AS email,
              user_roles.created_at AS joined_at
       FROM user_roles
       JOIN users ON users.id = user_roles.user_id
       ${LINKED_PERSON}
       WHERE user_roles.chapter_id IS NULL AND user_roles.role = 'member' ${matches}
       ORDER BY user_roles.created_at DESC, user_roles.user_id
       LIMIT ?`,
    )
    .bind(...columns.map(() => `%${likeLiteral(search)}%`), NATIONAL_MEMBER_PAGE_SIZE + 1)
    .all<NationalMember>();
  return {
    members: results.slice(0, NATIONAL_MEMBER_PAGE_SIZE),
    more: results.length > NATIONAL_MEMBER_PAGE_SIZE,
  };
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
              (user_roles.role = 'admin' AND (
                SELECT COUNT(*) FROM user_roles AS admins
                WHERE admins.chapter_id = user_roles.chapter_id AND admins.role = 'admin'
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
 * revoking a membership, which lib/accounts/revoke.ts batches with the rest.
 * A global `admin` grant is authority rather than membership, and stays.
 */
export function revokeMembershipStatement(db: D1Database, userId: string): D1PreparedStatement {
  return db
    .prepare("DELETE FROM user_roles WHERE user_id = ? AND (chapter_id IS NOT NULL OR role = 'member')")
    .bind(userId);
}
