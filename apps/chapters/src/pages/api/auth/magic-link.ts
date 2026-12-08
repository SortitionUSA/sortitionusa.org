import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { requestMagicLink } from "../../../lib/auth/magicLink";
import { safeReturnPath } from "../../../lib/tenant/urls";
import { destinationFrom, destinationParams } from "../../../lib/tenant/destination";
import { WEBSITE_SITE } from "@sortitionusa/accounts/auth/sso";
import { joinableChapter } from "@sortitionusa/accounts/accounts/join";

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
  const purpose = form.get("purpose") === "signup" ? "signup" : "login";
  const slug = String(form.get("chapter") ?? "");
  // A sign-up's destination is always the website's /join, so only a login's
  // form names a site; a sign-up's names the chapter being joined.
  const site = purpose === "login" ? String(form.get("site") ?? "") : "";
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

  // Joining a chapter is the chapter's decision, and /join checks it again
  // (joinableChapter) — this only avoids mailing a link that could never
  // work. A sign-up naming no chapter joins Sortition USA alone; one naming a
  // chapter that can't be joined is refused rather than quietly becoming that.
  if (purpose === "signup" && slug && !(await joinableChapter(env.DB, slug))) {
    return new Response("Not found", { status: 404 });
  }

  const db = env.DB;
  await requestMagicLink(
    db,
    env,
    {
      email,
      purpose,
      chapterId: purpose === "signup" ? (activeChapter?.id ?? null) : null,
      // A sign-up goes to /join, carrying chapterId, and never returns there.
      returnChapterId: purpose === "login" ? (activeChapter?.id ?? null) : null,
      returnSite: purpose === "login" && destination?.kind === "website" ? WEBSITE_SITE : null,
      returnPath: purpose === "login" ? returnPath : null,
      acceptsMarketing: form.get("acceptsMarketing") === "true",
      chapterName: activeChapter?.display_name,
      // Built through locals.origins rather than from `url`: the request
      // that reaches this Worker can arrive as http:// even when the browser
      // asked for https (see crossHostScheme), and this URL is emailed — a
      // link carrying a login token must not go out over plain http.
      verifyUrlBase: `${locals.origins.global()}/api/auth/verify`,
    },
    { debugCapture: captureFor(db, purpose) },
  );

  // Kept on the "check your email" page, so asking for another link from it
  // still comes back to the same place.
  const params = new URLSearchParams({ sent: "1", ...(destination && destinationParams(destination)) });
  if (returnPath) params.set("return", returnPath);
  return new Response(null, {
    status: 302,
    headers: { Location: `/${purpose}?${params}` },
  });
};

/**
 * Where a link goes in place of an email, away from a deployment: none sends
 * one locally. The e2e and integration suites (ENABLE_DEV_TENANT_HEADER) read
 * it back from the database (src/pages/api/test/last-token.ts); the dev
 * servers (`DEPLOYMENT` "local", wrangler.jsonc's top level, which nothing
 * deploys) print it, for whoever is running them to follow.
 */
function captureFor(db: D1Database, purpose: string) {
  if (env.ENABLE_DEV_TENANT_HEADER === "true") {
    return async (rawToken: string, normalizedEmail: string) => {
      await db
        .prepare(
          `INSERT INTO dev_magic_link_debug (email, purpose, raw_token)
           VALUES (?, ?, ?)
           ON CONFLICT(email, purpose) DO UPDATE SET raw_token = excluded.raw_token, created_at = datetime('now')`,
        )
        .bind(normalizedEmail, purpose, rawToken)
        .run();
    };
  }
  if (env.DEPLOYMENT === "local") {
    return async (_rawToken: string, normalizedEmail: string, link: string) => {
      console.log(`The ${purpose} link for ${normalizedEmail}: ${link}`);
    };
  }
  return undefined;
}
