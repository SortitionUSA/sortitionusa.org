// The people's photos, out of the shared PEOPLE_MEDIA bucket: what
// src/pages/people/[photo].ts answers every /people/ request with, and
// src/pages/photos/users/[photo].ts every uploaded account photo's.

import { isAllowedImageType } from "@sortitionusa/accounts/accounts/imageType";
import { personOf as accountPersonOf } from "@sortitionusa/accounts/accounts/photos";

export interface Env {
  PEOPLE_MEDIA: R2Bucket;
}

// The shape the people table's CHECK admits for `photo`, so a path that names
// no row's photo is refused before it costs a bucket read.
const PHOTO = /^\/people\/[a-z0-9][a-z0-9.-]*\.[a-z]+$/;

// A photo someone uploaded to their account, at users/<name> in the
// same bucket: the shape users.photo_key's CHECK (migration 0025) admits for one,
// served here at /photos/users/<name>, the path chapters serves it at.
const UPLOAD = /^\/photos\/users\/[a-z0-9][a-z0-9.-]*\.[a-z][a-z0-9.-]*$/;

/** The bucket key a request names, or null for a path no photo could have. */
function keyFor(pathname: string): string | null {
  if (pathname.includes("..")) return null;
  if (PHOTO.test(pathname)) return pathname.slice(1);
  if (UPLOAD.test(pathname)) return pathname.slice("/photos/".length);
  return null;
}

/**
 * Where this site shows an account's photo, from its users.photo_key: a
 * photo of the `people` table's (`people/…`) where the about page's advisors show those, an upload
 * (`users/…`) under /photos. Null for none, or a key of neither shape.
 */
export function accountPhotoUrl(key: string | null): string | null {
  if (!key) return null;
  const path = key.startsWith("people/") ? `/${key}` : `/photos/${key}`;
  return keyFor(path) ? path : null;
}

/** packages/accounts' personOf, with the photo where this site serves it. */
export function personOf(user: Parameters<typeof accountPersonOf>[0]) {
  return { ...accountPersonOf(user), photo: accountPhotoUrl(user.photo_key) };
}

const notFound = () => new Response("Not found", { status: 404 });

export async function servePhoto(request: Request, env: Env): Promise<Response> {
  const key = keyFor(new URL(request.url).pathname);
  if (!key) return notFound();
  return serveMedia(request, env, key);
}

/**
 * The bucket's object at `key`, served as an image only if it is stored as a type an upload
 * may have. The caller has decided the request may have it; servePhoto, from the path alone.
 * One only some may see is `private`, so no shared cache keeps it for anyone else.
 */
export async function serveMedia(
  request: Request,
  env: Env,
  key: string,
  cache: "public" | "private" = "public",
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const object = await env.PEOPLE_MEDIA.get(key);
  if (!object) return notFound();

  const storedType = object.httpMetadata?.contentType ?? "";
  // Only the types an upload may store. Anything else in the bucket is downloaded, never
  // rendered from this origin.
  const isInline = isAllowedImageType(storedType);
  return new Response(request.method === "HEAD" ? null : object.body, {
    headers: {
      "Content-Type": isInline ? storedType : "application/octet-stream",
      // Stops a browser re-sniffing the body into something executable.
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": isInline ? "inline" : "attachment",
      "Cache-Control": cache === "public" ? "public, max-age=3600" : "private, no-store",
      ETag: object.httpEtag,
    },
  });
}
