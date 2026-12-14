import { EMAIL, parseDelimited } from "../chapters/csvImport";
import { cleanNamePart, type PersonName } from "./profile";

/**
 * Reading the contacts Squarespace exports (Contacts → Export) — the mailing
 * list the organization kept before this app — so a global admin can make
 * every one of them a national member at once (./contactImport.ts).
 *
 * Of the export's columns only these are read:
 *
 *   Email, First Name, Last Name, and the dates below
 *
 * Addresses, phone numbers, orders and donations are left in the file: none
 * of them has a column here, and what isn't kept can't leak. Columns are
 * found by header, case ignored, so their order doesn't matter, and a file
 * saved from a spreadsheet as tab-separated reads the same.
 *
 * A contact has been with Sortition USA since the earliest of its dates, so
 * that is when its membership is dated. A row without an address — an SMS
 * subscriber, say — or with something else in its place is skipped, and the
 * preview says which rows.
 *
 * Everything here is pure, so what a file turns into is tested without a
 * database.
 */

export interface ImportedContact extends PersonName {
  /** 1-based, counting the header, so it matches the row a spreadsheet shows. */
  line: number;
  /** Lowercased, as accounts are keyed. */
  email: string;
  /** When they joined, as SQLite stores a timestamp ("YYYY-MM-DD HH:MM:SS", UTC); null for no date to go on. */
  since: string | null;
}

export type ContactCsv =
  { ok: true; contacts: ImportedContact[]; warnings: string[] } | { ok: false; errors: string[] };

/** Squarespace's export of a few thousand contacts is a few megabytes; anything far larger isn't one. */
export const MAX_CONTACT_IMPORT_BYTES = 10_000_000;

/** The columns read, as Squarespace's header names them. */
export const CONTACT_COLUMNS = ["Email", "First Name", "Last Name"] as const;

/** The columns whose earliest date dates the membership. */
export const CONTACT_DATE_COLUMNS = [
  "Created On",
  "Member Since",
  "Email Subscriber Since",
  "Customer Since",
] as const;

/** Before this, a date is a typo rather than a member. */
const EARLIEST_YEAR = 2000;

function stored(date: Date): string {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

/**
 * The instant a cell's date names, as SQLite stores one, or null for a cell
 * that names none this can trust. "2024-03-15", "2024-03-15 10:22:00",
 * "2024-03-15T10:22:00Z" and "3/15/2024" are read as UTC unless they say
 * otherwise; anything else is left to Date, which on a Worker is UTC too. A
 * date in the future or before 2000 is no date.
 */
export function parseContactDate(cell: string, now: Date = new Date()): string | null {
  const text = cell.trim();
  if (text === "") return null;
  let date: Date;
  const iso = text.match(
    /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?))?\s*(Z|[+-]\d{2}:?\d{2})?$/i,
  );
  const us = text.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]m)?)?$/i,
  );
  if (iso) {
    date = new Date(`${iso[1]}T${iso[2] ?? "00:00"}${iso[3] ?? "Z"}`);
  } else if (us) {
    let hour = Number(us[4] ?? 0);
    const meridiem = us[7]?.toLowerCase();
    if (meridiem === "pm" && hour < 12) hour += 12;
    if (meridiem === "am" && hour === 12) hour = 0;
    date = new Date(
      Date.UTC(Number(us[3]), Number(us[1]) - 1, Number(us[2]), hour, Number(us[5] ?? 0), Number(us[6] ?? 0)),
    );
    // Date.UTC rolls "2/30" into March rather than refusing it.
    if (date.getUTCMonth() !== Number(us[1]) - 1) return null;
  } else {
    date = new Date(text);
  }
  if (Number.isNaN(date.getTime())) return null;
  if (date.getUTCFullYear() < EARLIEST_YEAR || date > now) return null;
  return stored(date);
}

/** "rows 3, 9 and 12", for a list of lines that may run to thousands. */
export function rowsPhrase(lines: readonly number[]): string {
  const SHOWN = 10;
  const shown = lines.slice(0, SHOWN).map(String);
  const more = lines.length - shown.length;
  if (lines.length === 1) return `row ${lines[0]}`;
  if (more > 0) return `rows ${shown.join(", ")} and ${more} more`;
  return `rows ${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
}

export function parseContactCsv(text: string, now: Date = new Date()): ContactCsv {
  const [header, ...rows] = parseDelimited(text);
  if (!header) return { ok: false, errors: ["The file is empty."] };

  const columns = new Map(header.map((name, i) => [name.trim().toLowerCase(), i]));
  if (!columns.has("email")) {
    return { ok: false, errors: ["The file needs an Email column, named in its first row."] };
  }
  const cell = (cells: string[], name: string) => {
    const i = columns.get(name.toLowerCase());
    return i === undefined ? "" : (cells[i] ?? "").trim();
  };

  const noAddress: number[] = [];
  const notAnAddress: number[] = [];
  const undated: number[] = [];
  const byEmail = new Map<string, ImportedContact>();

  rows.forEach((cells, index) => {
    const line = index + 2;
    const email = cell(cells, "Email").toLowerCase();
    if (email === "") {
      noAddress.push(line);
      return;
    }
    if (!EMAIL.test(email)) {
      notAnAddress.push(line);
      return;
    }
    const dated = CONTACT_DATE_COLUMNS.map((column) => cell(cells, column)).filter((raw) => raw !== "");
    const dates = dated.map((raw) => parseContactDate(raw, now)).filter((date) => date !== null);
    if (dated.length > dates.length) undated.push(line);
    const since = dates.length > 0 ? dates.reduce((a, b) => (a < b ? a : b)) : null;
    const contact: ImportedContact = {
      line,
      email,
      firstName: cleanNamePart(cell(cells, "First Name")),
      lastName: cleanNamePart(cell(cells, "Last Name")),
      since,
    };

    // The same address twice is one person: the earlier date, and the first names given.
    const earlier = byEmail.get(email);
    if (!earlier) {
      byEmail.set(email, contact);
      return;
    }
    if (contact.since && (!earlier.since || contact.since < earlier.since)) earlier.since = contact.since;
    if (!earlier.firstName && !earlier.lastName) {
      earlier.firstName = contact.firstName;
      earlier.lastName = contact.lastName;
    }
  });

  const warnings: string[] = [];
  if (noAddress.length > 0) warnings.push(`Skipped, with no email address: ${rowsPhrase(noAddress)}.`);
  if (notAnAddress.length > 0) {
    warnings.push(`Skipped, with something other than an email address: ${rowsPhrase(notAnAddress)}.`);
  }
  if (undated.length > 0) warnings.push(`A date that couldn't be read was left out: ${rowsPhrase(undated)}.`);

  const contacts = [...byEmail.values()];
  if (contacts.length === 0)
    return { ok: false, errors: ["The file has no contacts with an email address."] };
  return { ok: true, contacts, warnings };
}

/** A field as a CSV writes it: always quoted, its quotes doubled. */
function quoted(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

/**
 * The contacts as the smallest file parseContactCsv reads back into the same
 * contacts: what a preview hands its confirmation, so that confirming applies
 * exactly what was previewed, read by the same rules, without the upload.
 */
export function contactsAsCsv(contacts: readonly ImportedContact[]): string {
  const lines = [["Email", "First Name", "Last Name", "Created On"].map(quoted).join(",")];
  for (const contact of contacts) {
    lines.push(
      [contact.email, contact.firstName, contact.lastName, contact.since ?? ""].map(quoted).join(","),
    );
  }
  return lines.join("\n");
}
