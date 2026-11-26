import { chapterPhotoKey } from "./keys";
import { validateImageUpload } from "./imageType";

export type ReplacePhotoResult = { ok: true; key: string } | { ok: false; error: string };

/**
 * Validates and stores a chapter's group photo.
 *
 * Both the stored content type and the key's extension are derived from the
 * file's actual bytes, so neither the multipart `Content-Type` header nor the
 * supplied filename can influence how the object is later served.
 */
export async function replaceChapterPhoto(
  bucket: R2Bucket,
  slug: string,
  file: File,
  previousKey: string | null,
): Promise<ReplacePhotoResult> {
  const validated = await validateImageUpload(file);
  if (!validated.ok) return validated;

  const { bytes, detected } = validated;
  const key = chapterPhotoKey(slug, detected.extension);

  await bucket.put(key, bytes, {
    httpMetadata: {
      contentType: detected.contentType,
      cacheControl: "public, max-age=3600",
    },
  });

  if (previousKey && previousKey !== key) {
    await bucket.delete(previousKey);
  }

  return { ok: true, key };
}
