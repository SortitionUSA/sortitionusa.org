import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { requestMagicLink } from "../../../lib/auth/magicLink";
import { getChapterBySlug } from "../../../lib/db/chapters";

/**
 * Only reachable on the global host: all authentication happens there, so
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

  // Joining is the chapter's decision, and it's re-checked when the link is
  // redeemed (verifyMagicLink) — this only avoids mailing a link that could
  // never work.
  if (purpose === "signup" && !activeChapter?.accepting_members) {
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
      returnChapterId: activeChapter?.id ?? null,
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
  // The chapters embed asks from inside a frame on the organization's site,
  // and /login and /signup refuse to be framed — so it is answered on itself.
  // A fixed path chosen by a flag, never a destination read from the form.
  const page = form.get("from") === "embed" ? "/embed/chapters" : `/${purpose}`;
  return new Response(null, {
    status: 302,
    headers: { Location: `${page}?${params}` },
  });
};
