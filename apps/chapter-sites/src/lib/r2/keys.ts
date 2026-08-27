export function chapterPhotoKey(slug: string, filename: string): string {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  return `chapters/${slug}/photos/${crypto.randomUUID()}-${safeName}`;
}
