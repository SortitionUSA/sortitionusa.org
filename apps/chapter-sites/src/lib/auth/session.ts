import type { AstroCookies } from "astro";
import {
  createSessionRecord,
  deleteSession,
  getValidSession,
  needsSlidingRefresh,
  refreshSession,
} from "../db/sessions";
import { getUserById } from "../db/users";
import type { SessionRow, UserRow } from "../db/types";
import { generateToken, hashToken } from "./tokens";

export const SESSION_COOKIE_NAME = "session";

/** No `Domain` attribute set: the cookie is host-only, scoped to the exact
 * subdomain that issued it. This is deliberate — see the SSO handoff flow in
 * ./sso.ts for how cross-subdomain access is granted instead of widening this
 * cookie's scope. */
function sessionCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export async function establishSession(
  db: D1Database,
  cookies: AstroCookies,
  userId: string,
  host: string,
): Promise<void> {
  const rawToken = generateToken();
  const hashed = await hashToken(rawToken);
  await createSessionRecord(db, userId, host, hashed);
  cookies.set(SESSION_COOKIE_NAME, rawToken, sessionCookieOptions(30 * 24 * 60 * 60));
}

export interface LoadedSession {
  session: SessionRow;
  user: UserRow;
}

export async function loadSession(
  db: D1Database,
  cookies: AstroCookies,
  host: string,
  ctx: { waitUntil: (p: Promise<unknown>) => void },
): Promise<LoadedSession | null> {
  const raw = cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) return null;

  const hashed = await hashToken(raw);
  const session = await getValidSession(db, hashed, host);
  if (!session) {
    cookies.delete(SESSION_COOKIE_NAME, { path: "/" });
    return null;
  }

  const user = await getUserById(db, session.user_id);
  if (!user) {
    cookies.delete(SESSION_COOKIE_NAME, { path: "/" });
    return null;
  }

  if (needsSlidingRefresh(session)) {
    ctx.waitUntil(refreshSession(db, session.id));
  }

  return { session, user };
}

export async function destroySession(db: D1Database, cookies: AstroCookies): Promise<void> {
  const raw = cookies.get(SESSION_COOKIE_NAME)?.value;
  if (raw) {
    const hashed = await hashToken(raw);
    await deleteSession(db, hashed);
  }
  cookies.delete(SESSION_COOKIE_NAME, { path: "/" });
}
