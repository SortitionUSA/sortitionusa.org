import { env } from "cloudflare:workers";
import type { APIContext, APIRoute } from "astro";
import { peekMagicLink, verifyMagicLink } from "@sortitionusa/accounts/auth/magicLink";
import { accountSwitchPrompt } from "@sortitionusa/accounts/auth/accountSwitch";
import { rememberedEmail } from "@sortitionusa/accounts/auth/rememberedBrowser";
import { establishSession } from "@sortitionusa/accounts/auth/session";
import { stampGlobalAuthEvent } from "@sortitionusa/accounts/auth/alignment";
import { handoffUrl, type HandoffFrom } from "@sortitionusa/accounts/auth/chapterHandoff";
import { getChapterById } from "@sortitionusa/accounts/db/chapters";
import { getUnfinishedJoin } from "@sortitionusa/accounts/db/joinProgress";
import { resumeJoinPath } from "@sortitionusa/accounts/accounts/join";
import { safeReturnPath, tenantCspSource } from "../../../lib/tenant/urls";
import {
  destinationOrigin,
  handoffTargetOf,
  recordedDestination,
  type Destination,
} from "../../../lib/tenant/destination";
import { syncContactLater } from "@sortitionusa/accounts/squarespace/contacts";

function redirectTo(path: string): Response {
  return new Response(null, { status: 302, headers: { Location: path } });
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

  const from: HandoffFrom = {
    db,
    cookies,
    host,
    rootDomain: env.ROOT_DOMAIN,
  };
  // Where to send the browser to land signed in on `destination`, at `path`.
  const handOff = (destination: Destination, path: string) =>
    handoffUrl(
      from,
      result.user.id,
      handoffTargetOf(destination),
      destinationOrigin(destination, context.locals.origins),
      path,
    );
  const toWebsite = async (path: string) =>
    redirectTo((await handOff({ kind: "website" }, path)) ?? `${context.locals.origins.website()}${path}`);

  // A sign-up proves an address and nothing more: becoming a member is the
  // next step, on the main website, with the chapter it started from. Handed
  // over signed in, rather than left to the website's alignment, which would
  // take another round trip through here to get there.
  if (result.outcome === "signed_up") {
    // A confirmed address joins the mailing list, named or not.
    syncContactLater(context.locals.cfContext, env, result.user.id, {
      acceptsMarketing: result.acceptsMarketing,
    });
    const chapter = result.chapterId ? await getChapterById(db, result.chapterId) : null;
    const join = `/join${chapter ? `?${new URLSearchParams({ chapter: chapter.slug })}` : ""}`;
    return toWebsite(join);
  }

  // News asked for by whoever filled in /join, which only the inbox's owner,
  // following this one link, consents to.
  if (result.acceptsMarketing) {
    syncContactLater(context.locals.cfContext, env, result.user.id, { acceptsMarketing: true });
  }

  // A join left before the end of its questionnaire carries on there, from a
  // login for any chapter or the website. One for a page here is left to
  // finish what it started: the wiki's sign-in request, say.
  if (result.returnSite || result.returnChapterId) {
    const unfinished = await getUnfinishedJoin(db, result.user.id);
    if (unfinished) return toWebsite(resumeJoinPath(unfinished));
  }

  // A login comes back to the page that started it, on the site that started
  // it. The path is checked again on the way out, so a row written by
  // anything else still can't name more than a page of ours.
  const returnPath = safeReturnPath(result.returnPath);
  const destination = await recordedDestination(db, result);
  const handoff = destination && (await handOff(destination, returnPath));
  if (handoff) return redirectTo(handoff);
  // A chapter's or the website's path means nothing here; one that has gone
  // away, or that this account may not enter, leaves the visitor at home.
  return redirectTo(result.returnSite || result.returnChapterId ? "/" : returnPath);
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
 * Only reachable on the accounts host: all authentication happens there now, and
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
      tenantCspSource: tenantCspSource(context.url, env.ROOT_DOMAIN, env.WEBSITE_ORIGIN),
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
