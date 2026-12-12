import { newId } from "../ids";
import type { ChapterCochair, CochairSlot } from "../chapters/cochairs";
import { COCHAIR_SLOTS } from "../chapters/cochairs";
import { serializeChapterLinks, type ChapterLink } from "../chapters/links";
import { serializeChapterResources, type ChapterResource } from "../chapters/resources";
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

/** The slugs of those of `ids` that are active chapters, in one query. */
export async function getActiveChapterSlugs(db: D1Database, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT slug FROM chapters WHERE status = 'active' AND id IN (${ids.map(() => "?").join(", ")}) ORDER BY slug`,
    )
    .bind(...ids)
    .all<{ slug: string }>();
  return results.map((row) => row.slug);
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

/** The active state chapter for a state, which the database allows one of. */
export async function getStateChapter(db: D1Database, stateCode: string): Promise<ChapterRow | null> {
  const row = await db
    .prepare("SELECT * FROM chapters WHERE scope = 'state' AND status = 'active' AND state_code = ?")
    .bind(stateCode)
    .first<ChapterRow>();
  return row ?? null;
}

export interface CreateChapterInput {
  slug: string;
  displayName: string;
}

export async function createChapter(db: D1Database, input: CreateChapterInput): Promise<ChapterRow> {
  const id = newId();
  // Accepting members from the start, against the column's 0 default: every
  // chapter takes members, and the admin page no longer has a control that
  // could open one up later.
  await db
    .prepare(
      `INSERT INTO chapters (id, slug, display_name, accepting_members)
       VALUES (?, ?, ?, 1)`,
    )
    .bind(id, input.slug, input.displayName)
    .run();
  const chapter = await getChapterById(db, id);
  if (!chapter) throw new Error("failed to create chapter");
  return chapter;
}

/**
 * Renames a chapter. The slug is deliberately not touched: it is what the
 * `Host` header resolves to, so changing it would move the site to a different
 * subdomain and break every link, bookmark and DNS record pointing at the old
 * one. A name is what the chapter is called; a slug is where it lives.
 *
 * Any status, because the global admin's list shows removed chapters too and a
 * removed chapter can be reactivated — a name it can't fix while closed would
 * come back wrong.
 */
export async function setChapterDisplayName(
  db: D1Database,
  chapterId: string,
  displayName: string,
): Promise<void> {
  await db
    .prepare("UPDATE chapters SET display_name = ?, updated_at = datetime('now') WHERE id = ?")
    .bind(displayName, chapterId)
    .run();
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
  displayName?: string;
  description?: string;
  website?: string;
  membership?: string;
  /** The whole list, replacing what is stored. See ../chapters/resources.ts. */
  resources?: ChapterResource[];
  meetingLocationDoc?: string;
  logoKey?: string | null;
  faviconKey?: string | null;
  acceptingMembers?: boolean;
  requiresApproval?: boolean;
  visibility?: ChapterVisibility;
  themeAccentKey?: string;
  /** An id from CHAPTER_TIMEZONES — see apps/chapters' src/lib/time/timezones.ts. */
  timezone?: string;
  /** A code from CHAPTER_STATE_CODES — see ../chapters/states.ts. */
  stateCode?: string;
  scope?: ChapterRow["scope"];
  /** The place a local chapter covers; "" for a state chapter. */
  locality?: string;
  /** A key from CHAPTER_LEVEL_KEYS — see ../chapters/levels.ts. */
  level?: string;
  /** See ChapterRow.google_calendar_id. `null` clears it. */
  googleCalendarId?: string | null;
  /**
   * Co-chair slots, keyed by slot number. A slot is written whole: its member
   * id and its plain-text name always move together, so switching a slot from
   * one form to the other can't strand the half being abandoned. The caller
   * is responsible for having checked that a `member` slot names someone who
   * actually holds a role in this chapter — see db/roles.ts' setPositionStatements.
   */
  cochairs?: Partial<Record<CochairSlot, ChapterCochair>>;
  /** The whole list, replacing what is stored. See ../chapters/links.ts. */
  links?: ChapterLink[];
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
  if (update.meetingLocationDoc !== undefined) {
    fields.push("meeting_location_doc = ?");
    values.push(update.meetingLocationDoc);
  }
  if (update.logoKey !== undefined) {
    fields.push("logo_key = ?");
    values.push(update.logoKey);
  }
  if (update.faviconKey !== undefined) {
    fields.push("favicon_key = ?");
    values.push(update.faviconKey);
  }
  if (update.displayName !== undefined) {
    fields.push("display_name = ?");
    values.push(update.displayName);
  }
  if (update.website !== undefined) {
    fields.push("website = ?");
    values.push(update.website);
  }
  if (update.membership !== undefined) {
    fields.push("membership = ?");
    values.push(update.membership);
  }
  if (update.resources !== undefined) {
    fields.push("resources = ?");
    values.push(serializeChapterResources(update.resources));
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
  if (update.stateCode !== undefined) {
    fields.push("state_code = ?");
    values.push(update.stateCode);
  }
  if (update.scope !== undefined) {
    fields.push("scope = ?");
    values.push(update.scope);
  }
  if (update.level !== undefined) {
    fields.push("chapter_level = ?");
    values.push(update.level);
  }
  if (update.locality !== undefined) {
    fields.push("locality = ?");
    values.push(update.locality);
  }
  if (update.googleCalendarId !== undefined) {
    fields.push("google_calendar_id = ?");
    values.push(update.googleCalendarId);
  }
  if (update.links !== undefined) {
    fields.push("links = ?");
    values.push(serializeChapterLinks(update.links));
  }
  for (const slot of COCHAIR_SLOTS) {
    const cochair = update.cochairs?.[slot];
    if (cochair === undefined) continue;
    // Both columns, every time. The CHECK constraint rejects a row with both
    // halves populated, so a partial write here would fail the save outright
    // rather than quietly leaving a stale co-chair on the home page.
    fields.push(`cochair_${slot}_user_id = ?`, `cochair_${slot}_name = ?`);
    values.push(
      cochair.kind === "member" ? cochair.userId : null,
      cochair.kind === "text" ? cochair.name : "",
    );
  }

  if (fields.length === 0) return;

  fields.push("updated_at = datetime('now')");
  values.push(chapterId);

  await db
    .prepare(`UPDATE chapters SET ${fields.join(", ")} WHERE id = ?`)
    .bind(...values)
    .run();
}
