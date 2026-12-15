/**
 * A timestamp as SQLite's `datetime('now')` stores it — "YYYY-MM-DD HH:MM:SS",
 * UTC, with no zone marker — as the instant it names. Parsed as written, V8
 * reads it as *local* time: correct on a Worker, which runs at UTC, and off by
 * hours in tests, local development and anything a browser renders.
 */
export function parseStoredUtc(stored: string): Date {
  return new Date(`${stored.replace(" ", "T")}Z`);
}

/** An instant as SQLite stores one, parseStoredUtc's inverse: for a timestamp that comes from elsewhere, such as an import's. */
export function formatStoredUtc(date: Date): string {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

const DAY_FORMAT = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

/**
 * The day a stored timestamp falls on — "Dec 3, 2026" — read in UTC, for
 * dates that belong to no chapter and so have no chapter timezone to read
 * them in.
 */
export function formatStoredDay(stored: string): string {
  return DAY_FORMAT.format(parseStoredUtc(stored));
}
