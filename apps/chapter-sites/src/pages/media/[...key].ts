import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { hasChapterAccess } from "../../lib/rbac/authorize";
import { classifyChapterMediaKey } from "../../lib/r2/keys";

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
  const placement = classifyChapterMediaKey(chapter.slug, key);
  if (!placement) return new Response("Not found", { status: 404 });

  // Only `content/` follows the chapter's visibility. A `members_only`
  // chapter still needs to render its own login page to someone who has no
  // session yet, so the identity assets under `public/` — logo, favicon, link
  // preview — stay readable; see src/lib/r2/keys.ts for what belongs where.
  const isPrivate = placement === "content" && chapter.visibility === "members_only";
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
