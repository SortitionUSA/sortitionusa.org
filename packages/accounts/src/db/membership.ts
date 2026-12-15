import { newId } from "../ids";
import { disclosedColumns, grantBatch, type ChapterGrant, type MemberDisclosure } from "./roles";
import { LINKED_PERSON } from "./users";
import { BlockedEmailError, emailBlockKey } from "../accounts/blocks";
import type { DisclosedPerson, MembershipRequestRow } from "./types";

export async function createMembershipRequest(
  db: D1Database,
  userId: string,
  chapterId: string,
): Promise<boolean> {
  // An open request already there is left as it is, by the partial unique
  // index rather than a read first, which a second submission could pass.
  // Whether this made one is what says the chapter has a request to hear of.
  const { meta } = await db
    .prepare(
      "INSERT INTO membership_requests (id, user_id, chapter_id) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
    )
    .bind(newId(), userId, chapterId)
    .run();
  return meta.changes > 0;
}

/** A chapter's waiting requests, with what `opts` lets the reader see of each applicant. */
export async function listPendingMembershipRequests(
  db: D1Database,
  chapterId: string,
  opts: MemberDisclosure,
): Promise<(MembershipRequestRow & DisclosedPerson)[]> {
  const { results } = await db
    .prepare(
      `SELECT membership_requests.*, users.display_name as display_name, people.name as person_name,
              users.photo_key as photo_key, ${disclosedColumns(opts)}
       FROM membership_requests
       JOIN users ON users.id = membership_requests.user_id
       ${LINKED_PERSON}
       WHERE membership_requests.chapter_id = ? AND membership_requests.status = 'pending'
       ORDER BY membership_requests.requested_at`,
    )
    .bind(chapterId)
    .all<MembershipRequestRow & DisclosedPerson>();
  return results;
}

// Deciding a request: `chapterId` scopes each write so an admin of one
// chapter can't decide another chapter's request by guessing its id, and the
// UPDATE's `status = 'pending'` is also the check, so concurrent decisions
// can't both apply.

/**
 * Approves a pending request and grants what it asked for, in one batch, so
 * the request never reads as approved without the role behind it: the grants
 * are written only while the request is still pending, and the request is
 * approved in the same transaction. An applicant whose address was blocked
 * since asking is denied instead, and BlockedEmailError thrown. Null for a
 * request that isn't this chapter's, or isn't pending any more; otherwise the
 * request, and what its grant did (grantRole's ChapterGrant): `new-member`,
 * unless someone gave the applicant a role in the meantime.
 */
export async function approveMembershipRequest(
  db: D1Database,
  requestId: string,
  chapterId: string,
  decidedBy: string,
): Promise<{ request: MembershipRequestRow; chapterGrant: ChapterGrant | null } | null> {
  const applicant = await db
    .prepare(
      `SELECT membership_requests.user_id, users.email
       FROM membership_requests JOIN users ON users.id = membership_requests.user_id
       WHERE membership_requests.id = ? AND membership_requests.chapter_id = ?
         AND membership_requests.status = 'pending'`,
    )
    .bind(requestId, chapterId)
    .first<{ user_id: string; email: string }>();
  if (!applicant) return null;

  const key = emailBlockKey(applicant.email);
  const stillPending = {
    sql: "EXISTS (SELECT 1 FROM membership_requests WHERE id = ? AND status = 'pending')",
    binds: [requestId],
  };
  const grant = { userId: applicant.user_id, chapterId, role: "member" as const, grantedBy: decidedBy };
  const batch = grantBatch(db, grant, key, stillPending);
  const results = await db.batch([
    ...batch.statements,
    db
      .prepare(
        `UPDATE membership_requests
         SET status = CASE WHEN EXISTS (
               SELECT 1 FROM membership_revocations WHERE email_key = ? AND lifted_at IS NULL
             ) THEN 'denied' ELSE 'approved' END,
             decided_at = datetime('now'), decided_by = ?
         WHERE id = ? AND chapter_id = ? AND status = 'pending'
         RETURNING *`,
      )
      .bind(key, decidedBy, requestId, chapterId),
  ]);
  const decided = (results.at(-1)!.results as MembershipRequestRow[])[0];
  if (!decided) return null;
  if (decided.status === "denied") throw new BlockedEmailError();
  return { request: decided, chapterGrant: batch.chapterGrant(results) };
}

/** Denies a pending request; null for one that isn't this chapter's, or isn't pending. */
export async function denyMembershipRequest(
  db: D1Database,
  requestId: string,
  chapterId: string,
  decidedBy: string,
): Promise<MembershipRequestRow | null> {
  const row = await db
    .prepare(
      `UPDATE membership_requests
       SET status = 'denied', decided_at = datetime('now'), decided_by = ?
       WHERE id = ? AND chapter_id = ? AND status = 'pending'
       RETURNING *`,
    )
    .bind(decidedBy, requestId, chapterId)
    .first<MembershipRequestRow>();

  return row ?? null;
}

/** Denies every request someone still has open, in every chapter; see revokeMembership. */
export function denyPendingRequestsStatement(
  db: D1Database,
  userId: string,
  decidedBy: string,
): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE membership_requests
       SET status = 'denied', decided_at = datetime('now'), decided_by = ?
       WHERE user_id = ? AND status = 'pending'`,
    )
    .bind(decidedBy, userId);
}
