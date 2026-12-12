// Chapters, from the shared database: the same data the chapter sites show. The caller says how
// to read it — on request (./liveDatabase.ts) for the chapters page, so a chapter's change shows
// the moment it's saved, or at build time (./database.ts) for a page built ahead. Pages use only
// `getChapters()`, `Chapter` and `levels`.

import { accountPhotoUrl } from "./peopleMedia";
import { STATE_OUTLINES } from "./statePaths";

// In the order the map legend shows them, as chapters (apps/chapters/src/lib/chapters/levels.ts)
// names them.
export const levels = ["Starting", "Established", "Leading", "Local Partner", "Not assessed"] as const;
export type Level = (typeof levels)[number];

const LEVEL_NAMES: Record<string, Level> = {
  starting: "Starting",
  established: "Established",
  leading: "Leading",
  local_partner: "Local Partner",
  unassessed: "Not assessed",
};

// The labels chapters gives each kind of link (apps/chapters/src/lib/chapters/links.ts).
const LINK_LABELS: Record<string, string> = {
  signal: "Signal",
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  facebook_group: "Facebook group",
  substack: "Substack",
  twitter: "X (Twitter)",
  bluesky: "Bluesky",
  mastodon: "Mastodon",
  upscrolled: "UpScrolled",
};

export interface Chapter {
  /** chapters.id: what the accounts host's handoff to a chapter's admin names it by. */
  id: string;
  slug: string;
  name: string;
  // Two-letter code, or "" for a chapter with no state set. A state can have several chapters.
  state: string;
  // A state has at most one state chapter, and any number of local ones, each covering a locality.
  scope: "state" | "local";
  locality: string;
  level: Level;
  // A members-only chapter shows only its name, level and site here, as on chapters' own
  // public map; its co-chairs and links are for members.
  membersOnly: boolean;
  // A member co-chair carries their account's photo (users.photo_key), as chapters shows it.
  cochairs: { name: string; photo: string | null }[];
  // `kind` is chapters' (packages/accounts' chapters/links.ts), which picks the link's icon.
  links: { kind: string; label: string; url: string }[];
  site: string;
  /** Where to join it, its own sign-up, or null for a chapter not taking members. */
  join: string | null;
  /** The chapter's own favicon, on its site, or null for none. */
  favicon: string | null;
  /**
   * How many Sortition USA members it has; null for a members-only chapter. The chapters page
   * also hides it below showsMembers' threshold.
   */
  members: number | null;
}

export interface ChapterRow {
  id: string;
  slug: string;
  display_name: string;
  state_code: string;
  scope: "state" | "local";
  locality: string;
  chapter_level: string;
  visibility: "public" | "members_only";
  links: string;
  accepting_members: number;
  favicon_key: string | null;
  member_count: number;
  cochair_1_user_id: string | null;
  cochair_1_name: string;
  cochair_1_member: string | null;
  cochair_1_person: string | null;
  cochair_1_photo: string | null;
  cochair_2_user_id: string | null;
  cochair_2_name: string;
  cochair_2_member: string | null;
  cochair_2_person: string | null;
  cochair_2_photo: string | null;
}

// A member co-chair is shown by the name they set on their account, or else the name of the
// person their account is linked to (people.user_id), and never by their email, so the query
// reads no email; one with neither name isn't listed.
const QUERY = `SELECT c.id, c.slug, c.display_name, c.state_code, c.scope, c.locality, c.chapter_level, c.visibility, c.links, c.accepting_members, c.favicon_key,
  (SELECT COUNT(DISTINCT r.user_id) FROM user_roles r WHERE r.chapter_id = c.id) AS member_count,
  c.cochair_1_user_id, c.cochair_1_name, u1.display_name AS cochair_1_member,
  p1.name AS cochair_1_person, u1.photo_key AS cochair_1_photo,
  c.cochair_2_user_id, c.cochair_2_name, u2.display_name AS cochair_2_member,
  p2.name AS cochair_2_person, u2.photo_key AS cochair_2_photo
FROM chapters c
LEFT JOIN users u1 ON u1.id = c.cochair_1_user_id
LEFT JOIN users u2 ON u2.id = c.cochair_2_user_id
LEFT JOIN people p1 ON p1.user_id = c.cochair_1_user_id
LEFT JOIN people p2 ON p2.user_id = c.cochair_2_user_id
WHERE c.status = 'active'
ORDER BY c.scope = 'local', c.locality, c.display_name`;

// Where the chapter sites are served for the environment being built (../../chapter-origin.mjs).
function chapterSite(slug: string): string {
  return import.meta.env.CHAPTER_ORIGIN.replace("{slug}", slug);
}

/**
 * The subdomain the accounts host is on: chapters' global tenant, GLOBAL_ADMIN_SUBDOMAIN in
 * apps/chapters/wrangler.jsonc, the same in every environment, which tests/unit/chapters.spec.ts
 * holds this to.
 */
export const ACCOUNTS_SUBDOMAIN = "accounts";

/** Joining Sortition USA, without a chapter: the sign-up on the accounts host. */
export function nationalSignupUrl(): string {
  return `${chapterSite(ACCOUNTS_SUBDOMAIN)}/signup`;
}

/** Signing in, on the accounts host, where all authentication happens. */
export function nationalLoginUrl(): string {
  return `${chapterSite(ACCOUNTS_SUBDOMAIN)}/login`;
}

/** Whether this browser is signed in, as the accounts host tells this site's origin alone. */
export function signInStatusUrl(): string {
  return `${chapterSite(ACCOUNTS_SUBDOMAIN)}/api/auth/status`;
}

/** Someone's account, on the accounts host, as every site links to it. */
export function nationalAccountUrl(): string {
  return `${chapterSite(ACCOUNTS_SUBDOMAIN)}/account`;
}

/** Logging out where the session this site's static pages can't hold is: the accounts host. */
export function nationalLogoutUrl(): string {
  return `${chapterSite(ACCOUNTS_SUBDOMAIN)}/api/auth/logout`;
}

function cochair(row: ChapterRow, slot: 1 | 2): Chapter["cochairs"][number] | null {
  const userId = row[`cochair_${slot}_user_id`];
  const photo = row[`cochair_${slot}_photo`];
  const name = userId
    ? row[`cochair_${slot}_member`]?.trim() || row[`cochair_${slot}_person`]?.trim()
    : row[`cochair_${slot}_name`].trim();
  if (!name) return null;
  return { name, photo: userId ? accountPhotoUrl(photo) : null };
}

// Only links a chapter has marked public, and only https ones: anything unclear stays private,
// as chapters itself treats it.
function publicLinks(json: string): Chapter["links"] {
  let entries: unknown;
  try {
    entries = JSON.parse(json);
  } catch {
    return [];
  }
  if (!Array.isArray(entries)) return [];
  return entries.flatMap((entry) => {
    const { kind, url, label, membersOnly } = (entry ?? {}) as Record<string, unknown>;
    if (membersOnly !== false || typeof url !== "string" || !url.startsWith("https://")) return [];
    const name =
      kind === "custom" ? (typeof label === "string" ? label.trim() : "") : LINK_LABELS[String(kind)];
    return name ? [{ kind: String(kind), label: name, url }] : [];
  });
}

export function chapterFromRow(row: ChapterRow): Chapter {
  const membersOnly = row.visibility !== "public";
  return {
    id: row.id,
    slug: row.slug,
    name: row.display_name,
    state: row.state_code.toUpperCase(),
    scope: row.scope === "state" ? "state" : "local",
    locality: row.locality.trim(),
    level: LEVEL_NAMES[row.chapter_level] ?? "Not assessed",
    membersOnly,
    cochairs: membersOnly ? [] : [cochair(row, 1), cochair(row, 2)].filter((person) => person !== null),
    links: membersOnly ? [] : publicLinks(row.links),
    site: chapterSite(row.slug),
    join: row.accepting_members === 1 ? `${chapterSite(row.slug)}/signup` : null,
    // Under the chapter's public/ prefix, which its site serves to anyone (chapters' media route).
    favicon: row.favicon_key ? `${chapterSite(row.slug)}/media/${row.favicon_key}` : null,
    members: membersOnly ? null : row.member_count,
  };
}

// The color groups a series takes — the levels, the sponsorship levels and their split — in
// order: never group 1, the primary, which is for what a visitor presses. A longer series wraps.
export const SERIES_GROUPS = [2, 3, 4, 5] as const;
export const seriesGroup = (index: number): number => SERIES_GROUPS[index % SERIES_GROUPS.length]!;

// The gray a chapter not yet assessed is drawn in, the one level with no group, here and on the
// homepage's map (src/pages/chapters-map.svg.ts), and the lighter one it goes to when hovered.
export const UNGROUPED_GRAY = "graphite";
const UNGROUPED_HOVER = "stone";

// A level's color group, in the legend's order (SERIES_GROUPS); none for a chapter not yet
// assessed.
export function levelGroup(level: Level): number | null {
  const index = levels.indexOf(level);
  return index < SERIES_GROUPS.length ? seriesGroup(index) : null;
}

// A level's colors, from the skin, as a style attribute: its color group's dark shade as --dot,
// its faded version as --dot-faded, and the base shade as --dot-hover. A level with no group
// takes UNGROUPED_GRAY the same way, faded as a group's dark shade is.
export function levelDot(level: Level): string {
  const group = levelGroup(level);
  if (group === null) {
    const gray = `var(--${UNGROUPED_GRAY})`;
    return `--dot: ${gray}; --dot-faded: color-mix(in srgb, ${gray} var(--opacity-faded), transparent); --dot-hover: var(--${UNGROUPED_HOVER})`;
  }
  return `--dot: var(--color-${group}-dark); --dot-faded: var(--color-${group}-dark-faded); --dot-hover: var(--color-${group})`;
}

export function stateLevel(list: Chapter[]): Level {
  const rank = (chapter: Chapter) =>
    chapter.level === "Not assessed"
      ? -2
      : chapter.level === "Local Partner"
        ? -1
        : levels.indexOf(chapter.level);
  return (
    list.find((chapter) => chapter.scope === "state") ??
    list.reduce((best, chapter) => (rank(chapter) > rank(best) ? chapter : best))
  ).level;
}

/** Whether the chapter map can place a chapter: it has a state the map draws. */
export const onMap = (chapter: Chapter) => STATE_OUTLINES.some((state) => state.code === chapter.state);

/** The chapters the map can place, by state code, as the map reads them. */
export const chaptersByState = (chapters: Chapter[]) =>
  Map.groupBy(chapters.filter(onMap), (chapter) => chapter.state);

export async function getChapters(
  read: <Row>(sql: string, what: string) => Promise<Row[]>,
): Promise<Chapter[]> {
  return (await read<ChapterRow>(QUERY, "chapters")).map(chapterFromRow);
}
