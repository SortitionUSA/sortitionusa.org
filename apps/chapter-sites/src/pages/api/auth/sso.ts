import { env } from "cloudflare:workers";
import type { APIContext, APIRoute } from "astro";
import type { AstroCookies } from "astro";
import { peekSsoHandoff, redeemSsoHandoff } from "../../../lib/auth/sso";
import { accountSwitchPrompt } from "../../../lib/auth/accountSwitch";
import { clearHandoffNonce, readHandoffNonce } from "../../../lib/auth/handoffNonce";
import { consumeAlignmentTicket, stampChapterAlignment } from "../../../lib/auth/alignment";
import { rememberedEmail } from "../../../lib/auth/rememberedBrowser";
import { destroySession, establishSession } from "../../../lib/auth/session";
import { getUserById } from "../../../lib/db/users";
import { hashToken } from "../../../lib/auth/tokens";
import { safeReturnPath, tenantCspSource } from "../../../lib/tenant/urls";

function redirectTo(path: string): Response {
  return new Response(null, { status: 302, headers: { Location: path } });
}

/**
 * A handoff that can't be redeemed still counts as an alignment attempt: the
 * stamp is what stops the middleware bouncing this browser straight back out
 * to the global host on the very next request.
 */
function invalidHandoff(cookies: AstroCookies): Response {
  stampChapterAlignment(cookies);
  return redirectTo("/login?error=invalid_handoff");
}

async function completeHandoff(
  context: APIContext,
  token: string,
  nonce: string,
  hashedToken: string,
  returnPath: string,
): Promise<Response> {
  const { locals, cookies, request } = context;
  if (locals.tenant.kind !== "chapter") return invalidHandoff(cookies);

  const result = await redeemSsoHandoff(env.DB, token, nonce);
  if (!result || result.targetChapterId !== locals.tenant.chapter.id) return invalidHandoff(cookies);

  const host = request.headers.get("host") ?? "";
  // A completed handoff proves this browser belongs to the account just as
  // well as a magic link does, and establishSession() remembers it on that
  // same footing — so a later magic link on this subdomain won't re-ask.
  await establishSession(env.DB, cookies, result.userId, host);
  clearHandoffNonce(cookies, host, env.ROOT_DOMAIN, hashedToken);
  // This chapter is now in step with the global host, whatever brought the
  // browser here. Without the stamp an automatic alignment would repeat on
  // the very next request.
  stampChapterAlignment(cookies);

  return redirectTo(returnPath);
}

/**
 * Redeems a handoff minted on the global host, or applies the answer it sent
 * instead of one. Three things guard it, because the URL travels through a
 * redirect and a GET carries no origin check:
 *
 *  - the nonce cookie, which only the browser that requested the handoff
 *    has. Without it the URL alone would log in whoever opened it, so an
 *    attacker could mint a handoff for their own account and hand the link to
 *    someone else to silently take over their browser's session.
 *  - the alignment ticket, which does the same job for the two answers that
 *    carry no token and end a session (see ../../../lib/auth/alignment.ts).
 *  - a confirmation step when this browser is, or was last, somebody else.
 */
export const GET: APIRoute = async (context) => {
  const { url, cookies, locals } = context;
  if (locals.tenant.kind !== "chapter") return invalidHandoff(cookies);

  const returnPath = safeReturnPath(url.searchParams.get("return"));
  const state = url.searchParams.get("state");

  // "the global host has nobody signed in" and "not this account, not here"
  // both mean the same thing locally: whatever session this chapter is
  // holding is no longer backed by anything, so it goes. Stamping either way
  // is what stops the next request bouncing straight back out again.
  if (state === "signed_out" || state === "denied") {
    if (!consumeAlignmentTicket(cookies, url.searchParams.get("ticket"))) return invalidHandoff(cookies);
    await destroySession(env.DB, cookies);
    stampChapterAlignment(cookies);
    return redirectTo(returnPath);
  }

  const token = url.searchParams.get("token");
  if (!token) return invalidHandoff(cookies);
  const hashedToken = await hashToken(token);
  const nonce = readHandoffNonce(cookies, hashedToken);
  if (!nonce) return invalidHandoff(cookies);

  const pending = await peekSsoHandoff(env.DB, token, nonce);
  if (!pending || pending.targetChapterId !== locals.tenant.chapter.id) return invalidHandoff(cookies);

  const current = locals.user;
  // Alignment arrives unbidden, so "is this the same person?" can't only ask
  // about a live session here: a shared browser that was last used on this
  // chapter by someone else usually has no session at all by the time the
  // global host hands it over. The remembered marker is the same signal
  // /api/auth/verify uses for exactly this reason, and it's host-only, so it
  // speaks for this chapter rather than for the global host.
  const previous = current ? null : await rememberedEmail(env.DB, cookies);
  const incoming = await getUserById(env.DB, pending.userId);
  if (!incoming) return invalidHandoff(cookies);

  const recognized = current
    ? current.id === pending.userId
    : previous === null || previous.toLowerCase() === incoming.email.toLowerCase();

  if (!recognized) {
    // The ticket is spent by the prompt rather than the POST below, which
    // carries its own origin check.
    consumeAlignmentTicket(cookies, url.searchParams.get("ticket"));
    return accountSwitchPrompt({
      tenantCspSource: tenantCspSource(url, env.ROOT_DOMAIN),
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
      currentEmail: current?.email ?? null,
      incomingEmail: incoming.email,
      cancelPath: returnPath,
      extraFields: { return: returnPath },
      // Chapter-side, unlike verify.ts — so the confirmation is themed like
      // the site the visitor is being handed back to.
      accentKey: locals.tenant.chapter.theme_accent_key,
    });
  }

  return completeHandoff(context, token, nonce, hashedToken, returnPath);
};

/** The confirmed half of the flow above — see the note on verify.ts's POST. */
export const POST: APIRoute = async (context) => {
  const { cookies } = context;
  const form = await context.request.formData();
  const token = String(form.get("token") ?? "");
  if (!token || context.locals.tenant.kind !== "chapter") return invalidHandoff(cookies);

  const hashedToken = await hashToken(token);
  const nonce = readHandoffNonce(cookies, hashedToken);
  if (!nonce) return invalidHandoff(cookies);

  return completeHandoff(
    context,
    token,
    nonce,
    hashedToken,
    safeReturnPath(String(form.get("return") ?? "/")),
  );
};
