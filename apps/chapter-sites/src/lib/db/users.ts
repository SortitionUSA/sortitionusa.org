import { newId } from "../ids";
import type { UserRow } from "./types";

export async function getUserByEmail(db: D1Database, email: string): Promise<UserRow | null> {
  const row = await db
    .prepare("SELECT * FROM users WHERE email = ?")
    .bind(email.toLowerCase())
    .first<UserRow>();
  return row ?? null;
}

export async function getUserById(db: D1Database, id: string): Promise<UserRow | null> {
  const row = await db.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<UserRow>();
  return row ?? null;
}

export async function findOrCreateUser(db: D1Database, email: string): Promise<UserRow> {
  const normalized = email.toLowerCase();
  const existing = await getUserByEmail(db, normalized);
  if (existing) return existing;

  const id = newId();
  await db.prepare("INSERT INTO users (id, email) VALUES (?, ?)").bind(id, normalized).run();
  const created = await getUserById(db, id);
  if (!created) throw new Error("failed to create user");
  return created;
}

export async function markUserLoggedIn(db: D1Database, userId: string): Promise<void> {
  await db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").bind(userId).run();
}
