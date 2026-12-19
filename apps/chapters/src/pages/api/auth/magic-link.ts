import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { magicLinkCapture, requestMagicLink } from "@sortitionusa/accounts/auth/magicLink";
import { safeReturnPath } from "../../../lib/tenant/urls";
import { destinationFrom, destinationParams } from "../../../lib/tenant/destination";
import { WEBSITE_SITE } from "@sortitionusa/accounts/auth/sso";

/**
 * Only reachable on the accounts host: all authentication happens there, so
 * there is one place that issues links and one origin they come back to.
 *
 * Where the visitor started — a chapter, as its slug, or the main website, as
 * `site=website` — arrives in the form, since the Host header now says
 * "global" for everyone. It is resolved as /login resolves it
 * (lib/tenant/destination.ts), and everything downstream uses what it
 * resolves to — never the submitted string.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  if (locals.tenant.kind !== "global") return new Response("Not found", { status: 404 });

  const form = await request.formData();
  const email = String(form.get("email") ?? "");
  const slug = String(form.get("chapter") ?? "");
  const site = String(form.get("site") ?? "");
  const destination = await destinationFrom(env.DB, new URLSearchParams({ chapter: slug, site }));
  const activeChapter = destination?.kind === "chapter" ? destination.chapter : null;
  // The page to come back to, on the destination or, with none, on the
  // accounts host itself. safeReturnPath() makes anything else "/", which is
  // the same as having none.
  // A destination that names nothing any more (a chapter removed since the
  // form rendered) takes its path with it: it was never one of this host's.
  const safeReturn = safeReturnPath(String(form.get("return") ?? ""));
  const named = Boolean(slug || site);
  const returnPath = safeReturn !== "/" && (destination || !named) ? safeReturn : null;

  const db = env.DB;
  await requestMagicLink(
    db,
    env,
    {
      email,
      returnChapterId: activeChapter?.id ?? null,
      returnSite: destination?.kind === "website" ? WEBSITE_SITE : null,
      returnPath,
      // Built through locals.origins rather than from `url`: the request
      // that reaches this Worker can arrive as http:// even when the browser
      // asked for https (see crossHostScheme), and this URL is emailed — a
      // link carrying a login token must not go out over plain http.
      verifyUrlBase: `${locals.origins.global()}/api/auth/verify`,
    },
    { debugCapture: magicLinkCapture(db, env) },
  );

  // Kept on the "check your email" page, so asking for another link from it
  // still comes back to the same place.
  const params = new URLSearchParams({ sent: "1", ...(destination && destinationParams(destination)) });
  if (returnPath) params.set("return", returnPath);
  return new Response(null, {
    status: 302,
    headers: { Location: `/login?${params}` },
  });
};
