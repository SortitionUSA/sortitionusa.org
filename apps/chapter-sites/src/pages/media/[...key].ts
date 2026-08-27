import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { getChapterBySlugAnyStatus } from "../../lib/db/chapters";
import { hasChapterAccess } from "../../lib/rbac/authorize";

export const GET: APIRoute = async ({ params, locals }) => {
  const key = params.key;
  if (!key) return new Response("Not found", { status: 404 });

  const chapterSlug = /^chapters\/([^/]+)\//.exec(key)?.[1];
  // Deliberately ignores chapter status: a removed chapter's media must stay
  // as private as it was while the chapter was active.
  const chapter = chapterSlug ? await getChapterBySlugAnyStatus(env.DB, chapterSlug) : null;
  const isPrivate = chapter?.visibility === "members_only";

  if (isPrivate && (!locals.user || !hasChapterAccess(locals.roles, chapter.id))) {
    return new Response("Not found", { status: 404 });
  }

  const object = await env.CHAPTER_MEDIA.get(key);
  if (!object) return new Response("Not found", { status: 404 });

  return new Response(object.body, {
    headers: {
      "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream",
      // Never let a shared cache hold a members-only asset.
      "Cache-Control": isPrivate ? "private, no-store" : "public, max-age=3600",
      ETag: object.httpEtag,
    },
  });
};
