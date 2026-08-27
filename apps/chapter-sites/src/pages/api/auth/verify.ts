import { env } from "cloudflare:workers";
import type { APIContext, APIRoute } from "astro";
import { peekMagicLink, verifyMagicLink } from "../../../lib/auth/magicLink";
import { accountSwitchPrompt } from "../../../lib/auth/accountSwitch";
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

  switch (result.outcome) {
    case "invalid":
      return redirectTo("/login?error=invalid_token");
    case "logged_in":
      await establishSession(db, cookies, result.user.id, host);
      return redirectTo(homePath);
    case "signed_up":
      await establishSession(db, cookies, result.user.id, host);
      return redirectTo(result.membershipPending ? "/signup/pending" : "/admin");
  }
}

/**
 * Redeeming a link is a GET, which no origin check covers, so it can be
 * triggered by any page that gets this browser to follow a URL. That's fine
 * for a visitor who isn't signed in — the token was mailed to them and a
 * fresh session is exactly what they asked for. It is not fine when the
 * browser already holds *someone else's* session: silently swapping it is
 * login CSRF, and the victim would carry on in a normal-looking admin UI as
 * the attacker's account. So that one case stops for confirmation, and the
 * token is left unconsumed until the visitor posts it back.
 */
export const GET: APIRoute = async (context) => {
  const token = context.url.searchParams.get("token");
  if (!token) return redirectTo("/login?error=invalid_token");

  const current = context.locals.user;
  if (current) {
    const pending = await peekMagicLink(env.DB, token);
    if (pending && pending.email.toLowerCase() !== current.email.toLowerCase()) {
      return accountSwitchPrompt({
        action: "/api/auth/verify",
        token,
        currentEmail: current.email,
        incomingEmail: pending.email,
        cancelPath: context.locals.tenant.kind === "global" ? "/" : "/admin",
      });
    }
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
