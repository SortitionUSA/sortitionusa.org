import { readDatabase } from "./database";

// Chapters, read from the shared database when the site is built, the same data the chapter
// sites and their global map show. Pages use only `getChapters()`, `Chapter` and `levels`.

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
  cochairs: string[];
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
  cochair_2_user_id: string | null;
  cochair_2_name: string;
  cochair_2_member: string | null;
}

// A member co-chair is shown by the name they set on their account and never by their email,
// so the query reads only display_name; one who hasn't set a name isn't listed.
const QUERY = `SELECT c.slug, c.display_name, c.state_code, c.scope, c.locality, c.chapter_level, c.visibility, c.goal, c.links,
  c.cochair_1_user_id, c.cochair_1_name, u1.display_name AS cochair_1_member,
  c.cochair_2_user_id, c.cochair_2_name, u2.display_name AS cochair_2_member
FROM chapters c
LEFT JOIN users u1 ON u1.id = c.cochair_1_user_id
LEFT JOIN users u2 ON u2.id = c.cochair_2_user_id
WHERE c.status = 'active'
ORDER BY c.scope = 'local', c.locality, c.display_name`;

// Where the chapter sites are served for the environment being built.
function chapterSite(slug: string): string {
  const root = process.env.CLOUDFLARE_ENV === "staging" ? "sortitionusa.dev" : "sortitionusa.org";
  return `https://${slug}.${root}`;
}

function cochair(userId: string | null, member: string | null, typed: string): string | null {
  const name = (userId ? member : typed)?.trim();
  return name || null;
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
    cochairs: membersOnly
      ? []
      : [
          cochair(row.cochair_1_user_id, row.cochair_1_member, row.cochair_1_name),
          cochair(row.cochair_2_user_id, row.cochair_2_member, row.cochair_2_name),
        ].filter((name): name is string => name !== null),
    links: membersOnly ? [] : publicLinks(row.links),
    site: chapterSite(row.slug),
  };
}

let chapters: Promise<Chapter[]> | undefined;

export function getChapters(): Promise<Chapter[]> {
  chapters ??= readDatabase<ChapterRow>(QUERY, "chapters").then((rows) => rows.map(chapterFromRow));
  return chapters;
}
