import { newId } from "../ids";
import { blockedKeysAmong } from "../db/revocations";
import { nationalGrantStatements } from "../db/roles";
import { createUsersStatement, fillMissingNamesStatement, nationalMembershipOf } from "../db/users";
import { emailBlockKey } from "./blocks";
import type { ImportedContact } from "./contactCsv";

/**
 * Making the contacts read from Squarespace's export (./contactCsv.ts)
 * national members, as /join makes someone one who is signed out: an account
 * for each address with none, holding the names the contact gives it but no
 * public name (users.display_name, unnamed to other members until its owner
 * sets one on /account, or becomes a chair; naming them "Dana R." is off for
 * now, ../db/users.ts createUsersStatement), and a national `member` grant. Previewed first (planContactImport), applied once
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
 * Only ever adding. An account that already has the address keeps all it
 * has: a first or last name it lacks is filled, but one it has is never
 * replaced, and its public name is never set, since its owner may have
 * cleared it. A role is never taken away, and a membership's date only ever
 * moves earlier. Running it twice changes
 * nothing the second time. A revoked address is skipped, and given no account.
 *
 * Each write is set-based (../db/users.ts, ../db/roles.ts), a chunk of
 * contacts at a time read with json_each, so a list of thousands is a few
 * dozen statements rather than thousands of them.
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
  /** Contacts skipped, their address revoked. */
  blocked: number;
}

/**
 * Contacts per statement: a chunk's JSON, at most some 200 KB, stays well
 * inside what D1 takes as one bound value.
 */
const CHUNK = 1000;

function chunks<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK) out.push(items.slice(i, i + CHUNK));
  return out;
}

/** The contacts whose address is blocked, matched by the key a block matches (./blocks.ts). */
async function blockedOf(db: D1Database, contacts: readonly ImportedContact[]): Promise<Set<string>> {
  const keyed = contacts.map((contact) => ({ email: contact.email, key: emailBlockKey(contact.email) }));
  const found = await Promise.all(
    chunks(keyed).map((chunk) =>
      blockedKeysAmong(
        db,
        chunk.map((c) => c.key),
      ),
    ),
  );
  const blocked = new Set(found.flatMap((keys) => [...keys]));
  return new Set(keyed.filter((c) => blocked.has(c.key)).map((c) => c.email));
}

/** What applying `contacts` would do, writing nothing. */
export async function planContactImport(
  db: D1Database,
  contacts: readonly ImportedContact[],
): Promise<ContactImportPlan> {
  const [found, blocked] = await Promise.all([
    Promise.all(
      chunks(contacts).map((chunk) =>
        nationalMembershipOf(
          db,
          chunk.map((c) => c.email),
        ),
      ),
    ),
    blockedOf(db, contacts),
  ]);
  const accounts = new Map(found.flatMap((map) => [...map]));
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
 * importing them: every statement in one batch, which D1 runs as one
 * transaction, so an import is applied whole or not at all. What it reports
 * is what the database did, read from each statement's changes, not what the
 * plan expected.
 */
export async function applyContactImport(
  db: D1Database,
  contacts: readonly ImportedContact[],
  grantedBy: string,
): Promise<AppliedContactImport> {
  const blocked = await blockedOf(db, contacts);
  const admitted = contacts
    .filter((contact) => !blocked.has(contact.email))
    .map((contact) => ({ ...contact, emailKey: emailBlockKey(contact.email) }));

  // Every chunk's accounts first, then the names of accounts made before, then
  // the grants and their dates, which find the accounts by address: four
  // groups of one statement a chunk.
  const parts = chunks(admitted);
  const grants = parts.map((chunk) =>
    nationalGrantStatements(
      db,
      chunk.map(({ email, emailKey, since }) => ({ email, emailKey, grantId: newId(), since })),
      grantedBy,
    ),
  );
  const groups = [
    parts.map((chunk) =>
      createUsersStatement(
        db,
        chunk.map(({ email, emailKey, firstName, lastName }) => ({
          id: newId(),
          email,
          emailKey,
          firstName,
          lastName,
        })),
      ),
    ),
    parts.map((chunk) =>
      fillMissingNamesStatement(
        db,
        chunk.map(({ email, firstName, lastName }) => ({ email, firstName, lastName })),
      ),
    ),
    grants.map(([grant]) => grant),
    grants.map(([, backdate]) => backdate),
  ];
  const results = parts.length > 0 ? await db.batch(groups.flat()) : [];
  const changed = (group: number) =>
    results
      .slice(group * parts.length, (group + 1) * parts.length)
      .reduce((sum, result) => sum + result.meta.changes, 0);
  return { accountsMade: changed(0), membersMade: changed(2), datesMoved: changed(3), blocked: blocked.size };
}
