// Chapters, from the shared database: the same data the chapter sites show. The caller says how
// to read it — on request (./liveDatabase.ts) for the chapters page, so a chapter's change shows
// the moment it's saved, or at build time (./database.ts) for a page built ahead. Pages use only
// `getChapters()`, `Chapter` and `levels`.

import { UNNAMED_MEMBER_LABEL } from "@sortitionusa/accounts/accounts/profile";
import { visiblePerson, type VisiblePerson } from "@sortitionusa/accounts/accounts/visibility";
import { WEBSITE_DESTINATION } from "@sortitionusa/accounts/auth/sso";
import { chairTitle } from "@sortitionusa/accounts/chapters/chairs";
import { LINKED_PERSON } from "@sortitionusa/accounts/db/users";
import { personOf } from "./peopleMedia";
import { STATE_OUTLINES } from "./statePaths";

// In the order the map legend shows them, as chapters (packages/accounts' chapters/levels.ts)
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
  /** chapters.id. */
  id: string;
  slug: string;
  name: string;
  // Two-letter code, or "" for a chapter with no state set. A state can have several chapters.
  state: string;
  // A state has at most one state chapter, and any number of local ones, each covering a locality.
  scope: "state" | "local";
  locality: string;
  level: Level;
  // Its Sortition USA members, as PortraitStack draws them, the chairs titled as such. Each as much
  // as they show everyone, since the page doesn't know who is reading it: no name for a handle they
  // keep to members, and `silhouette`, a Lotty Dot, for a photo they do.
  members: {
    name: string | null;
    photo: string | null;
    silhouette: boolean;
    label: string;
    title?: string;
  }[];
  // `kind` is chapters' (packages/accounts' chapters/links.ts), which picks the link's icon.
  links: { kind: string; label: string; url: string }[];
  site: string;
  /** Where to join it, its own sign-up, or null for an invitation-only chapter. */
  join: string | null;
  /** The chapter's own favicon, on its site, or null for none. */
  favicon: string | null;
}

/** One of a chapter's members, as visiblePerson reads them. */
interface MemberRow extends VisiblePerson {
  is_chair: 0 | 1;
}

export interface ChapterRow {
  id: string;
  slug: string;
  display_name: string;
  state_code: string;
  scope: "state" | "local";
  locality: string;
  chapter_level: string;
  links: string;
  accepting_members: number;
  favicon_key: string | null;
  /** JSON list of its MemberRow, the chairs first, in the order they became chairs. */
  members: string;
}

// A chapter's members are whoever holds a role in it, and its chairs those holding `chair`, each
// read with only what they show everyone (packages/accounts' accounts/visibility.ts), and never
// their email. They are sorted outside that read, so by no name it withholds.
const QUERY = `SELECT c.id, c.slug, c.display_name, c.state_code, c.scope, c.locality, c.chapter_level, c.links, c.accepting_members, c.favicon_key,
  (SELECT json_group_array(json_object('display_name', member.display_name, 'person_name', member.person_name,
                                       'photo_key', member.photo_key, 'photo_hidden', member.photo_hidden,
                                       'is_chair', member.chair_since IS NOT NULL))
   FROM (SELECT * FROM (SELECT users.id AS id, ${visiblePerson("visitor")},
                               MIN(CASE WHEN r.role = 'chair' THEN r.created_at END) AS chair_since,
                               MIN(CASE WHEN r.role = 'chair' THEN r.rowid END) AS chair_row
                        FROM user_roles r
                        JOIN users ON users.id = r.user_id
                        ${LINKED_PERSON}
                        WHERE r.chapter_id = c.id
                        GROUP BY users.id)
         ORDER BY chair_since IS NULL, chair_since, chair_row,
                  COALESCE(NULLIF(trim(display_name), ''), person_name) IS NULL,
                  COALESCE(NULLIF(trim(display_name), ''), person_name), id) AS member) AS members
FROM chapters c
WHERE c.status = 'active' AND c.published = 1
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

/** The domain this site and every chapter's are under, for a cookie they all read. */
export function sharedDomain(): string {
  return new URL(chapterSite(ACCOUNTS_SUBDOMAIN)).hostname.split(".").slice(1).join(".");
}

/** Joining Sortition USA, without a chapter: this site's /join. */
export function nationalSignupUrl(): string {
  return "/join";
}

/**
 * Signing in from the page at `returnPath`, and back to it: on the accounts host, where all
 * authentication happens. ./accounts.ts's loginUrl, for a page built ahead.
 */
export function nationalLoginUrl(returnPath: string): string {
  const params = new URLSearchParams({ ...WEBSITE_DESTINATION, return: returnPath });
  return `${chapterSite(ACCOUNTS_SUBDOMAIN)}/login?${params}`;
}

/** Whether this browser is signed in, as the accounts host tells this site's origin alone. */
export function signInStatusUrl(): string {
  return `${chapterSite(ACCOUNTS_SUBDOMAIN)}/api/auth/status`;
}

/** Logging out where the session this site's static pages can't hold is: the accounts host. */
export function nationalLogoutUrl(): string {
  return `${chapterSite(ACCOUNTS_SUBDOMAIN)}/api/auth/logout`;
}

function members(json: string): Chapter["members"] {
  const rows = JSON.parse(json) as MemberRow[];
  const title = chairTitle(rows.filter((row) => row.is_chair).length);
  return rows.map((row) => {
    const person = personOf(row);
    return {
      ...person,
      label: person.name ?? UNNAMED_MEMBER_LABEL,
      ...(row.is_chair ? { title } : {}),
    };
  });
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
  return {
    id: row.id,
    slug: row.slug,
    name: row.display_name,
    state: row.state_code.toUpperCase(),
    scope: row.scope === "state" ? "state" : "local",
    locality: row.locality.trim(),
    level: LEVEL_NAMES[row.chapter_level] ?? "Not assessed",
    members: members(row.members),
    links: publicLinks(row.links),
    site: chapterSite(row.slug),
    join: row.accepting_members === 1 ? `${chapterSite(row.slug)}/signup` : null,
    // Under the chapter's public/ prefix, which its site serves to anyone (chapters' media route).
    favicon: row.favicon_key ? `${chapterSite(row.slug)}/media/${row.favicon_key}` : null,
  };
}

// The color groups a series takes — the levels, the chapter list's pages, the sponsorship levels and their split — in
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

// A color group's colors, from the skin, as a style attribute: its dark shade as --dot, its faded
// version as --dot-faded, and the base shade as --dot-hover.
export const groupDot = (group: number): string =>
  `--dot: var(--color-${group}-dark); --dot-faded: var(--color-${group}-dark-faded); --dot-hover: var(--color-${group})`;

// A level's colors: its group's (groupDot), or for a level with none UNGROUPED_GRAY the same way,
// faded as a group's dark shade is.
export function levelDot(level: Level): string {
  const group = levelGroup(level);
  if (group === null) {
    const gray = `var(--${UNGROUPED_GRAY})`;
    return `--dot: ${gray}; --dot-faded: color-mix(in srgb, ${gray} var(--opacity-faded), transparent); --dot-hover: var(--${UNGROUPED_HOVER})`;
  }
  return groupDot(group);
}

// How far along a level is, higher further: Leading, Established, Starting, then a local partner,
// then a chapter not yet assessed.
export const levelRank = (level: Level): number =>
  level === "Not assessed" ? -2 : level === "Local Partner" ? -1 : levels.indexOf(level);

export function stateLevel(list: Chapter[]): Level {
  return (
    list.find((chapter) => chapter.scope === "state") ??
    list.reduce((best, chapter) => (levelRank(chapter.level) > levelRank(best.level) ? chapter : best))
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
