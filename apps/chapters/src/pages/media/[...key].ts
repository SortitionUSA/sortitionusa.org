import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { hasChapterAccess } from "@sortitionusa/accounts/rbac/authorize";
import { classifyChapterMediaKey } from "../../lib/r2/keys";
import { storedImageResponse } from "../../lib/r2/serve";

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

  // `members/` is always its members' alone, and `content/` follows the
  // chapter's visibility. A `members_only` chapter still needs to render its
  // own login page to someone who has no session yet, so the identity assets
  // under `public/` — logo, favicon, link preview — stay readable; see
  // src/lib/r2/keys.ts for what belongs where.
  const isPrivate =
    placement === "members" || (placement === "content" && chapter.visibility === "members_only");
  if (isPrivate && (!locals.user || !hasChapterAccess(locals.roles, chapter.id))) {
    return new Response("Not found", { status: 404 });
  }

  const object = await env.CHAPTER_MEDIA.get(key);
  if (!object) return new Response("Not found", { status: 404 });

  // Never let a shared cache hold a members-only asset.
  return storedImageResponse(object, isPrivate ? "private, no-store" : "public, max-age=3600");
};
