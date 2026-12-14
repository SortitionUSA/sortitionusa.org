import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { destroyAllSessions, destroySession } from "@sortitionusa/accounts/auth/session";
import { stampAlignment } from "@sortitionusa/accounts/auth/alignment";
import { WEBSITE_DESTINATION } from "@sortitionusa/accounts/auth/sso";
import { accountsOrigin } from "../../../lib/accounts";

export const prerender = false;

/**
 * Logging out, from the admin pages' header: as on a chapter (apps/chapters'
 * src/pages/api/auth/logout.ts), every session this account holds ends, here on a POST the
 * origin check covers, and the hop to the accounts host afterwards only records that it did.
 * This site stamps itself first, so that record doesn't send it straight back to ask.
 */
export const POST: APIRoute = async ({ cookies, locals }) => {
  if (locals.user) await destroyAllSessions(env.DB, cookies, locals.user.id);
  else await destroySession(env.DB, cookies);

  stampAlignment(cookies);
  return new Response(null, {
    status: 302,
    headers: {
      Location: `${accountsOrigin()}/api/auth/logged-out?${new URLSearchParams(WEBSITE_DESTINATION)}`,
    },
  });
};
