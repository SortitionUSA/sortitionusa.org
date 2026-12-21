import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { can } from "@sortitionusa/accounts/rbac/authorize";
import { serveMedia } from "../../../../lib/peopleMedia";
import { libraryImageKey } from "../../../../lib/library";

// On request: any library item's image, approved or not, for those who review the library.
export const prerender = false;

export const ALL: APIRoute = async ({ request, params, locals }) => {
  if (!locals.user || !can(locals.roles, "global.library.review")) {
    return new Response("Forbidden", { status: 403 });
  }
  const key = libraryImageKey(params.name);
  const known =
    key && (await env.DB.prepare("SELECT 1 FROM library_items WHERE image_key = ?").bind(key).first());
  if (!known) return new Response("Not found", { status: 404 });
  return serveMedia(request, env, key, "private");
};
