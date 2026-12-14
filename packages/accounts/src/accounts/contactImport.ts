import { newId } from "../ids";
import { emailBlockKey } from "./blocks";
import type { ImportedContact } from "./contactCsv";

/**
 * Making the contacts read from Squarespace's export (./contactCsv.ts)
 * national members, as /join makes someone one who is signed out: an account
 * for each address with none, holding the names the contact gives it, and a
 * national `member` grant. Previewed first (planContactImport), applied once
 * the global admin has seen what it will do (applyContactImport).
 *
 * Nothing is sent. Nobody is emailed, because a list imported in one go
 * isn't news to a chapter's admins and the contacts didn't ask; nothing goes
 * to Squarespace, which they came from. An account made here is unverified
 * (users.email_verified 0) and signed in nowhere until its owner follows a
 * magic link, and its Squarespace contact id is found by the next sync.
 *
 * Accounts are keyed by address, as the chapter import's chairs are
 * (../chapters/chapterImport.ts): whichever import runs first makes the
 * account, and the other finds it. A chair imported first is a member
 * already, and is only given the names and date their contact has; a contact
 * imported first is made chair by the chapter import.
 *
 * Only ever adding: a name the person wrote is never replaced (a name is
 * filled only on an account with neither), a role is never taken away, and a
 * membership's date only ever moves earlier. Running it twice changes
 * nothing the second time. A revoked address is skipped, and given no account.
 *
 * Each write is set-based, a chunk of contacts at a time read with
 * json_each, so a list of thousands is a few dozen statements rather than
 * thousands of them.
 */

export interface ContactImportPlan {
  /** Contacts with no account, who will get one and be made members. */
  newAccounts: number;
  /** Contacts with an account that isn't a national member, who will be made one. */
  newMembers: number;
  /** Contacts already national members, who will only be given what they lack. */
  alreadyMembers: number;
  /** The rows of contacts whose address was revoked, who will be skipped. */
  blockedLines: number[];
}

export interface AppliedContactImport {
  accountsMade: number;
  membersMade: number;
  /** Members already, whose membership the contact's date moved earlier. */
  datesMoved: number;
  /** The rows skipped, their address revoked. */
  blockedLines: number[];
}

/** Contacts per statement: a chunk's JSON stays well inside D1's limits on a bound value. */
const CHUNK = 250;

function chunks<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK) out.push(items.slice(i, i + CHUNK));
  return out;
}

/** The addresses among `contacts` that already have an account, each with whether it is a national member. */
async function accountsOf(
  db: D1Database,
  contacts: readonly ImportedContact[],
): Promise<Map<string, boolean>> {
  const found = new Map<string, boolean>();
  for (const chunk of chunks(contacts)) {
    const { results } = await db
      .prepare(
        `SELECT users.email AS email,
                EXISTS (SELECT 1 FROM user_roles
                        WHERE user_id = users.id AND chapter_id IS NULL AND role = 'member') AS member
         FROM users WHERE email IN (SELECT value FROM json_each(?))`,
      )
      .bind(JSON.stringify(chunk.map((contact) => contact.email)))
      .all<{ email: string; member: number }>();
    for (const row of results) found.set(row.email, row.member === 1);
  }
  return found;
}

/** The contacts whose address is blocked, by the key a block matches (./blocks.ts). */
async function blockedOf(db: D1Database, contacts: readonly ImportedContact[]): Promise<Set<string>> {
  const blocked = new Set<string>();
  for (const chunk of chunks(contacts)) {
    const { results } = await db
      .prepare(
        `SELECT email_key FROM membership_revocations
         WHERE lifted_at IS NULL AND email_key IN (SELECT value FROM json_each(?))`,
      )
      .bind(JSON.stringify(chunk.map((contact) => emailBlockKey(contact.email))))
      .all<{ email_key: string }>();
    for (const row of results) blocked.add(row.email_key);
  }
  return new Set(contacts.filter((c) => blocked.has(emailBlockKey(c.email))).map((c) => c.email));
}

/** What applying `contacts` would do, writing nothing. */
export async function planContactImport(
  db: D1Database,
  contacts: readonly ImportedContact[],
): Promise<ContactImportPlan> {
  const [accounts, blocked] = await Promise.all([accountsOf(db, contacts), blockedOf(db, contacts)]);
  const plan: ContactImportPlan = { newAccounts: 0, newMembers: 0, alreadyMembers: 0, blockedLines: [] };
  for (const contact of contacts) {
    const member = accounts.get(contact.email);
    if (blocked.has(contact.email)) plan.blockedLines.push(contact.line);
    else if (member === undefined) plan.newAccounts++;
    else if (member) plan.alreadyMembers++;
    else plan.newMembers++;
  }
  return plan;
}

/**
 * Writes `contacts` in, as the module says, with `grantedBy` the global admin
 * importing them. What it reports is what the database did, read from each
 * statement's changes, not what the plan expected.
 */
export async function applyContactImport(
  db: D1Database,
  contacts: readonly ImportedContact[],
  grantedBy: string,
): Promise<AppliedContactImport> {
  const blocked = await blockedOf(db, contacts);
  const applied: AppliedContactImport = {
    accountsMade: 0,
    membersMade: 0,
    datesMoved: 0,
    blockedLines: contacts.filter((c) => blocked.has(c.email)).map((c) => c.line),
  };
  const admitted = contacts.filter((contact) => !blocked.has(contact.email));

  // Each contact's fields under one-letter keys, for json_extract: e the
  // address, k the key a block on it matches, f and l its names, s its date,
  // and u and g the ids its account and grant get if they are new.
  const field = (key: string) => `json_extract(contact.value, '$.${key}')`;
  for (const chunk of chunks(admitted)) {
    const json = JSON.stringify(
      chunk.map((contact) => ({
        e: contact.email,
        k: emailBlockKey(contact.email),
        f: contact.firstName,
        l: contact.lastName,
        s: contact.since,
        u: newId(),
        g: newId(),
      })),
    );
    const [accounts, , grants, dates] = await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, first_name, last_name)
           SELECT ${field("u")}, ${field("e")}, ${field("f")}, ${field("l")}
           FROM json_each(?1) AS contact
           WHERE true
           ON CONFLICT(email) DO NOTHING`,
        )
        .bind(json),
      // An account made just now has its names already; this fills one made
      // before, by a chair's import, a grant or a sign-in, that has neither.
      db
        .prepare(
          `UPDATE users
           SET first_name = (SELECT ${field("f")} FROM json_each(?1) AS contact WHERE ${field("e")} = users.email),
               last_name = (SELECT ${field("l")} FROM json_each(?1) AS contact WHERE ${field("e")} = users.email)
           WHERE trim(first_name) = '' AND trim(last_name) = ''
             AND email IN (SELECT ${field("e")} FROM json_each(?1) AS contact
                           WHERE ${field("f")} <> '' OR ${field("l")} <> '')`,
        )
        .bind(json),
      // The block is a condition of the insert itself, as in grantStatements
      // (../db/roles.ts), so a revocation since the read above still holds.
      db
        .prepare(
          `INSERT INTO user_roles (id, user_id, chapter_id, role, granted_by, created_at)
           SELECT ${field("g")}, users.id, NULL, 'member', ?2, COALESCE(${field("s")}, datetime('now'))
           FROM json_each(?1) AS contact
           JOIN users ON users.email = ${field("e")}
           WHERE NOT EXISTS (SELECT 1 FROM membership_revocations
                             WHERE email_key = ${field("k")} AND lifted_at IS NULL)
           ON CONFLICT DO NOTHING`,
        )
        .bind(json, grantedBy),
      // A member since before they joined here — subscribed in 2022, joined
      // on /join this year — is dated by the contact, as migration 0020 dated
      // chapter members by their first grant. Only ever earlier.
      db
        .prepare(
          `UPDATE user_roles
           SET created_at = (SELECT ${field("s")} FROM json_each(?1) AS contact
                             JOIN users ON users.email = ${field("e")}
                             WHERE users.id = user_roles.user_id)
           WHERE chapter_id IS NULL AND role = 'member'
             AND EXISTS (SELECT 1 FROM json_each(?1) AS contact
                         JOIN users ON users.email = ${field("e")}
                         WHERE users.id = user_roles.user_id
                           AND ${field("s")} < user_roles.created_at)`,
        )
        .bind(json),
    ]);
    applied.accountsMade += accounts!.meta.changes;
    applied.membersMade += grants!.meta.changes;
    applied.datesMoved += dates!.meta.changes;
  }
  return applied;
}
