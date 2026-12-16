import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { isUserPhotoKey } from "@sortitionusa/accounts/accounts/photos";
import { storedImageResponse } from "../../lib/r2/serve";

/**
 * Account photos (packages/accounts' accounts/photos.ts), on every host: a person's avatar
 * shows on every chapter and the accounts host alike. That is safe where it
 * wasn't for chapter media because only the two key shapes an account's
 * photo has are read at all, and storedImageResponse serves nothing else as
 * an image.
 *
 * An hour's cache, though an upload's key is never reused: removing a photo
 * has to take it down, and a longer cache would keep showing it.
 */
export const GET: APIRoute = async ({ params }) => {
  const key = params.key;
  if (!key || !isUserPhotoKey(key)) return new Response("Not found", { status: 404 });

  const object = await env.PEOPLE_MEDIA.get(key);
  if (!object) return new Response("Not found", { status: 404 });

  return storedImageResponse(object, "public, max-age=3600");
};
