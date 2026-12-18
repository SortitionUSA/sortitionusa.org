import {
  createSessionRecord,
  deleteAllSessionsForUser,
  deleteSession,
  getValidSession,
  needsSlidingRefresh,
  refreshSession,
  SESSION_TTL_DAYS,
} from "../db/sessions";
import { getUserById } from "../db/users";
import type { SessionRow, UserRow } from "../db/types";
import { rememberBrowser } from "./rememberedBrowser";
import { hostOnlyCookie, type Cookies } from "./cookieOptions";
import { generateToken, hashToken } from "./tokens";

export const SESSION_COOKIE_NAME = "__Host-session";

/** No `Domain` attribute set: the cookie is host-only, scoped to the exact
 * subdomain that issued it. This is deliberate — see the SSO handoff flow in
 * ./sso.ts for how cross-subdomain access is granted instead of widening this
 * cookie's scope. */
function setSessionCookie(cookies: Cookies, rawToken: string): void {
  cookies.set(
    SESSION_COOKIE_NAME,
    rawToken,
    hostOnlyCookie({ path: "/", maxAgeSeconds: SESSION_TTL_DAYS * 24 * 60 * 60 }),
  );
}

/**
 * Clearing a `__Host-` cookie needs the same attributes that were required to
 * set it: a browser applies the prefix rules to *every* Set-Cookie for that
 * name, so a deletion missing `Secure` or `Path=/` is rejected outright and
 * the cookie stays. Silently — a logout that appears to work and doesn't.
 */
function clearSessionCookie(cookies: Cookies): void {
  cookies.delete(SESSION_COOKIE_NAME, hostOnlyCookie({ path: "/" }));
}

/**
 * Starts a session and, in the same step, records the browser as belonging to
 * this user.
 *
 * The two are deliberately not separable. /api/auth/verify skips its sign-in
 * confirmation when the remembered marker names the account on the incoming
 * link, and that shortcut is only sound while "a browser holding a session is
 * remembered as that same session's user" holds — otherwise a stale marker
 * could wave a link past an active session belonging to someone else. Pairing
 * the writes at every call site would leave that invariant one forgotten line
 * away from breaking, so there is only one call site: this one.
 */
export async function establishSession(
  db: D1Database,
  cookies: Cookies,
  userId: string,
  host: string,
): Promise<void> {
  const rawToken = generateToken();
  const hashed = await hashToken(rawToken);
  await createSessionRecord(db, userId, host, hashed);
  setSessionCookie(cookies, rawToken);
  await rememberBrowser(db, cookies, userId);
}

export interface LoadedSession {
  session: SessionRow;
  user: UserRow;
}

export async function loadSession(
  db: D1Database,
  cookies: Cookies,
  host: string,
  ctx: { waitUntil: (p: Promise<unknown>) => void },
): Promise<LoadedSession | null> {
  const raw = cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) return null;

  const hashed = await hashToken(raw);
  const session = await getValidSession(db, hashed, host);
  if (!session) {
    clearSessionCookie(cookies);
    return null;
  }

  const user = await getUserById(db, session.user_id);
  if (!user) {
    clearSessionCookie(cookies);
    return null;
  }

  if (needsSlidingRefresh(session)) {
    ctx.waitUntil(refreshSession(db, session.id));
    // The browser drops the cookie at its own Max-Age, whatever the row says.
    setSessionCookie(cookies, raw);
  }

  return { session, user };
}

export async function destroySession(db: D1Database, cookies: Cookies): Promise<void> {
  const raw = cookies.get(SESSION_COOKIE_NAME)?.value;
  if (raw) {
    const hashed = await hashToken(raw);
    await deleteSession(db, hashed);
  }
  clearSessionCookie(cookies);
}

/**
 * Signs `userId` out everywhere, and drops this host's cookie.
 *
 * The other hosts keep their cookies until they're next visited, which is
 * harmless: the rows behind them are gone, so loadSession() rejects and clears
 * them on sight. See deleteAllSessionsForUser() for why logout can't be
 * per-host any more.
 */
export async function destroyAllSessions(db: D1Database, cookies: Cookies, userId: string): Promise<void> {
  await deleteAllSessionsForUser(db, userId);
  clearSessionCookie(cookies);
}
