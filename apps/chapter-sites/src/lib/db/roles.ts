import { newId } from "../ids";
import type { Role, UserRoleRow } from "./types";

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
): Promise<(UserRoleRow & { email: string })[]> {
  const { results } = await db
    .prepare(
      `SELECT user_roles.*, users.email as email
       FROM user_roles
       JOIN users ON users.id = user_roles.user_id
       WHERE user_roles.chapter_id = ?
       ORDER BY users.email, user_roles.role`,
    )
    .bind(chapterId)
    .all<UserRoleRow & { email: string }>();
  return results;
}

export async function listGlobalAdmins(db: D1Database): Promise<(UserRoleRow & { email: string })[]> {
  const { results } = await db
    .prepare(
      `SELECT user_roles.*, users.email as email
       FROM user_roles
       JOIN users ON users.id = user_roles.user_id
       WHERE user_roles.chapter_id IS NULL AND user_roles.role = 'admin'
       ORDER BY users.email`,
    )
    .all<UserRoleRow & { email: string }>();
  return results;
}

export async function grantRole(
  db: D1Database,
  userId: string,
  chapterId: string | null,
  role: Role,
  grantedBy: string | null,
): Promise<void> {
  const existing = await db
    .prepare(
      chapterId
        ? "SELECT id FROM user_roles WHERE user_id = ? AND chapter_id = ? AND role = ?"
        : "SELECT id FROM user_roles WHERE user_id = ? AND chapter_id IS NULL AND role = ?",
    )
    .bind(...(chapterId ? [userId, chapterId, role] : [userId, role]))
    .first();
  if (existing) return;

  await db
    .prepare("INSERT INTO user_roles (id, user_id, chapter_id, role, granted_by) VALUES (?, ?, ?, ?, ?)")
    .bind(newId(), userId, chapterId, role, grantedBy)
    .run();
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
