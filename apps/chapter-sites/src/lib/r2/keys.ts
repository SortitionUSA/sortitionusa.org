/**
 * Builds the R2 key for a chapter photo.
 *
 * The extension comes from server-side magic-byte detection, never from the
 * uploaded filename — a caller-supplied `.html` extension combined with a
 * sniffing browser is exactly how an "image" upload turns into an executable
 * document. The original filename is dropped entirely.
 */
export function chapterPhotoKey(slug: string, extension: string): string {
  return `chapters/${slug}/photos/${crypto.randomUUID()}.${extension}`;
}

/** The prefix every object belonging to a chapter must live under. */
export function chapterMediaPrefix(slug: string): string {
  return `chapters/${slug}/`;
}
