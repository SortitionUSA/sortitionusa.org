/**
 * R2 key layout for chapter media.
 *
 * Every object lives under `chapters/<slug>/`, and the segment immediately
 * after the slug decides who may read it:
 *
 *   chapters/<slug>/public/…    served to anyone, always, cached publicly
 *   chapters/<slug>/content/…   the same, for images stored before; nothing new is written here
 *   chapters/<slug>/members/…   served only to someone with a role in the chapter
 *
 * Putting an asset under `public/` is a decision that it may be fetched by
 * anyone who can guess the URL, forever. What a chapter shares among its
 * members — the gallery — goes under `members/`.
 */

/** Where an object sits in the split above. */
const PLACEMENTS = ["public", "content", "members"] as const;
export type MediaPlacement = (typeof PLACEMENTS)[number];

/** The prefix every object belonging to a chapter must live under. */
export function chapterMediaPrefix(slug: string): string {
  return `chapters/${slug}/`;
}

function placementPrefix(slug: string, placement: MediaPlacement): string {
  return `${chapterMediaPrefix(slug)}${placement}/`;
}

/**
 * Builds the R2 key for an image a chapter uploads.
 *
 * The extension comes from server-side magic-byte detection, never from the
 * uploaded filename — a caller-supplied `.html` extension combined with a
 * sniffing browser is exactly how an "image" upload turns into an executable
 * document. The original filename is dropped entirely.
 */
export function chapterImageKey(
  slug: string,
  placement: MediaPlacement,
  folder: string,
  extension: string,
): string {
  return `${placementPrefix(slug, placement)}${folder}/${crypto.randomUUID()}.${extension}`;
}

/**
 * Classifies a requested key, or `null` when it doesn't belong to this
 * chapter.
 *
 * The slug is the one the reader resolved from the Host header, never one
 * parsed back out of the key — deriving the chapter from the key is how the
 * route once served every chapter's uploads from every other chapter's
 * origin. A key under `chapters/<slug>/` but outside a known placement is
 * `null` too: an object whose access rules we can't name is one we don't
 * serve.
 */
export function classifyChapterMediaKey(slug: string, key: string): MediaPlacement | null {
  return PLACEMENTS.find((placement) => key.startsWith(placementPrefix(slug, placement))) ?? null;
}
