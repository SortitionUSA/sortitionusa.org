import type { Cookies } from "./cookieOptions";
import type { HandoffTarget } from "./sso";
import { peekSsoHandoff, redeemSsoHandoff } from "./sso";
import { accountSwitchPrompt } from "./accountSwitch";
import { clearHandoffNonce, readHandoffNonce } from "./handoffNonce";
import { consumeAlignmentTicket, stampAlignment } from "./alignment";
import { rememberedEmail } from "./rememberedBrowser";
import { destroySession, establishSession } from "./session";
import { hashToken } from "./tokens";
import { getUserById } from "../db/users";
import type { UserRow } from "../db/types";
import { safeReturnPath } from "../tenant/returnPath";

/** The request a handoff arrives on: a chapter's or the main website's /api/auth/sso. */
export interface HandoffRequest {
  db: D1Database;
  rootDomain: string;
  url: URL;
  request: Request;
  cookies: Cookies;
  /** Who this host has signed in now, if anyone. */
  user: UserRow | null;
}

/** What differs between the sites that redeem a handoff. */
export interface HandoffSite {
  /** This site, which a token has to have been minted for. */
  here: HandoffTarget;
  /** Where a handoff that can't be redeemed sends the browser, given where it was going. */
  invalidLocation: (returnPath: string) => string;
  /** The account-switch prompt's form-action source: see accountSwitchPrompt. */
  cspSource: string;
  /** Where declining the switch goes; the page the visitor was heading for when omitted. */
  cancelPath?: string;
  /** The prompt's accent, as this site themes it. */
  accent?: string;
}

function redirectTo(location: string): Response {
  return new Response(null, { status: 302, headers: { Location: location } });
}

/**
 * A handoff that can't be redeemed still counts as an alignment attempt: the
 * stamp is what stops the middleware bouncing this browser straight back out
 * to the accounts host on the very next request.
 */
function invalidHandoff(from: HandoffRequest, site: HandoffSite, returnPath: string): Response {
  stampAlignment(from.cookies);
  return redirectTo(site.invalidLocation(returnPath));
}

async function completeHandoff(
  from: HandoffRequest,
  site: HandoffSite,
  token: { hashed: string; nonce: string },
  returnPath: string,
): Promise<Response> {
  const result = await redeemSsoHandoff(from.db, token.hashed, token.nonce, site.here);
  if (!result) return invalidHandoff(from, site, returnPath);

  const host = from.request.headers.get("host") ?? "";
  // A completed handoff proves this browser belongs to the account just as
  // well as a magic link does, and establishSession() remembers it on that
  // same footing — so a later magic link on this host won't re-ask.
  await establishSession(from.db, from.cookies, result.userId, host);
  clearHandoffNonce(from.cookies, host, from.rootDomain, token.hashed);
  // This site is now in step with the accounts host, whatever brought the
  // browser here. Without the stamp an automatic alignment would repeat on
  // the very next request.
  stampAlignment(from.cookies);

  return redirectTo(returnPath);
}

/**
 * GET /api/auth/sso, on a chapter or the main website: redeems a handoff
 * minted on the accounts host, or applies the answer it sent instead of one.
 * Three things guard it, because the URL travels through a redirect and a GET
 * carries no origin check:
 *
 *  - the nonce cookie, which only the browser that requested the handoff
 *    has. Without it the URL alone would log in whoever opened it, so an
 *    attacker could mint a handoff for their own account and hand the link to
 *    someone else to silently take over their browser's session.
 *  - the alignment ticket, which does the same job for the two answers that
 *    carry no token and end a session (./alignment.ts).
 *  - a confirmation step when this browser is, or was last, somebody else.
 */
export async function answerHandoff(from: HandoffRequest, site: HandoffSite): Promise<Response> {
  const { url, cookies, db, user } = from;
  const returnPath = safeReturnPath(url.searchParams.get("return"));
  const state = url.searchParams.get("state");

  // "the accounts host has nobody signed in" and "not this account, not here"
  // both mean the same thing locally: whatever session this site is holding
  // is no longer backed by anything, so it goes. Stamping either way is what
  // stops the next request bouncing straight back out again.
  if (state === "signed_out" || state === "denied") {
    if (!consumeAlignmentTicket(cookies, url.searchParams.get("ticket"))) {
      return invalidHandoff(from, site, returnPath);
    }
    await destroySession(db, cookies);
    stampAlignment(cookies);
    return redirectTo(returnPath);
  }

  const token = url.searchParams.get("token");
  if (!token) return invalidHandoff(from, site, returnPath);
  const hashed = await hashToken(token);
  const nonce = readHandoffNonce(cookies, hashed);
  if (!nonce) return invalidHandoff(from, site, returnPath);

  const pending = await peekSsoHandoff(db, hashed, nonce, site.here);
  if (!pending) return invalidHandoff(from, site, returnPath);

  // Alignment arrives unbidden, so "is this the same person?" can't only ask
  // about a live session here: a shared browser that was last used on this
  // site by someone else usually has no session at all by the time the
  // accounts host hands it over. The remembered marker is the same signal
  // /api/auth/verify uses for exactly this reason, and it's host-only, so it
  // speaks for this site rather than for the accounts host.
  const [previous, incoming] = await Promise.all([
    user ? null : rememberedEmail(db, cookies),
    getUserById(db, pending.userId),
  ]);
  if (!incoming) return invalidHandoff(from, site, returnPath);

  const recognized = user
    ? user.id === pending.userId
    : previous === null || previous.toLowerCase() === incoming.email.toLowerCase();

  if (!recognized) {
    // The ticket is spent by the prompt rather than the POST below, which
    // carries its own origin check.
    consumeAlignmentTicket(cookies, url.searchParams.get("ticket"));
    return accountSwitchPrompt({
      tenantCspSource: site.cspSource,
      action: "/api/auth/sso",
      token,
      // Deliberately not `?? previous`. Reaching here with no session means
      // `previous` is set and disagrees with the token, so falling back to it
      // would put a signed-out visitor in front of "You're currently signed
      // in as <someone else>" — three false claims (there is no session, it
      // isn't theirs, and continuing replaces nothing) and it hands whoever
      // is holding a shared browser the address of the person who used it
      // last. The marker's job is deciding *whether* to ask (above), not
      // naming anyone. Same value verify.ts passes, for the same reason.
      currentEmail: user?.email ?? null,
      incomingEmail: incoming.email,
      cancelPath: site.cancelPath ?? returnPath,
      extraFields: { return: returnPath },
      accent: site.accent,
    });
  }

  return completeHandoff(from, site, { hashed, nonce }, returnPath);
}

/**
 * POST /api/auth/sso: the confirmed half of the flow above, on a POST the
 * origin check covers — see the note on apps/chapters' verify.ts's POST.
 */
export async function answerConfirmedHandoff(from: HandoffRequest, site: HandoffSite): Promise<Response> {
  const form = await from.request.formData();
  const token = String(form.get("token") ?? "");
  const returnPath = safeReturnPath(String(form.get("return") ?? "/"));
  if (!token) return invalidHandoff(from, site, returnPath);

  const hashed = await hashToken(token);
  const nonce = readHandoffNonce(from.cookies, hashed);
  if (!nonce) return invalidHandoff(from, site, returnPath);

  return completeHandoff(from, site, { hashed, nonce }, returnPath);
}
