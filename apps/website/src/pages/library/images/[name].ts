import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { serveMedia } from "../../../lib/peopleMedia";
import { libraryImageKey } from "../../../lib/library";

// On request: a library item's image, once a librarian has approved the item. A suggestion's
// upload is served only on /admin/library/images/, to those who review it, so nothing is
// published from this origin before a librarian has seen it.
export const prerender = false;

export const ALL: APIRoute = async ({ request, params }) => {
  const key = libraryImageKey(params.name);
  const listed =
    key &&
    (await env.DB.prepare("SELECT 1 FROM library_items WHERE image_key = ? AND status = 'approved'")
      .bind(key)
      .first());
  if (!listed) return new Response("Not found", { status: 404 });
  return serveMedia(request, env, key);
};
