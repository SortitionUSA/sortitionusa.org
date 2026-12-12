import { chapterImageKey } from "./keys";
import { validateImageUpload } from "./imageType";
import {
  MAX_USER_PHOTO_BYTES,
  ownsPhotoObject,
  uploadedPhotoKey,
} from "@sortitionusa/accounts/accounts/photos";

export type ReplacePhotoResult = { ok: true; key: string } | { ok: false; error: string };

/**
 * Validates an upload and stores it at the key `keyFor` names from its
 * detected extension.
 *
 * Both the stored content type and the key's extension are derived from the
 * file's actual bytes, so neither the multipart `Content-Type` header nor the
 * supplied filename can influence how the object is later served.
 */
async function storePhoto(
  bucket: R2Bucket,
  file: File,
  keyFor: (extension: string) => string,
  maxBytes?: number,
): Promise<ReplacePhotoResult> {
  const validated = await validateImageUpload(file, maxBytes);
  if (!validated.ok) return validated;

  const { bytes, detected } = validated;
  const key = keyFor(detected.extension);
  await bucket.put(key, bytes, {
    httpMetadata: {
      contentType: detected.contentType,
      cacheControl: "public, max-age=3600",
    },
  });
  return { ok: true, key };
}

/** How large a logo is sent: its longer side, in pixels. The home page's is the largest, at 10rem. */
export const LOGO_EDGE = 512;
export const MAX_LOGO_BYTES = 512 * 1024;

/** How large a favicon is sent. With a logo in the same form, the two stay under Astro's cap (below). */
export const FAVICON_EDGE = 192;
export const MAX_FAVICON_BYTES = 128 * 1024;

/** How large a gallery image is sent: its longer side, in pixels, enough to fill a page. */
export const GALLERY_EDGE = 1600;
/** Under Astro's 1 MB cap on an action's body, so the action reads it and says why. */
export const MAX_GALLERY_BYTES = 960 * 1024;

/** A chapter's logo, which anyone may see. The caller records it, then deletes the one it replaced. */
export function storeChapterLogo(bucket: R2Bucket, slug: string, file: File): Promise<ReplacePhotoResult> {
  return storePhoto(
    bucket,
    file,
    (extension) => chapterImageKey(slug, "public", "logos", extension),
    MAX_LOGO_BYTES,
  );
}

/** A chapter's favicon, as public as its logo and kept the same way. */
export function storeChapterFavicon(bucket: R2Bucket, slug: string, file: File): Promise<ReplacePhotoResult> {
  return storePhoto(
    bucket,
    file,
    (extension) => chapterImageKey(slug, "public", "favicons", extension),
    MAX_FAVICON_BYTES,
  );
}

/** An image for the members' gallery, which only they may see. */
export function storeGalleryPhoto(bucket: R2Bucket, slug: string, file: File): Promise<ReplacePhotoResult> {
  return storePhoto(
    bucket,
    file,
    (extension) => chapterImageKey(slug, "members", "gallery", extension),
    MAX_GALLERY_BYTES,
  );
}

/**
 * An account's photo, in the people-media bucket, under a fresh key. The
 * caller records it, then discards the one it replaced — in that order, so a
 * failed write leaves the account pointing at a photo that still exists.
 */
export function storeUserPhoto(bucket: R2Bucket, file: File): Promise<ReplacePhotoResult> {
  return storePhoto(bucket, file, uploadedPhotoKey, MAX_USER_PHOTO_BYTES);
}

/**
 * Deletes an account's former photo — if it was an upload. A leadership photo
 * (`people/…`) is the website's too, and stays: see lib/accounts/photos.ts.
 */
export async function discardUserPhoto(bucket: R2Bucket, key: string | null): Promise<void> {
  if (key && ownsPhotoObject(key)) await bucket.delete(key);
}
