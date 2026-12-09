import { CHAPTER_LEVELS } from "./levels";
import { MAX_COCHAIR_NAME_LENGTH, MAX_GOAL_LENGTH } from "./cochairs";
import { MAX_LINK_LABEL_LENGTH, normalizeLinkUrl, type ChapterLink, type ChapterLinkKind } from "./links";
import { stateName, US_STATE_CODES } from "./states";

/**
 * Reading the state chapters out of the spreadsheet the organization kept
 * them in before this app, so a global admin can upload it once instead of
 * typing every chapter in.
 *
 * One row is one state chapter. The columns are the spreadsheet's own:
 *
 *   state_code, state_name, goal, cochairs, platform, platform_url, chapter_level
 *
 * Only `state_code` is required. Columns are found by header, so their order
 * doesn't matter, and any others (the sheet's `Sponsored`) are ignored. A file
 * saved from a spreadsheet as tab-separated reads the same as a CSV.
 *
 * Everything here is pure, so what a file turns into is tested without a
 * database. Applying it is the action's job (src/actions/globalAdmin.ts).
 */

export interface ImportedChapter {
  /** 1-based, counting the header, so it matches the row a spreadsheet shows. */
  line: number;
  /** The state code, lowercased: `ca`, `dc`. */
  slug: string;
  /** A state chapter is called by its state: the sheet's state_name, or the state's own. */
  displayName: string;
  stateCode: string;
  goal: string;
  /** A level key from CHAPTER_LEVELS. */
  level: string;
  /** At most two, the database's two co-chair slots. */
  cochairs: string[];
  /**
   * How to join the chapter. Always members-only: the sheet's links are group
   * invites and sign-up forms, and publishing an invite can't be taken back.
   * An admin can make one public from the chapter's Design form.
   */
  link: ChapterLink | null;
  timezone: string;
}

export type CsvImport =
  { ok: true; chapters: ImportedChapter[]; warnings: string[] } | { ok: false; errors: string[] };

/** Big enough for every state many times over; anything larger isn't the sheet. */
export const MAX_IMPORT_BYTES = 200_000;

/** The columns a sheet may have, as the header row names them. */
export const IMPORT_COLUMNS = [
  "state_code",
  "state_name",
  "goal",
  "cochairs",
  "platform",
  "platform_url",
  "chapter_level",
] as const;

/**
 * Rows of fields. Quoted fields may hold the delimiter, newlines and doubled
 * quotes, as spreadsheets write them. Blank lines are dropped.
 */
export function parseDelimited(text: string): string[][] {
  const body = text.replace(/^\uFEFF/, "");
  const firstLine = body.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = firstLine.includes("\t") ? "\t" : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < body.length; i++) {
    const char = body[i]!;
    if (quoted) {
      if (char === '"' && body[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field === "") {
      quoted = true;
    } else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && body[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  row.push(field);
  rows.push(row);
  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ""));
}

/**
 * The level a cell names: by the sheet's leading number ("3 - Leading
 * Chapter"), or by a level's own name. Blank is not assessed.
 */
const LEVELS_BY_NUMBER: Record<string, string> = {
  "1": "starting",
  "2": "established",
  "3": "leading",
  "4": "local_partner",
};

export function parseLevel(cell: string): string | null {
  const text = cell.trim().toLowerCase();
  if (text === "") return "unassessed";
  const number = text.match(/^(\d+)/)?.[1];
  if (number) return LEVELS_BY_NUMBER[number] ?? null;
  const named = CHAPTER_LEVELS.find(
    (level) => text === level.key || text.startsWith(level.label.toLowerCase()),
  );
  return named?.key ?? null;
}

/**
 * The co-chairs a cell names. The sheet writes them as prose: "Wayne L, Alex
 * L", "Matthew M and Travis C", "Ian T (Second Chair Needed)", "Griffin T,
 * Nathan H, and others". Notes in parentheses and "others" aren't people.
 */
export function parseCochairs(cell: string): string[] {
  return cell
    .replace(/\([^)]*\)/g, " ")
    .split(/,|\band\b|&/i)
    .map((name) => name.replace(/\s+/g, " ").trim())
    .filter((name) => name !== "" && !/^others?$/i.test(name));
}

/** The service a link is on, so it shows with that service's name and icon. */
function linkKind(url: URL): ChapterLinkKind {
  const host = url.hostname.replace(/^www\./, "");
  if (host === "signal.group") return "signal";
  if (host === "chat.whatsapp.com") return "whatsapp";
  if (host === "t.me") return "telegram";
  if (host === "facebook.com" && url.pathname.startsWith("/groups/")) return "facebook_group";
  if (host.endsWith(".substack.com")) return "substack";
  if (host === "x.com" || host === "twitter.com") return "twitter";
  if (host === "bsky.app") return "bluesky";
  return "custom";
}

/**
 * Each state's clock, for the chapter's events. A state split across two zones
 * gets the one most of its people live in; an admin can change it.
 */
const STATE_TIMEZONES: Record<string, string> = {
  ...Object.fromEntries("CA NV OR WA".split(" ").map((code) => [code, "America/Los_Angeles"])),
  ...Object.fromEntries("CO ID MT NM UT WY".split(" ").map((code) => [code, "America/Denver"])),
  ...Object.fromEntries(
    "AL AR IA IL KS LA MN MO MS ND NE OK SD TN TX WI".split(" ").map((code) => [code, "America/Chicago"]),
  ),
  AZ: "America/Phoenix",
  AK: "America/Anchorage",
  HI: "Pacific/Honolulu",
};
const EASTERN = "America/New_York";

export function parseChapterCsv(text: string): CsvImport {
  const [header, ...rows] = parseDelimited(text);
  if (!header) return { ok: false, errors: ["The file is empty."] };

  const columns = new Map(header.map((name, i) => [name.trim().toLowerCase(), i]));
  if (!columns.has("state_code")) {
    return { ok: false, errors: ["The file needs a state_code column, named in its first row."] };
  }
  const cell = (cells: string[], name: string) => {
    const i = columns.get(name);
    return i === undefined ? "" : (cells[i] ?? "").trim();
  };

  const errors: string[] = [];
  const warnings: string[] = [];
  const chapters: ImportedChapter[] = [];
  const seen = new Map<string, number>();

  rows.forEach((cells, index) => {
    const line = index + 2;
    const stateCode = cell(cells, "state_code").toUpperCase();
    if (!US_STATE_CODES.includes(stateCode)) {
      errors.push(`Row ${line}: "${stateCode}" isn't a state code.`);
      return;
    }
    const earlier = seen.get(stateCode);
    if (earlier !== undefined) {
      errors.push(`Row ${line}: ${stateCode} is already on row ${earlier}. A state has one state chapter.`);
      return;
    }
    seen.set(stateCode, line);

    const level = parseLevel(cell(cells, "chapter_level"));
    if (level === null) {
      errors.push(`Row ${line}: "${cell(cells, "chapter_level")}" isn't a chapter level.`);
      return;
    }

    const goal = cell(cells, "goal");
    if (goal.length > MAX_GOAL_LENGTH) {
      errors.push(`Row ${line}: the goal is longer than ${MAX_GOAL_LENGTH} characters.`);
      return;
    }

    const named = parseCochairs(cell(cells, "cochairs"));
    if (named.some((name) => name.length > MAX_COCHAIR_NAME_LENGTH)) {
      errors.push(`Row ${line}: a co-chair's name is longer than ${MAX_COCHAIR_NAME_LENGTH} characters.`);
      return;
    }
    if (named.length > 2) {
      warnings.push(
        `${stateCode}: a chapter has two co-chairs, so ${named.slice(2).join(", ")} ${named.length > 3 ? "were" : "was"} left out.`,
      );
    }

    let link: ChapterLink | null = null;
    const rawUrl = cell(cells, "platform_url");
    if (rawUrl !== "") {
      const url = normalizeLinkUrl(rawUrl);
      if (url === null) {
        warnings.push(`${stateCode}: the link "${rawUrl}" isn't an https web address, so it was left out.`);
      } else {
        const kind = linkKind(new URL(url));
        const label = (cell(cells, "platform") || "Join").slice(0, MAX_LINK_LABEL_LENGTH);
        link = { kind, url, label: kind === "custom" ? label : "", membersOnly: true };
      }
    }

    chapters.push({
      line,
      slug: stateCode.toLowerCase(),
      displayName: cell(cells, "state_name") || stateName(stateCode)!,
      stateCode,
      goal,
      level,
      cochairs: named.slice(0, 2),
      link,
      timezone: STATE_TIMEZONES[stateCode] ?? EASTERN,
    });
  });

  if (errors.length > 0) return { ok: false, errors };
  if (chapters.length === 0) return { ok: false, errors: ["The file has no chapters in it."] };
  return { ok: true, chapters, warnings };
}
