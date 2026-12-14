import {
  createChapter,
  getChapterBySlugAnyStatus,
  getStateChapter,
  updateChapterDesign,
} from "../db/chapters";
import { grantRole } from "../db/roles";
import { isEmailBlocked } from "../db/revocations";
import type { ChapterRow } from "../db/types";
import { fillUserNames, findOrCreateUser } from "../db/users";
import { setPositionEndingSessions, type LogoutScope } from "../oidc/backchannelLogout";
import { cochairUserIds } from "./cochairs";
import type { ImportedChapter } from "./csvImport";
import { readChapterLinks } from "./links";
import { isReservedSlug } from "./reservedSlugs";

export type AppliedImport =
  | { ok: true; created: string[]; updated: string[]; chairs: string[]; warnings: string[] }
  | { ok: false; problems: string[] };

/**
 * Writes parsed chapters into the registry: a new chapter for each subdomain
 * not yet taken, and the sheet's fields over an existing one's — except its
 * name and clock, which are its own, and any link of a kind it already has.
 *
 * Each chair the sheet names is made one by account, as the chapter's
 * Members page makes one: an account for the address if there is none, a
 * place in the chapter, then the chair's position, which gives someone with
 * no public name one from their account's names. Chairs are added, never
 * taken away: someone already chair stays chair, and a chapter whose two
 * slots are taken says so rather than unseating anyone.
 *
 * Every row is checked before any is written, so a file with one bad row
 * changes nothing rather than leaving half the sheet imported.
 */
export async function applyChapterImport(
  scope: LogoutScope,
  chapters: readonly ImportedChapter[],
  opts: { globalSubdomain: string; grantedBy: string },
): Promise<AppliedImport> {
  const db = scope.env.DB;
  const problems: string[] = [];
  const existing = new Map<string, ChapterRow | null>();
  for (const chapter of chapters) {
    if (isReservedSlug(chapter.slug, opts.globalSubdomain)) {
      problems.push(`${chapter.slug}: the subdomain is reserved.`);
      continue;
    }
    const row = await getChapterBySlugAnyStatus(db, chapter.slug);
    if (row?.status === "removed") {
      problems.push(`${chapter.slug}: ${row.display_name} was removed. Reactivate it first.`);
      continue;
    }
    if (row && row.state_code !== "" && row.state_code !== chapter.stateCode) {
      problems.push(`${chapter.slug}: the subdomain is ${row.display_name}, in ${row.state_code}.`);
      continue;
    }
    if (chapter.scope === "state") {
      const holder = await getStateChapter(db, chapter.stateCode);
      if (holder && holder.id !== row?.id) {
        problems.push(
          `${chapter.slug}: ${holder.display_name} is already ${chapter.stateCode}'s state chapter.`,
        );
        continue;
      }
    }
    for (const chair of chapter.chairs) {
      if (await isEmailBlocked(db, chair.email)) {
        problems.push(`${chapter.slug}: ${chair.email}'s membership was revoked, so they can't be a chair.`);
      }
    }
    existing.set(chapter.slug, row);
  }
  if (problems.length > 0) return { ok: false, problems };

  const created: string[] = [];
  const updated: string[] = [];
  const chairs: string[] = [];
  const warnings: string[] = [];
  for (const chapter of chapters) {
    const row = existing.get(chapter.slug) ?? null;
    const target = row ?? (await createChapter(db, { slug: chapter.slug, displayName: chapter.displayName }));
    const links = readChapterLinks(target);
    for (const link of chapter.links) {
      if (!links.some((held) => held.kind === link.kind)) links.push(link);
    }
    await updateChapterDesign(db, target.id, {
      stateCode: chapter.stateCode,
      scope: chapter.scope,
      locality: chapter.locality,
      level: chapter.level,
      links,
      ...(row ? {} : { timezone: chapter.timezone }),
    });
    if (row) updated.push(row.display_name);
    else created.push(chapter.displayName);

    const seated = cochairUserIds(target);
    for (const chair of chapter.chairs) {
      const user = await findOrCreateUser(db, chair.email);
      if (chair.firstName || chair.lastName) await fillUserNames(db, user.id, chair);
      if (seated.includes(user.id)) continue;
      await grantRole(db, user.id, target.id, "member", opts.grantedBy);
      const set = await setPositionEndingSessions(scope, {
        userId: user.id,
        chapterId: target.id,
        position: "chair",
        grantedBy: opts.grantedBy,
      });
      if (set) {
        chairs.push(`${chair.email} (${chapter.slug})`);
      } else {
        warnings.push(
          `${chapter.slug}: ${chair.email} wasn't made a chair, as the chapter has two. They're a member of it.`,
        );
      }
    }
  }
  return { ok: true, created, updated, chairs, warnings };
}
