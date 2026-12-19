import { emailBlockKey } from "./blocks";
import { Refusal } from "../refusal";
import { isGlobalAdmin } from "../rbac/authorize";
import { getUserById, listUsersByEmailKey } from "../db/users";
import {
  getUserRoles,
  listChapterGrantsHeld,
  revokeMembershipStatement,
  type ChapterGrantHeld,
} from "../db/roles";
import { denyPendingRequestsStatement } from "../db/membership";
import { deleteAllSessionsForUserStatement } from "../db/sessions";
import { finishJoinStatement } from "../db/joinProgress";
import { recordRevocationStatement } from "../db/revocations";
import { leaveTeamsStatements } from "../db/teams";
import { giveUpTitlesStatement } from "../db/titles";
import type { UserRow } from "../db/types";

/**
 * What revoking someone's membership would do, worked out before it is done:
 * every account the block will cover — the same inbox under any +tag, since
 * one person with several of them is the case a block exists for — and every
 * chapter role each of them loses.
 */
export interface RevocationPlan {
  target: UserRow;
  accounts: { user: UserRow; grants: ChapterGrantHeld[] }[];
  /** Set when an account holds global admin, which revoking must not leave standing beside a block. */
  refusal: string | null;
}

export async function planRevocation(db: D1Database, userId: string): Promise<RevocationPlan | null> {
  const target = await getUserById(db, userId);
  if (!target) return null;
  const users = await listUsersByEmailKey(db, emailBlockKey(target.email));
  const accounts = await Promise.all(
    users.map(async (user) => {
      const [grants, roles] = await Promise.all([
        listChapterGrantsHeld(db, user.id),
        getUserRoles(db, user.id),
      ]);
      return { user, grants, admin: isGlobalAdmin(roles) };
    }),
  );
  // A blocked address can't log in, so a global admin among these would be
  // locked out while still holding every chapter. Taking that grant away is
  // the global roles page's to do, deliberately and first.
  return {
    target,
    accounts: accounts.map(({ user, grants }) => ({ user, grants })),
    refusal: accounts.some((account) => account.admin)
      ? "An account this would block is a global admin. Revoke that from Roles first."
      : null,
  };
}

/**
 * Ends someone's membership of Sortition USA and blocks their address, in one
 * batch across every account sharing its block key: apps/chapters' docs/rbac.md says what
 * goes and what the block refuses. Pending requests are denied because an
 * approval would grant a chapter role, and with it the membership just ended.
 * Returns the ids of the accounts revoked, whose wiki sessions are the
 * caller's to end (../oidc/backchannelLogout.ts).
 */
export async function revokeMembership(db: D1Database, userId: string, revokedBy: string): Promise<string[]> {
  const plan = await planRevocation(db, userId);
  if (!plan) throw new Refusal("That account no longer exists.");
  if (plan.refusal) throw new Refusal(plan.refusal);

  await db.batch([
    ...plan.accounts.flatMap(({ user }) => [
      revokeMembershipStatement(db, user.id),
      ...leaveTeamsStatements(db, user.id),
      giveUpTitlesStatement(db, user.id),
      denyPendingRequestsStatement(db, user.id, revokedBy),
      deleteAllSessionsForUserStatement(db, user.id),
      // A join left unfinished ends with the membership, so lifting the block resumes nothing.
      finishJoinStatement(db, user.id),
    ]),
    recordRevocationStatement(db, { userId: plan.target.id, email: plan.target.email }, revokedBy),
  ]);
  return plan.accounts.map(({ user }) => user.id);
}
