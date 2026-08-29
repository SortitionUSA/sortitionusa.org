import type { AstroCookies } from "astro";
import {
  createRememberedBrowser,
  deleteRememberedBrowser,
  getRememberedBrowser,
} from "../db/rememberedBrowsers";
import { getUserById } from "../db/users";
import { generateToken, hashToken } from "./tokens";
import { hostOnlyCookie } from "./cookieOptions";

export const REMEMBERED_BROWSER_COOKIE_NAME = "__Host-remembered_browser";

/** 400 days is the ceiling browsers actually honour (Chrome clamps anything
 * longer), so this is "forever" in practice. Re-issued on every login, which
 * rolls the window forward for anyone who keeps using the browser. */
const REMEMBER_MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

/** Host-only, matching the session cookie: each subdomain remembers its own
 * visitors, and nothing here needs to cross between chapters. httpOnly is
 * load-bearing rather than hygiene — this value decides whether the sign-in
 * confirmation is shown, so script must not be able to write it. */
const cookieOptions = () => hostOnlyCookie({ path: "/" });

/**
 * The email this browser last completed a login as, or null if it holds no
 * (or a stale) marker.
 *
 * Returns an email rather than an id so callers can compare against a magic
 * link's target before the corresponding user necessarily exists — a signup
 * link has an address but no row yet.
 */
export async function rememberedEmail(db: D1Database, cookies: AstroCookies): Promise<string | null> {
  const raw = cookies.get(REMEMBERED_BROWSER_COOKIE_NAME)?.value;
  if (!raw) return null;

  const row = await getRememberedBrowser(db, await hashToken(raw));
  if (!row) return null;

  // The row can outlive its user (account deleted); treat that as unrecognized.
  const user = await getUserById(db, row.user_id);
  return user?.email ?? null;
}

/**
 * Records this browser as belonging to `userId`, replacing any previous
 * marker. Call only after a login has actually completed — issuing one at any
 * other point would let an unproven association skip the confirmation later.
 */
export async function rememberBrowser(db: D1Database, cookies: AstroCookies, userId: string): Promise<void> {
  const previous = cookies.get(REMEMBERED_BROWSER_COOKIE_NAME)?.value;
  if (previous) await deleteRememberedBrowser(db, await hashToken(previous));

  const raw = generateToken();
  await createRememberedBrowser(db, await hashToken(raw), userId);
  cookies.set(REMEMBERED_BROWSER_COOKIE_NAME, raw, {
    ...cookieOptions(),
    maxAge: REMEMBER_MAX_AGE_SECONDS,
  });
}
