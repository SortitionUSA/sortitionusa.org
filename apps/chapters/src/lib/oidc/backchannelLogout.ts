import { generateToken } from "../auth/tokens";
import { filterSignedInTo } from "../db/oidc";
import { getUserRoles, revokeRole } from "../db/roles";
import type { Role } from "../db/types";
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

/**
 * Waits before each retry. A wiki asleep in its container, or starting, may
 * fail the first attempt; three in all, each cut off after
 * ATTEMPT_TIMEOUT_MS, take 20 seconds at most, well inside the 30 a Worker
 * keeps running after its response (`waitUntil`). Past them the logout is
 * given up, and the session lasts until it idles out.
 */
const RETRY_DELAYS_MS = [1_000, 4_000];
const ATTEMPT_TIMEOUT_MS = 5_000;

/** Refusals worth asking again after: the request timing out, or too many at once. */
const RETRYABLE_REFUSALS = new Set([408, 429]);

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

export interface DeliveryDeps {
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
}

const realDeps: DeliveryDeps = {
  fetch: (input, init) => fetch(input, init),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/**
 * Ends every session each of `userIds` has with every client they have
 * signed in to, retrying a delivery that fails to arrive. Most 4xx answers
 * are the client refusing the token, which asking again won't change, so
 * only RETRYABLE_REFUSALS are. Only someone the client knows is sent one: the wiki answers a
 * person it has never seen with a 500. Never throws: it runs after the
 * response, with nobody to tell.
 */
export async function endClientSessions(
  env: OidcClientEnv & { DB: D1Database },
  issuer: string,
  userIds: string[],
  deps: DeliveryDeps = realDeps,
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
      for (let attempt = 0; ; attempt++) {
        let status: number | null = null;
        let error: string | undefined;
        try {
          const response = await deps.fetch(client.backchannelLogoutUri, {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body,
            signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
          });
          status = response.status;
          if (response.ok) return;
        } catch (thrown) {
          // Unreachable or timed out: worth another attempt.
          error = thrown instanceof Error ? thrown.message : String(thrown);
        }
        const delay = RETRY_DELAYS_MS[attempt];
        const final = status !== null && status < 500 && !RETRYABLE_REFUSALS.has(status);
        if (final || delay === undefined) {
          console.error(`Back-channel logout to ${client.id} failed`, { userId, status, error });
          return;
        }
        await deps.sleep(delay);
      }
    }),
  );
  await Promise.all(deliveries);
}
