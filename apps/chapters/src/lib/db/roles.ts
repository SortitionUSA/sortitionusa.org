import { newId } from "../ids";
import type { Role, UserRoleRow, UserRow } from "./types";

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
): Promise<(UserRoleRow & { email: string; display_name: string })[]> {
  const { results } = await db
    .prepare(
      `SELECT user_roles.*, users.email as email, users.display_name as display_name
       FROM user_roles
       JOIN users ON users.id = user_roles.user_id
       WHERE user_roles.chapter_id = ?
       ORDER BY users.email, user_roles.role`,
    )
    .bind(chapterId)
    .all<UserRoleRow & { email: string; display_name: string }>();
  return results;
}

/**
 * Everyone holding any role in a chapter, one row per person.
 *
 * DISTINCT because a role grant is per role: someone who is both an admin and
 * a member would otherwise appear twice in the co-chair picker that reads
 * this. Ordered so named people sort first — an unnamed member can't be shown
 * publicly as a co-chair (see src/lib/chapters/cochairs.ts), so they are the
 * less useful half of the list.
 */
export async function listChapterMembers(db: D1Database, chapterId: string): Promise<UserRow[]> {
  const { results } = await db
    .prepare(
      `SELECT DISTINCT users.*
       FROM users
       JOIN user_roles ON user_roles.user_id = users.id
       WHERE user_roles.chapter_id = ?
       ORDER BY users.display_name = '', users.display_name, users.email`,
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

export async function listGlobalAdmins(
  db: D1Database,
): Promise<(UserRoleRow & { email: string; display_name: string })[]> {
  const { results } = await db
    .prepare(
      `SELECT user_roles.*, users.email as email, users.display_name as display_name
       FROM user_roles
       JOIN users ON users.id = user_roles.user_id
       WHERE user_roles.chapter_id IS NULL AND user_roles.role = 'admin'
       ORDER BY users.email`,
    )
    .all<UserRoleRow & { email: string; display_name: string }>();
  return results;
}

/**
 * Grants a role, doing nothing if it is already held.
 *
 * A chapter grant also makes its holder a national member — a global
 * `member` grant — in the same batch, because every chapter member is a
 * national member, always. This is the app's only SQL that writes user_roles, so
 * there is no way to put someone in a chapter that skips it. Revoking a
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
  // ON CONFLICT with no target covers both partial unique indexes, so an
  // already-held grant is skipped by the database rather than by a read that
  // a concurrent grant could slip past. It answers only uniqueness: a bad
  // role or a missing user still fails.
  const insert = (scope: string | null, granted: Role) =>
    db
      .prepare(
        "INSERT INTO user_roles (id, user_id, chapter_id, role, granted_by) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
      )
      .bind(newId(), userId, scope, granted, grantedBy);

  await db.batch(chapterId ? [insert(chapterId, role), insert(null, "member")] : [insert(null, role)]);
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
