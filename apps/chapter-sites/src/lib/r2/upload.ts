import { chapterPhotoKey } from "./keys";

export async function replaceChapterPhoto(
  bucket: R2Bucket,
  slug: string,
  file: File,
  previousKey: string | null,
): Promise<string> {
  const key = chapterPhotoKey(slug, file.name);
  await bucket.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type || "application/octet-stream" },
  });

  if (previousKey) {
    await bucket.delete(previousKey);
  }

  return key;
}
