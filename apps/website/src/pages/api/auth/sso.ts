import { env } from "cloudflare:workers";
import type { APIContext, APIRoute } from "astro";
import {
  answerConfirmedHandoff,
  answerHandoff,
  type HandoffRequest,
  type HandoffSite,
} from "@sortitionusa/accounts/auth/handoffRoute";
import { loginUrl, siblingCspSource } from "../../../lib/accounts";

export const prerender = false;

/**
 * Redeems a handoff the accounts host minted for this site, as a chapter
 * redeems its own: packages/accounts' auth/handoffRoute.ts says what guards
 * it. A handoff that fails goes back to the accounts host's login, told why,
 * which is what stops it handing the visitor straight back into the failure.
 */
function site(): HandoffSite {
  return {
    here: { kind: "website" },
    invalidLocation: (returnPath) => loginUrl(returnPath, "invalid_handoff"),
    cspSource: siblingCspSource(),
    cancelPath: "/",
  };
}

function from({ url, request, cookies, locals }: APIContext): HandoffRequest {
  return { db: env.DB, rootDomain: env.ROOT_DOMAIN, url, request, cookies, user: locals.user };
}

export const GET: APIRoute = (context) => answerHandoff(from(context), site());

export const POST: APIRoute = (context) => answerConfirmedHandoff(from(context), site());
