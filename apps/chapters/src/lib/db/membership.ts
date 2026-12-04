import { newId } from "../ids";
import type { MembershipRequestRow } from "./types";

export async function createMembershipRequest(
  db: D1Database,
  userId: string,
  chapterId: string,
): Promise<void> {
  const existing = await db
    .prepare("SELECT id FROM membership_requests WHERE user_id = ? AND chapter_id = ? AND status = 'pending'")
    .bind(userId, chapterId)
    .first();
  if (existing) return;

  await db
    .prepare("INSERT INTO membership_requests (id, user_id, chapter_id) VALUES (?, ?, ?)")
    .bind(newId(), userId, chapterId)
    .run();
}

export async function listPendingMembershipRequests(
  db: D1Database,
  chapterId: string,
): Promise<(MembershipRequestRow & { email: string; display_name: string })[]> {
  const { results } = await db
    .prepare(
      `SELECT membership_requests.*, users.email as email, users.display_name as display_name
       FROM membership_requests
       JOIN users ON users.id = membership_requests.user_id
       WHERE membership_requests.chapter_id = ? AND membership_requests.status = 'pending'
       ORDER BY membership_requests.requested_at`,
    )
    .bind(chapterId)
    .all<MembershipRequestRow & { email: string; display_name: string }>();
  return results;
}

/**
 * Decides a pending request. `chapterId` scopes the write so an admin of one
 * chapter can't decide another chapter's request by guessing its id; the
 * UPDATE is also the check, so concurrent decisions can't both apply.
 */
export async function decideMembershipRequest(
  db: D1Database,
  requestId: string,
  chapterId: string,
  status: "approved" | "denied",
  decidedBy: string,
): Promise<MembershipRequestRow | null> {
  const row = await db
    .prepare(
      `UPDATE membership_requests
       SET status = ?, decided_at = datetime('now'), decided_by = ?
       WHERE id = ? AND chapter_id = ? AND status = 'pending'
       RETURNING *`,
    )
    .bind(status, decidedBy, requestId, chapterId)
    .first<MembershipRequestRow>();

  return row ?? null;
}

/**
 * Turns an approval whose grant was refused — the applicant's address was
 * blocked in the meantime — into the denial it amounts to, so the request
 * doesn't read as approved with no role behind it.
 */
export async function denyRefusedApproval(db: D1Database, requestId: string): Promise<void> {
  await db
    .prepare("UPDATE membership_requests SET status = 'denied' WHERE id = ? AND status = 'approved'")
    .bind(requestId)
    .run();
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
