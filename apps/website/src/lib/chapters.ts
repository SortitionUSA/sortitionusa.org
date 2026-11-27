// TEMPORARY SOURCE: chapters will soon come from a relational database instead of this Google Sheet.
// Pages only use `Chapter` and `getChapters`, so only the rest of this file should need replacing.

export const levels = ["Starting", "Established", "Leading", "Local Partner"] as const;

export interface Chapter {
  state: string; // two-letter code; a state can have more than one chapter
  name: string;
  level: (typeof levels)[number];
  goal: string;
  cochairs: string[];
  contact: { label: string; url: string | null };
}

const SHEET_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vTzMNemg8wBIAywq8-nGjZX50-zg9GtBqiywQrSbNrnyxK04FEsEeNgydHtrX4JPOMluCqgrAMqZIGR/pub?output=csv";

export async function getChapters(): Promise<Chapter[]> {
  const response = await fetch(SHEET_URL, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`Could not load chapters: ${response.status}`);

  const [header, ...rows] = parseCsv(await response.text());
  if (!header?.includes("state_code")) throw new Error("Chapter sheet has no state_code column");

  return rows
    .map((row) => Object.fromEntries(header.map((key, i) => [key, (row[i] ?? "").trim()])))
    .filter((row) => row.state_code)
    .map((row) => ({
      state: row.state_code.toUpperCase(),
      name: row.state_name,
      level: levels[parseInt(row.chapter_level) - 1] ?? "Starting",
      goal: row.goal,
      cochairs: row.cochairs
        .split(",")
        .map((name) => name.trim())
        .filter(Boolean),
      contact: { label: row.platform, url: safeUrl(row.platform_url) },
    }));
}

function safeUrl(url: string) {
  return /^(https?:\/\/|mailto:)/i.test(url) ? url : null;
}

function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  // Each match is one field, quoted or not, and the comma, line break, or end that follows it.
  for (const [, quoted, plain, end] of text.matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/g)) {
    row.push(quoted?.replaceAll('""', '"') ?? plain);
    if (end === ",") continue;
    if (row.some(Boolean)) rows.push(row);
    row = [];
  }
  return rows;
}
