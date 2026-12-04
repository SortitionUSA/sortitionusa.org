import { newId } from "../ids";
import type { UserRow } from "./types";
import { emailBlockAddresses, emailBlockKey } from "../accounts/blocks";
import type { PersonName } from "../accounts/profile";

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

/**
 * The users behind a set of ids, as a lookup map.
 *
 * Batched into one statement because the call sites (co-chairs on the home
 * page) resolve two ids at once on a page that already runs a query per
 * section; the placeholder list is built from the id count, never from the
 * ids themselves, which stay bound parameters.
 */
export async function getUsersByIds(db: D1Database, ids: string[]): Promise<Map<string, UserRow>> {
  if (ids.length === 0) return new Map();
  const placeholders = ids.map(() => "?").join(", ");
  const { results } = await db
    .prepare(`SELECT * FROM users WHERE id IN (${placeholders})`)
    .bind(...ids)
    .all<UserRow>();
  return new Map(results.map((user) => [user.id, user]));
}

/**
 * Sets the name a user is shown by — the tests' way to name someone; /account
 * writes it with setUserProfile. Scoped to one user id, which every caller
 * takes from the session rather than from a form — there is no capability for
 * editing someone else's name because nothing may.
 */
export async function setUserDisplayName(db: D1Database, userId: string, name: string): Promise<void> {
  await db.prepare("UPDATE users SET display_name = ? WHERE id = ?").bind(name, userId).run();
}

/** Everything /account edits, in one write. Scoped to one user id from the session, as below. */
export async function setUserProfile(
  db: D1Database,
  userId: string,
  profile: PersonName & { displayName: string },
): Promise<void> {
  await db
    .prepare("UPDATE users SET first_name = ?, last_name = ?, display_name = ? WHERE id = ?")
    .bind(profile.firstName, profile.lastName, profile.displayName, userId)
    .run();
}

/** Records the user's Squarespace contact, or forgets it (null) once Squarespace has. */
export async function setSquarespaceContactId(
  db: D1Database,
  userId: string,
  id: string | null,
): Promise<void> {
  await db.prepare("UPDATE users SET squarespace_contact_id = ? WHERE id = ?").bind(id, userId).run();
}

/**
 * Every account whose address shares a block key — the same inbox, under any
 * +tag (see emailBlockKey).
 */
export async function listUsersByEmailKey(db: D1Database, key: string): Promise<UserRow[]> {
  // Each untagged address the key stands for, and every address whose local
  // part starts with the key's and a `+`: stored addresses are lowercase, so
  // a range on the email index finds them (`,` sorts just after `+`), and the
  // key check drops other domains.
  const addresses = emailBlockAddresses(key);
  const local = key.slice(0, key.lastIndexOf("@"));
  const { results } = await db
    .prepare(
      `SELECT * FROM users
       WHERE email IN (${addresses.map(() => "?").join(", ")}) OR (email >= ? AND email < ?)
       ORDER BY email`,
    )
    .bind(...addresses, `${local}+`, `${local},`)
    .all<UserRow>();
  return results.filter((user) => emailBlockKey(user.email) === key);
}
