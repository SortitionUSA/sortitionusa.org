import { displayNameOf, type PublicNames } from "./profile";

/**
 * An account's photo: an object in the shared people-media bucket, named by
 * `users.photo_key` (migration 0025) and served at /photos/<key> on every
 * host, since a person's avatar shows on every chapter's pages and the accounts
 * host's alike.
 *
 * A key is one of two shapes — the same two the column's CHECK admits:
 *
 *   users/<random>.<ext>   uploaded on /account; the account's own to delete
 *   people/<photo>         the leadership page's photo, which the website
 *                          serves too, so never deleted from here
 *
 * The random name is what keeps an uploaded photo unlisted: anyone with its
 * URL can see it, which /account says beside the upload.
 */

const UPLOADED_PREFIX = "users/";

/**
 * How large a photo /account sends: its longer side, in pixels. The largest
 * portrait is 10rem, so this is that at a 3x screen with a little to spare.
 * The page shrinks anything bigger in the browser before it uploads
 * (photoResize.client.ts); a portrait loads it shrunk again, to its own size
 * (packages/astro's portraitSrc).
 */
export const USER_PHOTO_EDGE = 512;

/**
 * The most an account's photo may weigh, since one is fetched on every page
 * that names its owner. A shrunk photo is far below it; it is what turns away
 * an unshrunk one, from a browser without JavaScript. Under Astro's 1 MB cap
 * on an action's body, so the action reads it and says why.
 */
export const MAX_USER_PHOTO_BYTES = 512 * 1024;

/** Both shapes, exactly as 0025's CHECK admits them: one segment after the prefix, lower case, no `..`. */
const PHOTO_KEY = /^(?:users|people)\/[a-z0-9][a-z0-9.-]*\.[a-z][a-z0-9.-]*$/;

/** Whether `key` is a shape an account's photo can have — the only keys /photos serves. */
export function isUserPhotoKey(key: string): boolean {
  return PHOTO_KEY.test(key) && !key.includes("..");
}

/** A fresh key for an upload. The extension comes from the bytes (lib/r2/imageType.ts), never the filename. */
export function uploadedPhotoKey(extension: string): string {
  return `${UPLOADED_PREFIX}${crypto.randomUUID()}.${extension}`;
}

/** Whether replacing or removing the photo at `key` should delete the object: only an upload's own. */
export function ownsPhotoObject(key: string): boolean {
  return key.startsWith(UPLOADED_PREFIX) && isUserPhotoKey(key);
}

/** What <Person> draws for an account: its public name and photo, never its address. */
export function personOf(user: PublicNames & { photo_key: string | null }) {
  return { name: displayNameOf(user), photo: photoUrlOf(user) };
}

/** Where a page loads the photo from, or null for an account with none. */
export function photoUrlOf(user: { photo_key: string | null } | undefined): string | null {
  const key = user?.photo_key;
  return key && isUserPhotoKey(key) ? `/photos/${key}` : null;
}
