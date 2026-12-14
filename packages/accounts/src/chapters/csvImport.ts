import { CHAPTER_LEVELS } from "./levels";
import { cleanNamePart, type PersonName } from "../accounts/profile";
import {
  CHAPTER_LINK_KINDS,
  MAX_LINK_LABEL_LENGTH,
  normalizeLinkUrl,
  type ChapterLink,
  type ChapterLinkKind,
} from "./links";
import { CHAPTER_SLUG_PATTERN } from "./reservedSlugs";
import { MAX_LOCALITY_LENGTH, stateName, stateTimezone, US_STATE_CODES } from "./states";

/**
 * Reading chapters out of the spreadsheet the organization kept them in
 * before this app, so a global admin can upload it instead of typing every
 * chapter in.
 *
 * One row is one chapter. The columns are the spreadsheet's own:
 *
 *   state_code, state_name, locality, subdomain, cochairs, platform,
 *   platform_url, chapter_level
 *
 * and one more per kind of link a chapter can have (`bluesky`, `substack`, …:
 * CHAPTER_LINK_KINDS but `custom`), each holding that link's address.
 *
 * Only `state_code` is required. A row with a `locality` is a local chapter
 * covering that place, and needs a `subdomain`; a row without one is its
 * state's chapter, at its own subdomain or else at the state code. `cochairs`
 * names the chairs by the email address of their account, as `dana@example.org`
 * or `Dana Ruiz <dana@example.org>`: a chair is a person with an account, and
 * a name given beside an address goes on that account, not on the chapter.
 *
 * Columns are found by header, so their order doesn't matter, and any others
 * (the sheet's `goal` and `Sponsored`) are ignored. A file saved from a
 * spreadsheet as tab-separated reads the same as a CSV.
 *
 * Everything here is pure, so what a file turns into is tested without a
 * database. Applying it is ./chapterImport.ts's job.
 */

/** A chair the sheet names: their account's address, and the names it gives them, if any. */
export interface ImportedChair extends PersonName {
  /** Lowercased, as accounts are keyed. */
  email: string;
}

export interface ImportedChapter {
  /** 1-based, counting the header, so it matches the row a spreadsheet shows. */
  line: number;
  /** The subdomain: the sheet's, or a state chapter's state code, lowercased. */
  slug: string;
  /** What a new chapter is called: a local chapter's locality, a state chapter's state. */
  displayName: string;
  stateCode: string;
  scope: "state" | "local";
  /** The place a local chapter covers; "" for a state chapter. */
  locality: string;
  /** A level key from CHAPTER_LEVELS. */
  level: string;
  /** At most two, the chapter's two co-chair slots. */
  chairs: ImportedChair[];
  /**
   * How to join and follow the chapter, at most one of each kind. Always
   * members-only: the sheet's links are group invites and sign-up forms, and
   * publishing an invite can't be taken back. An admin can make one public
   * from the chapter's admin page.
   */
  links: ChapterLink[];
  timezone: string;
}

export type CsvImport =
  { ok: true; chapters: ImportedChapter[]; warnings: string[] } | { ok: false; errors: string[] };

/** Big enough for every chapter many times over; anything larger isn't the sheet. */
export const MAX_IMPORT_BYTES = 200_000;

/** The kinds of link a column of their own holds, named as the column is. */
const LINK_COLUMNS = CHAPTER_LINK_KINDS.filter((kind) => kind !== "custom");

/** The columns a sheet may have, as the header row names them. */
export const IMPORT_COLUMNS = [
  "state_code",
  "state_name",
  "locality",
  "subdomain",
  "cochairs",
  "platform",
  "platform_url",
  "chapter_level",
  ...LINK_COLUMNS,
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

const EMAIL = /^[^\s@<>,]+@[^\s@<>,]+\.[^\s@<>,]+$/;

/** "Dana Ruiz" as a first and a last name: the last word is the last name. */
function splitName(name: string): PersonName {
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length < 2) return { firstName: cleanNamePart(words[0] ?? ""), lastName: "" };
  return { firstName: cleanNamePart(words.slice(0, -1).join(" ")), lastName: cleanNamePart(words.at(-1)) };
}

/**
 * The chairs a cell names, or the entries in it that aren't an address. The
 * sheet wrote its chairs as prose — "Matthew M and Travis C", "Ian T (Second
 * Chair Needed)", "Griffin T, Nathan H, and others" — so notes in parentheses
 * and "others" are dropped, and entries are split on commas, semicolons, "&"
 * and "and". What is left must each be an address, alone or after a name in
 * angle brackets.
 */
export function parseChairs(cell: string): { chairs: ImportedChair[]; notAddresses: string[] } {
  const chairs: ImportedChair[] = [];
  const notAddresses: string[] = [];
  const entries = cell
    .replace(/\([^)]*\)/g, " ")
    .split(/[,;&]|\s+and\s+/i)
    .map((entry) => entry.replace(/\s+/g, " ").trim())
    .filter((entry) => entry !== "" && !/^(and )?others?$/i.test(entry));
  for (const entry of entries) {
    const bracketed = entry.match(/^(.*?)\s*<([^>]*)>$/);
    const email = (bracketed ? bracketed[2]! : entry).trim().toLowerCase();
    if (!EMAIL.test(email)) {
      notAddresses.push(entry);
      continue;
    }
    if (chairs.some((chair) => chair.email === email)) continue;
    chairs.push({ email, ...splitName(bracketed?.[1]?.trim() ?? "") });
  }
  return { chairs, notAddresses };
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
  const slugs = new Map<string, number>();
  const stateChapters = new Map<string, number>();

  rows.forEach((cells, index) => {
    const line = index + 2;
    const stateCode = cell(cells, "state_code").toUpperCase();
    if (!US_STATE_CODES.includes(stateCode)) {
      errors.push(`Row ${line}: "${stateCode}" isn't a state code.`);
      return;
    }

    const locality = cell(cells, "locality").replace(/\s+/g, " ");
    const scope = locality === "" ? "state" : "local";
    if (locality.length > MAX_LOCALITY_LENGTH) {
      errors.push(`Row ${line}: the locality is longer than ${MAX_LOCALITY_LENGTH} characters.`);
      return;
    }
    const slug = cell(cells, "subdomain").toLowerCase() || (scope === "state" ? stateCode.toLowerCase() : "");
    if (slug === "") {
      errors.push(`Row ${line}: a local chapter needs a subdomain.`);
      return;
    }
    if (!CHAPTER_SLUG_PATTERN.test(slug)) {
      errors.push(
        `Row ${line}: "${slug}" isn't a subdomain. Use lowercase letters, numbers and hyphens, starting with a letter.`,
      );
      return;
    }
    const earlier = slugs.get(slug);
    if (earlier !== undefined) {
      errors.push(`Row ${line}: the subdomain "${slug}" is already on row ${earlier}.`);
      return;
    }
    slugs.set(slug, line);
    if (scope === "state") {
      const stateRow = stateChapters.get(stateCode);
      if (stateRow !== undefined) {
        errors.push(
          `Row ${line}: ${stateCode}'s state chapter is already on row ${stateRow}. A state has one.`,
        );
        return;
      }
      stateChapters.set(stateCode, line);
    }

    const level = parseLevel(cell(cells, "chapter_level"));
    if (level === null) {
      errors.push(`Row ${line}: "${cell(cells, "chapter_level")}" isn't a chapter level.`);
      return;
    }

    const { chairs, notAddresses } = parseChairs(cell(cells, "cochairs"));
    if (notAddresses.length > 0) {
      errors.push(
        `Row ${line}: ${notAddresses.map((entry) => `"${entry}"`).join(", ")} ${notAddresses.length > 1 ? "aren't email addresses" : "isn't an email address"}. Name a chair by the address of their account.`,
      );
      return;
    }
    if (chairs.length > 2) {
      warnings.push(
        `${slug}: a chapter has two chairs, so ${chairs
          .slice(2)
          .map((chair) => chair.email)
          .join(", ")} ${chairs.length > 3 ? "were" : "was"} left out.`,
      );
    }

    const links: ChapterLink[] = [];
    const addLink = (kind: ChapterLinkKind, raw: string, label: string) => {
      const url = normalizeLinkUrl(raw);
      if (url === null) {
        warnings.push(`${slug}: the link "${raw}" isn't an https web address, so it was left out.`);
      } else if (links.some((link) => link.kind === kind)) {
        warnings.push(`${slug}: the link "${raw}" was left out, as the row has another of its kind.`);
      } else {
        links.push({
          kind,
          url,
          label: kind === "custom" ? label.slice(0, MAX_LINK_LABEL_LENGTH) : "",
          membersOnly: true,
        });
      }
    };
    for (const kind of LINK_COLUMNS) {
      const raw = cell(cells, kind);
      if (raw !== "") addLink(kind, raw, "");
    }
    const platformUrl = cell(cells, "platform_url");
    if (platformUrl !== "") {
      const url = normalizeLinkUrl(platformUrl);
      addLink(url ? linkKind(new URL(url)) : "custom", platformUrl, cell(cells, "platform") || "Join");
    }

    chapters.push({
      line,
      slug,
      displayName: scope === "local" ? locality : cell(cells, "state_name") || stateName(stateCode)!,
      stateCode,
      scope,
      locality,
      level,
      chairs: chairs.slice(0, 2),
      links,
      timezone: stateTimezone(stateCode),
    });
  });

  if (errors.length > 0) return { ok: false, errors };
  if (chapters.length === 0) return { ok: false, errors: ["The file has no chapters in it."] };
  return { ok: true, chapters, warnings };
}
