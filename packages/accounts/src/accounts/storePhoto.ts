import { validateImageUpload } from "./imageType";
import { MAX_USER_PHOTO_BYTES, ownsPhotoObject, uploadedPhotoKey } from "./photos";

export type StoredPhoto = { ok: true; key: string } | { ok: false; error: string };

/**
 * Validates an upload and stores it at the key `keyFor` names from its
 * detected extension.
 *
 * Both the stored content type and the key's extension are derived from the
 * file's actual bytes, so neither the multipart `Content-Type` header nor the
 * supplied filename can influence how the object is later served.
 */
export async function storePhoto(
  bucket: R2Bucket,
  file: File,
  keyFor: (extension: string) => string,
  maxBytes?: number,
): Promise<StoredPhoto> {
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

/**
 * An account's photo, in the people-media bucket, under a fresh key. The
 * caller records it, then discards the one it replaced — in that order, so a
 * failed write leaves the account pointing at a photo that still exists.
 */
export function storeUserPhoto(bucket: R2Bucket, file: File): Promise<StoredPhoto> {
  return storePhoto(bucket, file, uploadedPhotoKey, MAX_USER_PHOTO_BYTES);
}

/**
 * Deletes an account's former photo — if it was an upload. A leadership photo
 * (`people/…`) is the website's too, and stays: see ./photos.ts.
 */
export async function discardUserPhoto(bucket: R2Bucket, key: string | null): Promise<void> {
  if (key && ownsPhotoObject(key)) await bucket.delete(key);
}
