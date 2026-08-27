import { createChapter, type CreateChapterInput } from "../../src/lib/db/chapters";
import { findOrCreateUser } from "../../src/lib/db/users";
import { grantRole } from "../../src/lib/db/roles";
import type { ChapterDesignUpdate } from "../../src/lib/db/chapters";
import { updateChapterDesign } from "../../src/lib/db/chapters";
import type { ChapterRow, Role, UserRow } from "../../src/lib/db/types";

export async function seedChapter(
  db: D1Database,
  input: CreateChapterInput,
  settings: ChapterDesignUpdate = {},
): Promise<ChapterRow> {
  const chapter = await createChapter(db, input);
  if (Object.keys(settings).length > 0) {
    await updateChapterDesign(db, chapter.id, settings);
  }
  const row = await db.prepare("SELECT * FROM chapters WHERE id = ?").bind(chapter.id).first<ChapterRow>();
  return row!;
}

export async function seedUser(db: D1Database, email: string): Promise<UserRow> {
  return findOrCreateUser(db, email);
}

export async function seedRole(
  db: D1Database,
  userId: string,
  chapterId: string | null,
  role: Role,
): Promise<void> {
  await grantRole(db, userId, chapterId, role, null);
}
