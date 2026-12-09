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
  slug: string;
  name: string;
  // Two-letter code, or "" for a chapter with no state set. A state can have several chapters.
  state: string;
  // A state has at most one state chapter, and any number of local ones, each covering a locality.
  scope: "state" | "local";
  locality: string;
  level: Level;
  // A members-only chapter shows only its name, level and site here, as on chapters' own
  // public map; its goal, co-chairs and links are for members.
  membersOnly: boolean;
  goal: string;
  // A member co-chair carries their account's photo (users.photo_key), as chapters shows it.
  cochairs: { name: string; photo: string | null }[];
  links: { label: string; url: string }[];
  site: string;
}

export interface ChapterRow {
  slug: string;
  display_name: string;
  state_code: string;
  scope: "state" | "local";
  locality: string;
  chapter_level: string;
  visibility: "public" | "members_only";
  goal: string;
  links: string;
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
const QUERY = `SELECT c.slug, c.display_name, c.state_code, c.scope, c.locality, c.chapter_level, c.visibility, c.goal, c.links,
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
 * The subdomain chapters serves its global host on — GLOBAL_ADMIN_SUBDOMAIN
 * in apps/chapters/wrangler.jsonc, the same in every environment, which
 * tests/unit/chapters.spec.ts holds this to.
 */
export const CHAPTERS_GLOBAL_SUBDOMAIN = "chapters";

/** Joining Sortition USA, without a chapter: the sign-up on chapters' global host. */
export function nationalSignupUrl(): string {
  return `${chapterSite(CHAPTERS_GLOBAL_SUBDOMAIN)}/signup`;
}

/** Signing in, on the chapters app's global host, where all authentication happens. */
export function nationalLoginUrl(): string {
  return `${chapterSite(CHAPTERS_GLOBAL_SUBDOMAIN)}/login`;
}

/** Whether this browser is signed in, as the global host tells this site's origin alone. */
export function signInStatusUrl(): string {
  return `${chapterSite(CHAPTERS_GLOBAL_SUBDOMAIN)}/api/auth/status`;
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
    return name ? [{ label: name, url }] : [];
  });
}

export function chapterFromRow(row: ChapterRow): Chapter {
  const membersOnly = row.visibility !== "public";
  return {
    slug: row.slug,
    name: row.display_name,
    state: row.state_code.toUpperCase(),
    scope: row.scope === "state" ? "state" : "local",
    locality: row.locality.trim(),
    level: LEVEL_NAMES[row.chapter_level] ?? "Not assessed",
    membersOnly,
    goal: membersOnly ? "" : row.goal.trim(),
    cochairs: membersOnly ? [] : [cochair(row, 1), cochair(row, 2)].filter((person) => person !== null),
    links: membersOnly ? [] : publicLinks(row.links),
    site: chapterSite(row.slug),
  };
}

// A level's color group, in the legend's order from group 2: never group 1, the primary, which is
// for what a visitor presses. A level past group 5 — a chapter not yet assessed — has none.
export function levelGroup(level: Level): number | null {
  const group = levels.indexOf(level) + 2;
  return group <= 5 ? group : null;
}

// A level's colors, from the skin, as a style attribute: its color group's dark shade as --dot,
// its faded version as --dot-faded, and the base shade as --dot-hover; grays for a level with no
// group.
export function levelDot(level: Level): string {
  const group = levelGroup(level);
  if (group === null) return "--dot: var(--graphite); --dot-faded: var(--silver); --dot-hover: var(--stone)";
  return `--dot: var(--color-${group}-dark); --dot-faded: var(--color-${group}-dark-faded); --dot-hover: var(--color-${group})`;
}

// The level a state's chapters shade it with on the map. Its state chapter's, if it has one.
// Otherwise, its most developed local chapter's; a local partner counts only if there is no
// chapter, and a chapter not assessed yet only if there is nothing else.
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
