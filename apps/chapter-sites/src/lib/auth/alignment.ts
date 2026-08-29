/**
 * Session alignment: how a chapter subdomain decides whether it needs to go
 * ask the global admin host who — if anyone — is signed in.
 *
 * A chapter cannot read the global host's session cookie; that cookie is
 * host-only on purpose (./session.ts). So two timestamps stand in for it:
 *
 *  - the *hint*, written on the global host whenever a login or logout happens
 *    there, and readable by every tenant because it carries a `Domain`;
 *  - the chapter *stamp*, host-only, written by each chapter whenever it last
 *    aligned itself — including when it merely tried and was turned away.
 *
 * A chapter needs to align when the global host has had an auth event the
 * chapter hasn't reacted to yet, which is exactly "the hint is newer than my
 * stamp". Everything else falls out of that: a browser that has never signed
 * in anywhere carries no hint and never leaves the chapter, so public pages
 * and crawlers are untouched; a failed or refused alignment still moves the
 * stamp, so it cannot loop.
 *
 * Neither value is a credential and neither is trusted for authority. Both are
 * written by this Worker (one clock), but a determined user can still edit
 * them — and gains nothing by it. Forging a newer stamp only suppresses
 * alignment, which keeps you signed out; forging a hint only provokes a bounce
 * to the global host, which mints nothing unless its own session cookie is
 * there. See src/pages/api/auth/align.ts, which is where the real check lives.
 */

import type { AstroCookies } from "astro";
import { crossSubdomainCookieOptions } from "./crossSubdomainCookie";
import { hostOnlyCookie } from "./cookieOptions";
import { nowStamp } from "./alignmentPolicy";

export {
  ADMIN_ALIGNMENT_MAX_AGE_SECONDS,
  DEFAULT_ALIGNMENT_MAX_AGE_SECONDS,
  nowStamp,
  shouldAlign,
  type AlignmentInputs,
} from "./alignmentPolicy";

/**
 * Domain-scoped: the global host's last login/logout, readable by chapters.
 * `__Secure-` rather than `__Host-` precisely because it carries a `Domain` —
 * a `__Host-` cookie may not, which is the guarantee the stamp below wants and
 * this one cannot have.
 */
export const SSO_HINT_COOKIE = "__Secure-sso_hint";

/** Host-only: this chapter's last alignment (or attempt). */
export const ALIGNMENT_STAMP_COOKIE = "__Host-sso_aligned";

/**
 * Both stamps outlive the sessions they describe, deliberately.
 *
 * A hint that expires with the session would vanish at exactly the moment it
 * has something to say — "the global host is signed out" is a fact worth
 * keeping, and an absent hint is a much weaker signal than a stale one (see
 * shouldAlign). 400 days is the ceiling browsers honour.
 */
const STAMP_MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

function readStamp(cookies: AstroCookies, name: string): number | null {
  const raw = cookies.get(name)?.value;
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

export function readHintStamp(cookies: AstroCookies): number | null {
  return readStamp(cookies, SSO_HINT_COOKIE);
}

export function readAlignmentStamp(cookies: AstroCookies): number | null {
  return readStamp(cookies, ALIGNMENT_STAMP_COOKIE);
}

/**
 * Records an auth event on the global host. Call after *every* login and
 * logout there and nowhere else: a chapter that never learns of an event stays
 * out of step until its max-age backstop fires, and one that learns of a
 * non-event bounces for nothing.
 *
 * Note this is a stamp on logout too, never a delete. An absent hint means
 * "this browser has never authenticated", which is the one state that tells a
 * chapter to do nothing at all — clearing the cookie on logout would say
 * exactly the wrong thing.
 */
export function stampGlobalAuthEvent(cookies: AstroCookies, host: string, rootDomain: string): void {
  cookies.set(SSO_HINT_COOKIE, String(nowStamp()), {
    ...crossSubdomainCookieOptions(host, rootDomain, "/"),
    maxAge: STAMP_MAX_AGE_SECONDS,
  });
}

/**
 * Records that this chapter has aligned itself with the global host.
 *
 * Written *before* the browser leaves for the global host, not after it comes
 * back: an alignment that never completes — the global host says "nobody is
 * signed in", or refuses this chapter, or is simply unreachable — must still
 * count as tried, or the next request bounces again forever.
 */
export function stampChapterAlignment(cookies: AstroCookies): void {
  cookies.set(
    ALIGNMENT_STAMP_COOKIE,
    String(nowStamp()),
    hostOnlyCookie({ path: "/", maxAgeSeconds: STAMP_MAX_AGE_SECONDS }),
  );
}

/**
 * A one-shot value tying an alignment *result* back to the bounce that asked
 * for it.
 *
 * The global host answers a bounce with one of three redirects back to the
 * chapter, and two of them — "nobody is signed in" and "this account may not
 * be here" — end the chapter's session. Acting on those from a bare GET would
 * make `/api/auth/sso?state=signed_out` a URL anyone could hand a signed-in
 * user to log them out; the successful leg is already unforgeable because it
 * needs the handoff nonce, but these two carry no token at all.
 *
 * So the chapter mints this before it leaves, keeps it in a host-only httpOnly
 * cookie an attacker can neither read nor set, and only honours a result that
 * echoes it back. Like the handoff nonce it authenticates nothing by itself —
 * it only proves this browser started the round trip it's finishing.
 */
// `__Secure-` because it is path-scoped to the endpoint that reads it, and
// `__Host-` requires `Path=/`. Host-only either way, just not browser-enforced.
export const ALIGNMENT_TICKET_COOKIE = "__Secure-sso_align_ticket";

const TICKET_MAX_AGE_SECONDS = 180;

const ticketCookieOptions = () => hostOnlyCookie({ path: "/api/auth/sso" });

export function issueAlignmentTicket(cookies: AstroCookies): string {
  const ticket = crypto.randomUUID();
  cookies.set(ALIGNMENT_TICKET_COOKIE, ticket, {
    ...ticketCookieOptions(),
    maxAge: TICKET_MAX_AGE_SECONDS,
  });
  return ticket;
}

export function consumeAlignmentTicket(cookies: AstroCookies, presented: string | null): boolean {
  const held = cookies.get(ALIGNMENT_TICKET_COOKIE)?.value ?? null;
  cookies.delete(ALIGNMENT_TICKET_COOKIE, ticketCookieOptions());
  if (!held || !presented) return false;
  // Constant-time isn't warranted: both halves are already in this browser's
  // possession, and a mismatch costs an attacker nothing to retry.
  return held === presented;
}
