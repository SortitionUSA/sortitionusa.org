import { newId } from "../ids";
import type { UserRow } from "./types";
import { emailBlockAddresses, emailBlockKey } from "../accounts/blocks";
import type { PersonName } from "../accounts/profile";

/**
 * How every query reading whole accounts reads them: with the linked
 * person's name as `person_name` (see UserRow). At most one person links to
 * an account (0016's unique index), so the join never repeats a row.
 */
const ACCOUNTS = "users LEFT JOIN people ON people.user_id = users.id";
const ACCOUNT_COLUMNS = "users.*, people.name AS person_name";

/** The same join, for a query that reads users alongside another table. */
export const LINKED_PERSON = "LEFT JOIN people ON people.user_id = users.id";

export async function getUserByEmail(db: D1Database, email: string): Promise<UserRow | null> {
  const row = await db
    .prepare(`SELECT ${ACCOUNT_COLUMNS} FROM ${ACCOUNTS} WHERE users.email = ?`)
    .bind(email.toLowerCase())
    .first<UserRow>();
  return row ?? null;
}

export async function getUserById(db: D1Database, id: string): Promise<UserRow | null> {
  const row = await db
    .prepare(`SELECT ${ACCOUNT_COLUMNS} FROM ${ACCOUNTS} WHERE users.id = ?`)
    .bind(id)
    .first<UserRow>();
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

/**
 * Makes an account for `email` if none has it, answering it, or null if one already did — even one
 * made a moment ago by another request. For a caller that may act on an account only if it made it
 * (the main website's /join, for someone signed out): one INSERT, so no read can race it.
 */
export async function createUserIfNew(db: D1Database, email: string): Promise<UserRow | null> {
  const id = newId();
  const inserted = await db
    .prepare("INSERT INTO users (id, email) VALUES (?, ?) ON CONFLICT(email) DO NOTHING RETURNING id")
    .bind(id, email.toLowerCase())
    .first<{ id: string }>();
  return inserted ? getUserById(db, id) : null;
}

/** Records a sign-in, which only a magic link mailed to the address makes, so it proves the address too. */
export async function markUserLoggedIn(db: D1Database, userId: string): Promise<void> {
  await db
    .prepare("UPDATE users SET last_login_at = datetime('now'), email_verified = 1 WHERE id = ?")
    .bind(userId)
    .run();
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
    .prepare(`SELECT ${ACCOUNT_COLUMNS} FROM ${ACCOUNTS} WHERE users.id IN (${placeholders})`)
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

/**
 * Gives an account the first and last name another record has for them —
 * the chapter import's — only while it has neither: a name the person wrote
 * themselves, on /join or /account, is theirs and is never replaced.
 */
export async function fillUserNames(db: D1Database, userId: string, names: PersonName): Promise<void> {
  await db
    .prepare(
      `UPDATE users SET first_name = ?, last_name = ?
       WHERE id = ? AND trim(first_name) = '' AND trim(last_name) = ''`,
    )
    .bind(names.firstName, names.lastName, userId)
    .run();
}

/**
 * Everything /account edits, in one write. Scoped to one user id from the
 * session, as below. `showOnAbout` and `bio` left out keep what is stored:
 * /join writes the names too, and has no say on either.
 */
export async function setUserProfile(
  db: D1Database,
  userId: string,
  profile: PersonName & { displayName: string; showOnAbout?: boolean; bio?: string },
): Promise<void> {
  const showOnAbout = profile.showOnAbout === undefined ? null : profile.showOnAbout ? 1 : 0;
  await db
    .prepare(
      `UPDATE users SET first_name = ?, last_name = ?, display_name = ?,
              show_on_about = COALESCE(?, show_on_about), bio = COALESCE(?, bio)
       WHERE id = ?`,
    )
    .bind(profile.firstName, profile.lastName, profile.displayName, showOnAbout, profile.bio ?? null, userId)
    .run();
}

/** Whether the user is named in their chapters' lists of members — the tests' way to set it; /account uses setUserProfile. */
export async function setUserShowOnAbout(db: D1Database, userId: string, show: boolean): Promise<void> {
  await db
    .prepare("UPDATE users SET show_on_about = ? WHERE id = ?")
    .bind(show ? 1 : 0, userId)
    .run();
}

/** Whether the user is emailed of changes to their chapters' people (../accounts/chapterNotice.ts), from /account. */
export async function setUserNotifyChapterChanges(
  db: D1Database,
  userId: string,
  notify: boolean,
): Promise<void> {
  await db
    .prepare("UPDATE users SET notify_chapter_changes = ? WHERE id = ?")
    .bind(notify ? 1 : 0, userId)
    .run();
}

/**
 * Sets or clears (null) the user's photo, answering the key it replaced, for
 * the caller to discard. The read and the write are one batch, which D1 runs
 * as a transaction, so two saves at once can't both answer the same old key
 * and leave one upload orphaned. Scoped to one user id from the session, as
 * above.
 */
export async function setUserPhotoKey(
  db: D1Database,
  userId: string,
  key: string | null,
): Promise<string | null> {
  const [previous] = await db.batch<{ photo_key: string | null }>([
    db.prepare("SELECT photo_key FROM users WHERE id = ?").bind(userId),
    db.prepare("UPDATE users SET photo_key = ? WHERE id = ?").bind(key, userId),
  ]);
  return previous?.results[0]?.photo_key ?? null;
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
      `SELECT ${ACCOUNT_COLUMNS} FROM ${ACCOUNTS}
       WHERE users.email IN (${addresses.map(() => "?").join(", ")}) OR (users.email >= ? AND users.email < ?)
       ORDER BY users.email`,
    )
    .bind(...addresses, `${local}+`, `${local},`)
    .all<UserRow>();
  return results.filter((user) => emailBlockKey(user.email) === key);
}
