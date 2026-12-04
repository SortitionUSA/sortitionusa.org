import { getActiveChapterSlugs } from "../db/chapters";
import { getUserRoles } from "../db/roles";
import type { UserRoleRow } from "../db/types";
import { can } from "../rbac/authorize";

/**
 * What someone may do on the wiki, read from their roles through the
 * capability table like every other permission — which is what keeps the
 * table the only thing deciding it.
 *
 * `groups` are MediaWiki user groups, and the wiki makes a login's groups
 * exactly these (PluggableAuth's group sync, in apps/wiki's
 * LocalSettings.php), at sign-in and again every ten minutes at most while
 * a session lasts, so revoking a role here reaches the wiki within that. `chapterIds` are the chapters whose section of the wiki they may
 * edit through a grant on that chapter. A global grant already covers every
 * chapter, and it arrives as `sysop`, which the wiki lets edit anything, so
 * it isn't spelled out per chapter.
 */
export interface WikiAccess {
  groups: string[];
  chapterIds: string[];
}

export function wikiAccess(roles: UserRoleRow[]): WikiAccess {
  const groups: string[] = [];
  if (can(roles, "global.wiki.administer")) groups.push("sysop", "interface-admin");
  if (can(roles, "global.wiki.edit")) groups.push("editor");

  const chapterIds = [...new Set(roles.flatMap((r) => (r.chapter_id === null ? [] : [r.chapter_id])))].filter(
    (chapterId) => can(roles, "chapter.wiki.edit", { chapterId }),
  );

  return { groups, chapterIds };
}

/**
 * What the wiki is told: the groups, and the slugs of the chapters — active
 * ones only, since a closed chapter has no section to edit, and a grant on
 * one gives no rights on the wiki.
 */
export interface WikiGrant {
  groups: string[];
  chapters: string[];
}

export async function wikiGrant(db: D1Database, roles: UserRoleRow[]): Promise<WikiGrant> {
  const { groups, chapterIds } = wikiAccess(roles);
  return { groups, chapters: await getActiveChapterSlugs(db, chapterIds) };
}

/** Whether the wiki should let them in at all: someone it gives no rights to has no business there. */
export function hasWikiAccess(grant: WikiGrant): boolean {
  return grant.groups.length > 0 || grant.chapters.length > 0;
}

/**
 * What someone may do on the wiki now, read afresh from their roles, or null
 * if they may do nothing there — the one answer both the sign-in and the
 * wiki's asking again (lib/oidc/provider.ts) give. A deleted account has no
 * roles, so it is null too.
 */
export async function currentWikiGrant(db: D1Database, userId: string): Promise<WikiGrant | null> {
  const grant = await wikiGrant(db, await getUserRoles(db, userId));
  return hasWikiAccess(grant) ? grant : null;
}
