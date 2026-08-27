import { env } from "cloudflare:workers";
import type { APIContext, APIRoute } from "astro";
import { peekMagicLink, verifyMagicLink } from "../../../lib/auth/magicLink";
import { accountSwitchPrompt } from "../../../lib/auth/accountSwitch";
import { rememberedEmail } from "../../../lib/auth/rememberedBrowser";
import { establishSession } from "../../../lib/auth/session";

function redirectTo(path: string): Response {
  return new Response(null, { status: 302, headers: { Location: path } });
}

async function completeVerification(context: APIContext, token: string): Promise<Response> {
  const { locals, cookies, request } = context;
  const db = env.DB;
  const result = await verifyMagicLink(db, token);
  const host = request.headers.get("host") ?? "";
  const homePath = locals.tenant.kind === "global" ? "/" : "/admin";

  if (result.outcome === "invalid") return redirectTo("/login?error=invalid_token");

  // Also records the browser as this user's, so the confirmation above isn't
  // asked again on it next time — see establishSession().
  await establishSession(db, cookies, result.user.id, host);

  if (result.outcome === "signed_up" && result.membershipPending) {
    return redirectTo("/signup/pending");
  }
  return redirectTo(result.outcome === "signed_up" ? "/admin" : homePath);
}

/**
 * Redeeming a link is a GET, which no origin check covers, so the request
 * proves only that *someone* got this browser to follow the URL — never that
 * the visitor is the person the link was mailed to. Treating "arrived with a
 * valid token" as consent is what login CSRF exploits: an attacker requests a
 * link for their own account, never follows it, and gets a victim to open it.
 *
 * So no session is established straight off a GET. The visitor confirms
 * first, on a POST, where `security.checkOrigin` applies — and the token is
 * left unconsumed until they do.
 *
 * The exception is a browser that has already proven it belongs to the
 * account on the token: either it currently holds that account's session, or
 * it presents a remembered-browser cookie we issued to that account after a
 * previous login (see ../../../lib/auth/rememberedBrowser.ts). Neither can be
 * arranged by an attacker for a victim's browser, so skipping the click there
 * gives nothing away — and it keeps the confirmation off the routine path of
 * anyone logging back in where they logged in before.
 */
export const GET: APIRoute = async (context) => {
  const token = context.url.searchParams.get("token");
  if (!token) return redirectTo("/login?error=invalid_token");

  const pending = await peekMagicLink(env.DB, token);
  // Unknown/expired/spent tokens fall through to the normal invalid-token
  // path rather than revealing anything through a confirmation page.
  if (!pending) return completeVerification(context, token);

  const target = pending.email.toLowerCase();
  const current = context.locals.user;

  // Equivalent to OR-ing the two signals, because establishSession() keeps a
  // session and its remembered marker naming the same user — so whenever
  // `current` exists the marker agrees with it and adds nothing. Written as a
  // fallback rather than an OR so that stays true by structure and not by
  // coincidence: if the marker ever did drift (a browser dropping one cookie
  // and not the other), an active session still speaks only for itself rather
  // than a stale marker waving a link past it.
  const recognized = current
    ? current.email.toLowerCase() === target
    : (await rememberedEmail(env.DB, context.cookies))?.toLowerCase() === target;

  if (!recognized) {
    return accountSwitchPrompt({
      action: "/api/auth/verify",
      token,
      currentEmail: current?.email ?? null,
      incomingEmail: pending.email,
      cancelPath: current ? (context.locals.tenant.kind === "global" ? "/" : "/admin") : "/login",
    });
  }

  return completeVerification(context, token);
};

/** The confirmed half of the flow above. Astro's `security.checkOrigin`
 * (astro.config.mjs) rejects cross-origin form posts here, so reaching this
 * handler means the submission came from our own confirmation page. */
export const POST: APIRoute = async (context) => {
  const form = await context.request.formData();
  const token = String(form.get("token") ?? "");
  if (!token) return redirectTo("/login?error=invalid_token");

  return completeVerification(context, token);
};
