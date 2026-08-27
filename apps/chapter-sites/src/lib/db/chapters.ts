import { newId } from "../ids";
import type { ChapterRow, ChapterVisibility } from "./types";

export async function getChapterBySlug(db: D1Database, slug: string): Promise<ChapterRow | null> {
  const row = await db
    .prepare("SELECT * FROM chapters WHERE slug = ? AND status = 'active'")
    .bind(slug)
    .first<ChapterRow>();
  return row ?? null;
}

/**
 * Looks up a chapter regardless of status. Use when a removed chapter must
 * still be treated as a chapter — e.g. access control on its stored media,
 * which stays private after the chapter is deactivated.
 */
export async function getChapterBySlugAnyStatus(db: D1Database, slug: string): Promise<ChapterRow | null> {
  const row = await db.prepare("SELECT * FROM chapters WHERE slug = ?").bind(slug).first<ChapterRow>();
  return row ?? null;
}

export async function getChapterById(db: D1Database, id: string): Promise<ChapterRow | null> {
  const row = await db.prepare("SELECT * FROM chapters WHERE id = ?").bind(id).first<ChapterRow>();
  return row ?? null;
}

export async function listChapters(
  db: D1Database,
  opts: { includeRemoved?: boolean } = {},
): Promise<ChapterRow[]> {
  const sql = opts.includeRemoved
    ? "SELECT * FROM chapters ORDER BY display_name"
    : "SELECT * FROM chapters WHERE status = 'active' ORDER BY display_name";
  const { results } = await db.prepare(sql).all<ChapterRow>();
  return results;
}

export interface CreateChapterInput {
  slug: string;
  displayName: string;
}

export async function createChapter(db: D1Database, input: CreateChapterInput): Promise<ChapterRow> {
  const id = newId();
  await db
    .prepare(
      `INSERT INTO chapters (id, slug, display_name)
       VALUES (?, ?, ?)`,
    )
    .bind(id, input.slug, input.displayName)
    .run();
  const chapter = await getChapterById(db, id);
  if (!chapter) throw new Error("failed to create chapter");
  return chapter;
}

export async function setChapterStatus(
  db: D1Database,
  chapterId: string,
  status: "active" | "removed",
): Promise<void> {
  await db
    .prepare("UPDATE chapters SET status = ?, updated_at = datetime('now') WHERE id = ?")
    .bind(status, chapterId)
    .run();
}

export interface ChapterDesignUpdate {
  description?: string;
  meetingLocationContent?: string;
  groupPhotoKey?: string | null;
  acceptingMembers?: boolean;
  requiresApproval?: boolean;
  visibility?: ChapterVisibility;
  themeAccentKey?: string;
  /** An id from CHAPTER_TIMEZONES — see src/lib/time/timezones.ts. */
  timezone?: string;
}

export async function updateChapterDesign(
  db: D1Database,
  chapterId: string,
  update: ChapterDesignUpdate,
): Promise<void> {
  const fields: string[] = [];
  const values: unknown[] = [];

  if (update.description !== undefined) {
    fields.push("description = ?");
    values.push(update.description);
  }
  if (update.meetingLocationContent !== undefined) {
    fields.push("meeting_location_content = ?");
    values.push(update.meetingLocationContent);
  }
  if (update.groupPhotoKey !== undefined) {
    fields.push("group_photo_key = ?");
    values.push(update.groupPhotoKey);
  }
  if (update.acceptingMembers !== undefined) {
    fields.push("accepting_members = ?");
    values.push(update.acceptingMembers ? 1 : 0);
  }
  if (update.requiresApproval !== undefined) {
    fields.push("requires_approval = ?");
    values.push(update.requiresApproval ? 1 : 0);
  }
  if (update.visibility !== undefined) {
    fields.push("visibility = ?");
    values.push(update.visibility);
  }
  if (update.themeAccentKey !== undefined) {
    fields.push("theme_accent_key = ?");
    values.push(update.themeAccentKey);
  }
  if (update.timezone !== undefined) {
    fields.push("timezone = ?");
    values.push(update.timezone);
  }

  if (fields.length === 0) return;

  fields.push("updated_at = datetime('now')");
  values.push(chapterId);

  await db
    .prepare(`UPDATE chapters SET ${fields.join(", ")} WHERE id = ?`)
    .bind(...values)
    .run();
}
