import { newId } from "../ids";
import { emailBlockKey } from "../accounts/blocks";

/** Whether a standing revocation blocks this address, or any +tag of the same inbox. */
/**
 * SQL true while the key `keySql` evaluates to is blocked, as a condition of
 * the write it guards rather than a read before it, so that a revocation
 * landing between the two can't be slipped past.
 * `keySql` is read inside a subquery on membership_revocations, so it must
 * not name a column that table has unqualified: `email_key` would be its own.
 */
export function standingBlockOn(keySql: string): string {
  return `EXISTS (SELECT 1 FROM membership_revocations WHERE email_key = ${keySql} AND lifted_at IS NULL)`;
}

/** The keys among `keys` (emailBlockKey's) that are blocked, read in one query. */
export async function blockedKeysAmong(db: D1Database, keys: readonly string[]): Promise<Set<string>> {
  const { results } = await db
    .prepare(`SELECT DISTINCT value AS email_key FROM json_each(?) WHERE ${standingBlockOn("value")}`)
    .bind(JSON.stringify(keys))
    .all<{ email_key: string }>();
  return new Set(results.map((row) => row.email_key));
}

export async function isEmailBlocked(db: D1Database, email: string): Promise<boolean> {
  const row = await db
    .prepare(
      "SELECT 1 AS blocked FROM membership_revocations WHERE email_key = ? AND lifted_at IS NULL LIMIT 1",
    )
    .bind(emailBlockKey(email))
    .first();
  return row !== null;
}

/**
 * Records a revocation, which blocks the address's key from then on. A key
 * already blocked keeps the block it has: one standing row per key, so the
 * list shows each blocked inbox once and unblocking lifts what it shows.
 */
export function recordRevocationStatement(
  db: D1Database,
  revoked: { userId: string; email: string },
  revokedBy: string,
): D1PreparedStatement {
  return db
    .prepare(
      "INSERT INTO membership_revocations (id, user_id, email, email_key, revoked_by) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
    )
    .bind(newId(), revoked.userId, revoked.email, emailBlockKey(revoked.email), revokedBy);
}

export interface Revocation {
  id: string;
  /** The revoked account's name, or '' if it has none or is gone. */
  display_name: string;
  /** The revoked account's linked person's name, as on UserRow. */
  person_name: string | null;
  /** The revoked account's photo, or null if it has none or is gone. */
  photo_key: string | null;
  /** Null unless the caller may see addresses, as for the member list. */
  email: string | null;
  revoked_at: string;
  revoked_by_name: string;
  revoked_by_person: string | null;
}

/**
 * Standing blocks, newest first. `withEmails` is the caller's
 * `global.members.emails.view` answer, as for listNationalMembers.
 */
export async function listStandingRevocations(
  db: D1Database,
  opts: { withEmails: boolean },
): Promise<Revocation[]> {
  // The one interpolation is a literal chosen here, never input.
  const { results } = await db
    .prepare(
      `SELECT membership_revocations.id AS id,
              COALESCE(revoked.display_name, '') AS display_name,
              revoked_person.name AS person_name,
              revoked.photo_key AS photo_key,
              ${opts.withEmails ? "membership_revocations.email" : "NULL"} AS email,
              membership_revocations.revoked_at AS revoked_at,
              COALESCE(revoker.display_name, '') AS revoked_by_name,
              revoker_person.name AS revoked_by_person
       FROM membership_revocations
       LEFT JOIN users AS revoked ON revoked.id = membership_revocations.user_id
       LEFT JOIN people AS revoked_person ON revoked_person.user_id = revoked.id
       LEFT JOIN users AS revoker ON revoker.id = membership_revocations.revoked_by
       LEFT JOIN people AS revoker_person ON revoker_person.user_id = revoker.id
       WHERE membership_revocations.lifted_at IS NULL
       ORDER BY membership_revocations.revoked_at DESC, membership_revocations.id`,
    )
    .all<Revocation>();
  return results;
}

/**
 * Lifts a block. The record stays, marked lifted. Lifting restores no
 * membership: the person signs up again like anyone else.
 */
export async function liftBlock(db: D1Database, revocationId: string, liftedBy: string): Promise<void> {
  await db
    .prepare(
      `UPDATE membership_revocations
       SET lifted_at = datetime('now'), lifted_by = ?
       WHERE id = ? AND lifted_at IS NULL`,
    )
    .bind(liftedBy, revocationId)
    .run();
}
