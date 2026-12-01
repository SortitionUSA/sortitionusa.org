import { env } from "cloudflare:workers";
import type { APIContext, APIRoute } from "astro";
import { peekMagicLink, verifyMagicLink } from "../../../lib/auth/magicLink";
import { accountSwitchPrompt } from "../../../lib/auth/accountSwitch";
import { rememberedEmail } from "../../../lib/auth/rememberedBrowser";
import { establishSession } from "../../../lib/auth/session";
import { stampGlobalAuthEvent } from "../../../lib/auth/alignment";
import { issueSsoHandoff } from "../../../lib/auth/sso";
import { setHandoffNonce } from "../../../lib/auth/handoffNonce";
import { getChapterById } from "../../../lib/db/chapters";
import { safeReturnPath, tenantCspSource } from "../../../lib/tenant/urls";

function redirectTo(path: string): Response {
  return new Response(null, { status: 302, headers: { Location: path } });
}

/**
 * Hands a freshly signed-in browser on to the chapter it came from.
 *
 * The alignment the chapter would perform on its own would get here too, one
 * extra round trip later; minting directly is the same handoff, sooner. A
 * chapter that has gone away, or that this account may not be in, just leaves
 * the visitor on the global host rather than failing the login.
 */
/** The URL of `path` on a chapter, or null if it isn't servable. */
async function chapterUrl(context: APIContext, chapterId: string, path: string): Promise<string | null> {
  const chapter = await getChapterById(env.DB, chapterId);
  if (!chapter || chapter.status !== "active") return null;
  return `${context.locals.origins.chapter(chapter.slug)}${path}`;
}

async function handOffToChapter(
  context: APIContext,
  userId: string,
  chapterId: string,
  path: string,
): Promise<Response | null> {
  const chapter = await getChapterById(env.DB, chapterId);
  if (!chapter || chapter.status !== "active") return null;

  const issued = await issueSsoHandoff(env.DB, userId, chapter.id);
  if (!issued) return null;

  const host = context.request.headers.get("host") ?? "";
  setHandoffNonce(context.cookies, issued.nonce, host, env.ROOT_DOMAIN, issued.hashedToken);

  const origin = context.locals.origins.chapter(chapter.slug);
  const params = new URLSearchParams({ token: issued.token, return: path });
  return redirectTo(`${origin}/api/auth/sso?${params}`);
}

async function completeVerification(context: APIContext, token: string): Promise<Response> {
  const { cookies, request } = context;
  const db = env.DB;
  const result = await verifyMagicLink(db, token);

  if (result.outcome === "invalid") return redirectTo("/login?error=invalid_token");

  const host = request.headers.get("host") ?? "";
  // Also records the browser as this user's, so the confirmation above isn't
  // asked again on it next time — see establishSession().
  await establishSession(db, cookies, result.user.id, host);
  // Every chapter learns about this login by comparing against this stamp.
  stampGlobalAuthEvent(cookies, host, env.ROOT_DOMAIN);

  if (result.returnChapterId) {
    // An approval-required signup has no role on the chapter yet, so there is
    // no handoff to mint — and nothing for a session there to unlock. The
    // "your request is pending" page is public, so send them to read it.
    if (result.outcome === "signed_up" && result.membershipPending) {
      const waiting = await chapterUrl(context, result.returnChapterId, "/signup/pending");
      if (waiting) return redirectTo(waiting);
    } else {
      const handoff = await handOffToChapter(context, result.user.id, result.returnChapterId, "/");
      if (handoff) return handoff;
    }
  }

  // A login started here comes back to the page that started it. Checked
  // again on the way out, so a row written by anything else still can't
  // name more than a path of ours.
  if (result.outcome === "logged_in" && result.returnPath) {
    return redirectTo(safeReturnPath(result.returnPath));
  }
  return redirectTo("/");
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
 *
 * Only reachable on the global host: all authentication happens there now, and
 * a chapter's /login and /signup are redirects to it (docs/auth.md).
 */
export const GET: APIRoute = async (context) => {
  if (context.locals.tenant.kind !== "global") return new Response("Not found", { status: 404 });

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
      tenantCspSource: tenantCspSource(context.url, env.ROOT_DOMAIN),
      action: "/api/auth/verify",
      token,
      currentEmail: current?.email ?? null,
      incomingEmail: pending.email,
      cancelPath: current ? "/" : "/login",
    });
  }

  return completeVerification(context, token);
};

/** The confirmed half of the flow above. Astro's `security.checkOrigin`
 * (astro.config.mjs) rejects cross-origin form posts here, so reaching this
 * handler means the submission came from our own confirmation page. */
export const POST: APIRoute = async (context) => {
  if (context.locals.tenant.kind !== "global") return new Response("Not found", { status: 404 });

  const form = await context.request.formData();
  const token = String(form.get("token") ?? "");
  if (!token) return redirectTo("/login?error=invalid_token");

  return completeVerification(context, token);
};
