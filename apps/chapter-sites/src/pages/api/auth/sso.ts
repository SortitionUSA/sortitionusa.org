import { env } from "cloudflare:workers";
import type { APIContext, APIRoute } from "astro";
import { peekSsoHandoff, redeemSsoHandoff } from "../../../lib/auth/sso";
import { accountSwitchPrompt } from "../../../lib/auth/accountSwitch";
import { clearHandoffNonce, readHandoffNonce } from "../../../lib/auth/handoffNonce";
import { establishSession } from "../../../lib/auth/session";
import { getUserById } from "../../../lib/db/users";

function invalidHandoff(): Response {
  return new Response(null, { status: 302, headers: { Location: "/login?error=invalid_handoff" } });
}

async function completeHandoff(context: APIContext, token: string, nonce: string): Promise<Response> {
  const { locals, cookies, request } = context;
  if (locals.tenant.kind !== "chapter") return invalidHandoff();

  const result = await redeemSsoHandoff(env.DB, token, nonce);
  if (!result || result.targetChapterId !== locals.tenant.chapter.id) return invalidHandoff();

  const host = request.headers.get("host") ?? "";
  // A completed handoff proves this browser belongs to the account just as
  // well as a magic link does, and establishSession() remembers it on that
  // same footing — so a later magic link on this subdomain won't re-ask.
  await establishSession(env.DB, cookies, result.userId, host);
  clearHandoffNonce(cookies, host, env.ROOT_DOMAIN, locals.tenant.chapter.id);

  return new Response(null, { status: 302, headers: { Location: "/admin" } });
}

/**
 * Redeems a handoff minted by /api/handoff/[chapterId]. Two things guard it,
 * because the URL travels through a redirect and a GET carries no origin
 * check:
 *
 *  - the nonce cookie, which only the browser that requested the handoff
 *    has. Without it the URL alone would log in whoever opened it, so an
 *    attacker could mint a handoff for their own account and hand the link to
 *    someone else to silently take over their browser's session.
 *  - a confirmation step when this browser is already signed in as somebody
 *    different, so even a same-browser redemption can't quietly swap accounts.
 */
export const GET: APIRoute = async (context) => {
  const token = context.url.searchParams.get("token");
  if (!token || context.locals.tenant.kind !== "chapter") return invalidHandoff();
  const nonce = readHandoffNonce(context.cookies, context.locals.tenant.chapter.id);
  if (!nonce) return invalidHandoff();

  const pending = await peekSsoHandoff(env.DB, token, nonce);
  if (!pending || pending.targetChapterId !== context.locals.tenant.chapter.id) return invalidHandoff();

  const current = context.locals.user;
  if (current && current.id !== pending.userId) {
    const incoming = await getUserById(env.DB, pending.userId);
    if (!incoming) return invalidHandoff();
    return accountSwitchPrompt({
      action: "/api/auth/sso",
      token,
      currentEmail: current.email,
      incomingEmail: incoming.email,
      cancelPath: "/admin",
    });
  }

  return completeHandoff(context, token, nonce);
};

/** The confirmed half of the flow above — see the note on verify.ts's POST. */
export const POST: APIRoute = async (context) => {
  const form = await context.request.formData();
  const token = String(form.get("token") ?? "");
  if (!token || context.locals.tenant.kind !== "chapter") return invalidHandoff();
  const nonce = readHandoffNonce(context.cookies, context.locals.tenant.chapter.id);
  if (!nonce) return invalidHandoff();

  return completeHandoff(context, token, nonce);
};
