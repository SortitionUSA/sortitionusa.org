import { env } from "cloudflare:workers";
import type { APIContext, APIRoute } from "astro";
import {
  answerConfirmedHandoff,
  answerHandoff,
  type HandoffRequest,
  type HandoffSite,
} from "@sortitionusa/accounts/auth/handoffRoute";
import { stampAlignment } from "@sortitionusa/accounts/auth/alignment";
import { tenantCspSource } from "../../../lib/tenant/urls";
import { getBrandColor } from "../../../theme/palette";

/**
 * Redeems a handoff minted on the accounts host for this chapter, or applies
 * the answer it sent instead of one: packages/accounts' auth/handoffRoute.ts,
 * which the main website redeems with too, says what guards it.
 */
function handoff(context: APIContext): { from: HandoffRequest; site: HandoffSite } | null {
  const { locals, url, request, cookies } = context;
  if (locals.tenant.kind !== "chapter") return null;
  return {
    from: { db: env.DB, rootDomain: env.ROOT_DOMAIN, url, request, cookies, user: locals.user },
    site: {
      here: { kind: "chapter", chapterId: locals.tenant.chapter.id },
      invalidLocation: () => "/login?error=invalid_handoff",
      cspSource: tenantCspSource(url, env.ROOT_DOMAIN, env.WEBSITE_ORIGIN),
      // So the confirmation is themed like the chapter the visitor is being
      // handed back to: it never goes through BaseLayout.
      accent: getBrandColor(locals.tenant.chapter.theme_accent_key).hex,
    },
  };
}

/** Off a chapter there is nothing to hand to; stamped, like any failed handoff. */
function notAChapter(context: APIContext): Response {
  stampAlignment(context.cookies);
  return new Response(null, { status: 302, headers: { Location: "/login?error=invalid_handoff" } });
}

export const GET: APIRoute = async (context) => {
  const request = handoff(context);
  return request ? answerHandoff(request.from, request.site) : notAChapter(context);
};

export const POST: APIRoute = async (context) => {
  const request = handoff(context);
  return request ? answerConfirmedHandoff(request.from, request.site) : notAChapter(context);
};
