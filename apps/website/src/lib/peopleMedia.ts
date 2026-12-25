// The people's photos, out of the shared PEOPLE_MEDIA bucket: what
// src/pages/people/[photo].ts answers every /people/ request with, and
// src/pages/photos/users/[photo].ts every uploaded account photo's.

import { personOf as accountPersonOf } from "@sortitionusa/accounts/accounts/photos";
import { serveMedia } from "./media";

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

export async function servePhoto(request: Request, env: Env): Promise<Response> {
  return serveMedia(request, env.PEOPLE_MEDIA, keyFor(new URL(request.url).pathname));
}
