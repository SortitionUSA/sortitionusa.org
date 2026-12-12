import { newId } from "../ids";
import type { ChapterPhotoRow } from "./types";

/** The most photos a chapter's gallery holds, which is what keeps its storage bounded. */
export const MAX_CHAPTER_PHOTOS = 200;

/** A chapter's gallery, newest first. */
export async function listChapterPhotos(db: D1Database, chapterId: string): Promise<ChapterPhotoRow[]> {
  const { results } = await db
    .prepare("SELECT * FROM chapter_photos WHERE chapter_id = ? ORDER BY created_at DESC, id")
    .bind(chapterId)
    .all<ChapterPhotoRow>();
  return results;
}

/** Adds a stored photo to the gallery; false, with nothing written, when it is full. */
export async function addChapterPhoto(
  db: D1Database,
  photo: { chapterId: string; key: string; uploadedBy: string },
): Promise<boolean> {
  const { meta } = await db
    .prepare(
      `INSERT INTO chapter_photos (id, chapter_id, key, uploaded_by)
       SELECT ?1, ?2, ?3, ?4
       WHERE (SELECT COUNT(*) FROM chapter_photos WHERE chapter_id = ?2) < ?5`,
    )
    .bind(newId(), photo.chapterId, photo.key, photo.uploadedBy, MAX_CHAPTER_PHOTOS)
    .run();
  return meta.changes > 0;
}

/**
 * Takes a photo out of a chapter's gallery and gives its key, for its object
 * to be deleted. `uploadedBy` narrows it to that person's own. Null for a
 * photo that isn't there, isn't this chapter's, or isn't theirs.
 */
export async function removeChapterPhoto(
  db: D1Database,
  photo: { id: string; chapterId: string; uploadedBy: string | null },
): Promise<string | null> {
  const row = await db
    .prepare(
      `DELETE FROM chapter_photos
       WHERE id = ?1 AND chapter_id = ?2 AND (?3 IS NULL OR uploaded_by = ?3)
       RETURNING key`,
    )
    .bind(photo.id, photo.chapterId, photo.uploadedBy)
    .first<{ key: string }>();
  return row?.key ?? null;
}
