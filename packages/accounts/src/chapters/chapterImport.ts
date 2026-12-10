import {
  createChapter,
  getChapterBySlugAnyStatus,
  getStateChapter,
  updateChapterDesign,
} from "../db/chapters";
import type { ChapterRow } from "../db/types";
import { readCochairs, type ChapterCochair, type CochairSlot } from "./cochairs";
import type { ImportedChapter } from "./csvImport";
import { readChapterLinks } from "./links";
import { isReservedSlug } from "./reservedSlugs";

export type AppliedImport =
  { ok: true; created: string[]; updated: string[] } | { ok: false; problems: string[] };

/**
 * A chapter that already exists keeps what it has said that the sheet can't:
 * a co-chair slot holding a member account, and a link of a kind it has.
 */
function cochairsFor(
  imported: ImportedChapter,
  existing: ChapterRow | null,
): Record<CochairSlot, ChapterCochair> {
  const stored = existing ? readCochairs(existing) : null;
  const slot = (number: CochairSlot): ChapterCochair => {
    if (stored?.[number].kind === "member") return stored[number];
    const name = imported.cochairs[number - 1];
    return name ? { kind: "text", name } : { kind: "none" };
  };
  return { 1: slot(1), 2: slot(2) };
}

/**
 * Writes parsed chapters into the registry: a new state chapter for each
 * subdomain not yet taken, and the sheet's fields over an existing one's —
 * except its name and clock, which are its own.
 *
 * Every row is checked before any is written, so a file with one bad row
 * changes nothing rather than leaving half the sheet imported.
 */
export async function applyChapterImport(
  db: D1Database,
  chapters: readonly ImportedChapter[],
  globalSubdomain: string,
): Promise<AppliedImport> {
  const problems: string[] = [];
  const existing = new Map<string, ChapterRow | null>();
  for (const chapter of chapters) {
    if (isReservedSlug(chapter.slug, globalSubdomain)) {
      problems.push(`${chapter.stateCode}: the subdomain "${chapter.slug}" is reserved.`);
      continue;
    }
    const row = await getChapterBySlugAnyStatus(db, chapter.slug);
    if (row?.status === "removed") {
      problems.push(`${chapter.stateCode}: ${row.display_name} was removed. Reactivate it first.`);
      continue;
    }
    if (row && row.state_code !== "" && row.state_code !== chapter.stateCode) {
      problems.push(
        `${chapter.stateCode}: the subdomain "${chapter.slug}" is ${row.display_name}, in ${row.state_code}.`,
      );
      continue;
    }
    const holder = await getStateChapter(db, chapter.stateCode);
    if (holder && holder.id !== row?.id) {
      problems.push(`${chapter.stateCode}: ${holder.display_name} is already its state chapter.`);
      continue;
    }
    existing.set(chapter.slug, row);
  }
  if (problems.length > 0) return { ok: false, problems };

  const created: string[] = [];
  const updated: string[] = [];
  for (const chapter of chapters) {
    const row = existing.get(chapter.slug) ?? null;
    const target = row ?? (await createChapter(db, { slug: chapter.slug, displayName: chapter.displayName }));
    const links = readChapterLinks(target);
    if (chapter.link && !links.some((link) => link.kind === chapter.link!.kind)) links.push(chapter.link);
    await updateChapterDesign(db, target.id, {
      stateCode: chapter.stateCode,
      scope: "state",
      level: chapter.level,
      goal: chapter.goal,
      cochairs: cochairsFor(chapter, row),
      links,
      ...(row ? {} : { timezone: chapter.timezone }),
    });
    if (row) updated.push(row.display_name);
    else created.push(chapter.displayName);
  }
  return { ok: true, created, updated };
}
