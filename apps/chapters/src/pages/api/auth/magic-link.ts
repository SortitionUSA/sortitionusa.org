import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { requestMagicLink } from "../../../lib/auth/magicLink";
import { getChapterBySlug } from "@sortitionusa/accounts/db/chapters";
import { safeReturnPath } from "../../../lib/tenant/urls";
import { joinableChapter } from "@sortitionusa/accounts/accounts/join";

/**
 * Only reachable on the accounts host: all authentication happens there, so
 * there is one place that issues links and one origin they come back to.
 *
 * The chapter a visitor started from arrives as a slug in the form, since the
 * Host header now says "global" for everyone. That is the one place tenancy
 * isn't derived from the host, so it is resolved against the chapters table
 * and everything downstream uses the row — never the submitted string.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  if (locals.tenant.kind !== "global") return new Response("Not found", { status: 404 });

  const form = await request.formData();
  const email = String(form.get("email") ?? "");
  const purpose = form.get("purpose") === "signup" ? "signup" : "login";
  const slug = String(form.get("chapter") ?? "");
  const chapter = slug ? await getChapterBySlug(env.DB, slug) : null;
  const activeChapter = chapter && chapter.status === "active" ? chapter : null;
  // A page of the accounts host's own to come back to, which only a login with
  // no chapter to return to has any use for. safeReturnPath() makes anything
  // else "/", which is the same as having none.
  const safeReturn = safeReturnPath(String(form.get("return") ?? ""));
  const returnPath = !activeChapter && safeReturn !== "/" ? safeReturn : null;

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
      returnPath: purpose === "login" ? returnPath : null,
      acceptsMarketing: form.get("acceptsMarketing") === "true",
      chapterName: activeChapter?.display_name,
      // Built through locals.origins rather than from `url`: the request
      // that reaches this Worker can arrive as http:// even when the browser
      // asked for https (see crossHostScheme), and this URL is emailed — a
      // link carrying a login token must not go out over plain http.
      verifyUrlBase: `${locals.origins.global()}/api/auth/verify`,
    },
    {
      debugCapture:
        env.ENABLE_DEV_TENANT_HEADER === "true"
          ? async (rawToken, normalizedEmail) => {
              await db
                .prepare(
                  `INSERT INTO dev_magic_link_debug (email, purpose, raw_token)
                   VALUES (?, ?, ?)
                   ON CONFLICT(email, purpose) DO UPDATE SET raw_token = excluded.raw_token, created_at = datetime('now')`,
                )
                .bind(normalizedEmail, purpose, rawToken)
                .run();
            }
          : undefined,
    },
  );

  const params = new URLSearchParams({ sent: "1" });
  if (activeChapter) params.set("chapter", activeChapter.slug);
  // Kept on the "check your email" page, so asking for another link from it
  // still comes back to the same place.
  else if (returnPath) params.set("return", returnPath);
  return new Response(null, {
    status: 302,
    headers: { Location: `/${purpose}?${params}` },
  });
};
