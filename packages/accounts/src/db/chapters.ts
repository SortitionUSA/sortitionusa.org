import { newId } from "../ids";
import { serializeChapterLinks, type ChapterLink } from "../chapters/links";
import { serializeChapterResources, type ChapterResource } from "../chapters/resources";
import { stateName } from "../chapters/states";
import type { ChapterRow } from "./types";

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

/**
 * Why `stateCode`'s state chapter can't be another one, or null if it can: a
 * state has one. `exceptId` is the chapter asking, which may already be it.
 */
export async function stateChapterTaken(
  db: D1Database,
  stateCode: string,
  exceptId?: string,
): Promise<string | null> {
  const holder = await getStateChapter(db, stateCode);
  if (!holder || holder.id === exceptId) return null;
  return `${holder.display_name} is already the state chapter for ${stateName(stateCode) ?? stateCode}.`;
}

export interface CreateChapterInput {
  slug: string;
  displayName: string;
  /** Where it is, written with the row so no chapter exists unplaced. */
  location?: { scope: ChapterRow["scope"]; stateCode: string; locality: string; timezone?: string };
  /** Whether its site starts out public, as it does unless this is false. */
  published?: boolean;
}

export async function createChapter(db: D1Database, input: CreateChapterInput): Promise<ChapterRow> {
  const id = newId();
  // Open to sign-up from the start, against the column's 0 default; its admins
  // can make it invitation-only on /settings.
  const columns: Record<string, string | number> = {
    id,
    slug: input.slug,
    display_name: input.displayName,
    published: input.published === false ? 0 : 1,
  };
  if (input.location) {
    const { scope, stateCode, locality, timezone } = input.location;
    Object.assign(columns, { scope, state_code: stateCode, locality });
    if (timezone) columns.timezone = timezone;
  }
  const names = Object.keys(columns);
  await db
    .prepare(
      `INSERT INTO chapters (${names.join(", ")}, accepting_members)
       VALUES (${names.map(() => "?").join(", ")}, 1)`,
    )
    .bind(...Object.values(columns))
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

/** Makes a chapter's site public. Its status is left alone, so this can't reopen a removed one. */
export async function publishChapter(db: D1Database, chapterId: string): Promise<void> {
  await db
    .prepare("UPDATE chapters SET published = 1, updated_at = datetime('now') WHERE id = ?")
    .bind(chapterId)
    .run();
}

export interface ChapterDesignUpdate {
  displayName?: string;
  description?: string;
  website?: string;
  membership?: string;
  /** The whole list, replacing what is stored. See ../chapters/resources.ts. */
  resources?: ChapterResource[];
  logoKey?: string | null;
  faviconKey?: string | null;
  acceptingMembers?: boolean;
  requiresApproval?: boolean;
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
  /** See ChapterRow.luma_calendar_id. `null` clears it. */
  lumaCalendarId?: string | null;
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
  if (update.lumaCalendarId !== undefined) {
    fields.push("luma_calendar_id = ?");
    values.push(update.lumaCalendarId);
  }
  if (update.links !== undefined) {
    fields.push("links = ?");
    values.push(serializeChapterLinks(update.links));
  }
  if (fields.length === 0) return;

  fields.push("updated_at = datetime('now')");
  values.push(chapterId);

  await db
    .prepare(`UPDATE chapters SET ${fields.join(", ")} WHERE id = ?`)
    .bind(...values)
    .run();
}
