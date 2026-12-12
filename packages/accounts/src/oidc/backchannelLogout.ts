import { generateToken } from "../auth/tokens";
import { deliverWithRetries, realDeliveryDeps, type DeliveryDeps } from "../http/retry";
import { filterSignedInTo } from "../db/oidc";
import {
  CHAPTER_POSITIONS,
  getUserRoles,
  removeFromChapterStatements,
  revokeRole,
  setPositionStatements,
  type AssignablePosition,
} from "../db/roles";
import { getChapterById } from "../db/chapters";
import { getUserById } from "../db/users";
import { emailBlockKey } from "../accounts/blocks";
import { cochairUserIds } from "../chapters/cochairs";
import type { Role, UserRoleRow } from "../db/types";
import { oidcClients, type OidcClient, type OidcClientEnv } from "./clients";
import { signIdToken } from "./idToken";
import { wikiGroupsReduced } from "./wikiAccess";

/**
 * Back-channel logout (OpenID Connect Back-Channel Logout 1.0): how a
 * change here reaches a wiki session already open. The wiki syncs a login's
 * groups once, as it signs in, so taking access away here would otherwise
 * wait for that session to end. Instead chapters POSTs the wiki a signed
 * logout token naming the person, and the wiki's OpenID Connect extension
 * ends every session they have there; their next sign-in comes back here,
 * which gives them what they have now, or refuses them.
 */

const BACKCHANNEL_LOGOUT_EVENT = "http://schemas.openid.net/event/backchannel-logout";

/** What ending someone's sessions after the response needs: built by the action (logoutScope). */
export interface LogoutScope {
  env: OidcClientEnv & { DB: D1Database };
  issuer: string;
  waitUntil: (promise: Promise<unknown>) => void;
}

/** Ends the client sessions of `userIds` after the response. */
export function endSessionsLater(scope: LogoutScope, userIds: string[]): void {
  if (userIds.length > 0) scope.waitUntil(endClientSessions(scope.env, scope.issuer, userIds));
}

/**
 * Revokes a role, and ends the person's wiki sessions if it took away a
 * group the wiki gave them. Every revocation of a single role comes through
 * here, so none has to know which roles the wiki reads. What remains is the
 * roles before less the one revoked, rather than read again, so the answer is
 * about this revocation alone.
 */
export async function revokeRoleEndingSessions(
  scope: LogoutScope,
  userId: string,
  chapterId: string | null,
  role: Role,
): Promise<void> {
  const before = await getUserRoles(scope.env.DB, userId);
  await revokeRole(scope.env.DB, userId, chapterId, role);
  const after = before.filter((held) => !(held.chapter_id === chapterId && held.role === role));
  if (wikiGroupsReduced(before, after)) endSessionsLater(scope, [userId]);
}

/** Takes someone out of a chapter (removeFromChapterStatements), ending their wiki sessions as revoking a role would. */
export async function removeFromChapterEndingSessions(
  scope: LogoutScope,
  userId: string,
  chapterId: string,
): Promise<void> {
  const db = scope.env.DB;
  // One batch, so the roles read are the ones the delete took from.
  const [read] = await db.batch([
    db.prepare("SELECT * FROM user_roles WHERE user_id = ?").bind(userId),
    ...removeFromChapterStatements(db, userId, chapterId),
  ]);
  const before = read!.results as UserRoleRow[];
  const after = before.filter((held) => held.chapter_id !== chapterId);
  if (wikiGroupsReduced(before, after)) endSessionsLater(scope, [userId]);
}

/**
 * Makes one of a chapter's people `position` (setPositionStatements), ending
 * their wiki sessions as revoking a role would. Null, with nothing written,
 * when they hold no role there or a new chair finds no free slot; otherwise
 * whether it raised them, which is news to the chapter's admins.
 */
export async function setPositionEndingSessions(
  scope: LogoutScope,
  change: { userId: string; chapterId: string; position: AssignablePosition; grantedBy: string },
): Promise<{ raised: boolean } | null> {
  const db = scope.env.DB;
  const [user, chapter] = await Promise.all([
    getUserById(db, change.userId),
    getChapterById(db, change.chapterId),
  ]);
  if (!user || !chapter) return null;
  const results = await db.batch(setPositionStatements(db, change, emailBlockKey(user.email)));
  if ((results[1]!.results[0] as { allowed: number }).allowed === 0) return null;

  const before = results[0]!.results as UserRoleRow[];
  const role: Role = change.position === "chair" ? "admin" : change.position;
  const here = before.filter((held) => held.chapter_id === change.chapterId);
  const after = [...before.filter((held) => held.chapter_id !== change.chapterId), { ...here[0]!, role }];
  if (wikiGroupsReduced(before, after)) endSessionsLater(scope, [change.userId]);

  const held = cochairUserIds(chapter).includes(change.userId)
    ? 0
    : Math.min(...here.map((grant) => CHAPTER_POSITIONS.indexOf(grant.role)));
  return { raised: CHAPTER_POSITIONS.indexOf(change.position) < held };
}

/** A logout token for `subject`, signed as its ID tokens are (signIdToken). */
export async function logoutToken(client: OidcClient, issuer: string, subject: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return signIdToken(
    {
      iss: issuer,
      aud: client.id,
      iat: now,
      exp: now + 120,
      jti: generateToken(),
      sub: subject,
      events: { [BACKCHANNEL_LOGOUT_EVENT]: {} },
    },
    client.secret,
    // The spec's own type, so it can't be taken for an ID token.
    "logout+jwt",
  );
}

/**
 * Ends every session each of `userIds` has with every client they have
 * signed in to, retrying a delivery that fails to arrive (deliverWithRetries).
 * Only someone the client knows is sent one: the wiki answers a
 * person it has never seen with a 500. Never throws: it runs after the
 * response, with nobody to tell.
 */
export async function endClientSessions(
  env: OidcClientEnv & { DB: D1Database },
  issuer: string,
  userIds: string[],
  deps: DeliveryDeps = realDeliveryDeps,
): Promise<void> {
  const perClient = await Promise.all(
    oidcClients(env).map(async (client) => ({
      client,
      known: await filterSignedInTo(env.DB, client.id, userIds),
    })),
  );
  const deliveries = perClient.flatMap(({ client, known }) =>
    known.map(async (userId) => {
      const body = new URLSearchParams({ logout_token: await logoutToken(client, issuer, userId) });
      const delivery = await deliverWithRetries(
        client.backchannelLogoutUri,
        { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body },
        deps,
      );
      if (delivery.ok) await delivery.response.body?.cancel();
      else
        console.error(`Back-channel logout to ${client.id} failed`, {
          userId,
          status: delivery.status,
          error: delivery.error,
        });
    }),
  );
  await Promise.all(deliveries);
}
