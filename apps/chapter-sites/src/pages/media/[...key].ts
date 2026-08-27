import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { hasChapterAccess } from "../../lib/rbac/authorize";
import { chapterMediaPrefix } from "../../lib/r2/keys";

/** Content types this route will serve inline. Anything else is downloaded. */
const INLINE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

export const GET: APIRoute = async ({ params, locals }) => {
  const key = params.key;
  if (!key) return new Response("Not found", { status: 404 });

  // Media is scoped to the chapter whose subdomain is being requested. Without
  // this, one chapter's uploads were served from every other chapter's origin
  // and from the global admin origin — so a single malicious upload became
  // stored XSS against every tenant.
  const tenant = locals.tenant;
  if (tenant.kind !== "chapter") return new Response("Not found", { status: 404 });

  const chapter = tenant.chapter;
  if (!key.startsWith(chapterMediaPrefix(chapter.slug))) {
    return new Response("Not found", { status: 404 });
  }

  const isPrivate = chapter.visibility === "members_only";
  if (isPrivate && (!locals.user || !hasChapterAccess(locals.roles, chapter.id))) {
    return new Response("Not found", { status: 404 });
  }

  const object = await env.CHAPTER_MEDIA.get(key);
  if (!object) return new Response("Not found", { status: 404 });

  // Only ever serve the narrow set of types we validated at upload time, and
  // force anything else to download rather than render.
  const storedType = object.httpMetadata?.contentType ?? "";
  const isInline = INLINE_TYPES.has(storedType);
  const contentType = isInline ? storedType : "application/octet-stream";

  return new Response(object.body, {
    headers: {
      "Content-Type": contentType,
      // Stops a browser from re-sniffing the body into something executable.
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": isInline ? "inline" : "attachment",
      // Never let a shared cache hold a members-only asset.
      "Cache-Control": isPrivate ? "private, no-store" : "public, max-age=3600",
      ETag: object.httpEtag,
    },
  });
};
