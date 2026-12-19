import { columnsOf, EMAIL, parseDelimited, rowsPhrase } from "../csv";
import { formatStoredUtc } from "../time/stored";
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

/**
 * Squarespace's export runs to about 250 bytes a contact, so this is some
 * 24,000 of them. The website's actions take bodies twice this
 * (apps/website's astro.config.mjs), room for the upload and for its
 * confirmation, which posts the contacts back URL-encoded.
 */
export const MAX_CONTACT_IMPORT_BYTES = 6_000_000;

/** The columns whose earliest date dates the membership. */
export const CONTACT_DATE_COLUMNS = [
  "Created On",
  "Member Since",
  "Email Subscriber Since",
  "Customer Since",
] as const;

/** Before this, a date is a typo rather than a member. */
const EARLIEST_YEAR = 2000;

/** The months as Squarespace writes them, and their three-letter abbreviations. */
const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

/**
 * The zones a US site's export names its times in, by the abbreviation it
 * writes, as minutes ahead of UTC. A zone not here is no date: its offset
 * would be a guess.
 */
const ZONE_OFFSETS: Record<string, number> = {
  utc: 0,
  gmt: 0,
  est: -300,
  edt: -240,
  cst: -360,
  cdt: -300,
  mst: -420,
  mdt: -360,
  pst: -480,
  pdt: -420,
  akst: -540,
  akdt: -480,
  hst: -600,
};

/**
 * The instant a wall clock names in a zone `offset` minutes ahead of UTC, or
 * null for a clock no day has: Date.UTC rolls "February 30" into March, and
 * 25:00 into tomorrow, rather than refusing them.
 */
function wallClock(
  parts: { year: number; month: number; day: number; hour: number; minute: number; second: number },
  meridiem: string | undefined,
  offset: number,
): Date | null {
  const { year, month, day, minute, second } = parts;
  let hour = parts.hour;
  if (minute > 59 || second > 59 || hour > (meridiem ? 12 : 23) || (meridiem && hour === 0)) return null;
  if (meridiem?.toLowerCase() === "pm" && hour < 12) hour += 12;
  if (meridiem?.toLowerCase() === "am" && hour === 12) hour = 0;
  const asWritten = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (asWritten.getUTCMonth() !== month - 1 || asWritten.getUTCDate() !== day) return null;
  return new Date(asWritten.getTime() - offset * 60_000);
}

/**
 * The instant a cell's date names, as SQLite stores one, or null for a cell
 * that names none this can trust. Read are what Squarespace's export writes,
 * "December 12, 2026 at 4:42:20 PM PST", at its zone's offset; and what a
 * spreadsheet saving it again may write, "2024-03-15", "2024-03-15 10:22:00",
 * "2024-03-15T10:22:00-05:00" and "3/15/2024 4:42 PM", in UTC unless they say
 * otherwise. A date in the future or before 2000 is no date.
 */
export function parseContactDate(cell: string, now: Date = new Date()): string | null {
  const text = cell.trim().replace(/\s+/g, " ");
  if (text === "") return null;
  const time = String.raw`(?:,? (?:at )?(\d{1,2}):(\d{2})(?::(\d{2}))? ?([ap]\.?m\.?)?)?`;
  const written = text.match(
    new RegExp(String.raw`^([a-z]+)\.? (\d{1,2}),? (\d{4})${time}(?: ([a-z]+))?$`, "i"),
  );
  const us = text.match(new RegExp(String.raw`^(\d{1,2})/(\d{1,2})/(\d{4})${time}$`, "i"));
  const iso = text.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i,
  );
  const clock = (m: RegExpMatchArray, hour: number) => ({
    hour: Number(m[hour] ?? 0),
    minute: Number(m[hour + 1] ?? 0),
    second: Number(m[hour + 2] ?? 0),
  });
  const meridiem = (m: RegExpMatchArray, at: number) => m[at]?.replace(/\./g, "");

  let date: Date | null = null;
  if (written) {
    const name = written[1]!.toLowerCase();
    const month = MONTHS.findIndex((m) => m === name || (name.length === 3 && m.startsWith(name))) + 1;
    const offset = written[8] === undefined ? 0 : ZONE_OFFSETS[written[8].toLowerCase()];
    if (month === 0 || offset === undefined) return null;
    const parts = { year: Number(written[3]), month, day: Number(written[2]), ...clock(written, 4) };
    date = wallClock(parts, meridiem(written, 7), offset);
  } else if (us) {
    const parts = { year: Number(us[3]), month: Number(us[1]), day: Number(us[2]), ...clock(us, 4) };
    date = wallClock(parts, meridiem(us, 7), 0);
  } else if (iso) {
    const zone = iso[7]?.toUpperCase() ?? "Z";
    const sign = zone.startsWith("-") ? -1 : 1;
    const offset = zone === "Z" ? 0 : sign * (Number(zone.slice(1, 3)) * 60 + Number(zone.slice(-2)));
    const parts = { year: Number(iso[1]), month: Number(iso[2]), day: Number(iso[3]), ...clock(iso, 4) };
    date = wallClock(parts, undefined, offset);
  }
  if (!date || date.getUTCFullYear() < EARLIEST_YEAR || date > now) return null;
  return formatStoredUtc(date);
}

export function parseContactCsv(text: string, now: Date = new Date()): ContactCsv {
  const [header, ...rows] = parseDelimited(text);
  if (!header) return { ok: false, errors: ["The file is empty."] };

  const { has, cell } = columnsOf(header);
  if (!has("Email")) {
    return { ok: false, errors: ["The file needs an Email column, named in its first row."] };
  }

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

/** A field as a CSV writes it: quoted, its quotes doubled, only if it holds what a quote protects. */
function quoted(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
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
