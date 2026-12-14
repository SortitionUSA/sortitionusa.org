import type { EventRow } from "@sortitionusa/accounts/db/types";
import type { Occurrence } from "./occurrences";
import { localStamp, recurrenceRule } from "./rrule";
import { vtimezoneLines } from "../time/vtimezone";

export function escapeIcsText(text: string): string {
  // Normalize CRLF/CR to LF first. Textarea input arrives CRLF-encoded, and
  // an unescaped bare CR mid-property makes strict RFC 5545 parsers treat it
  // as a line break and reject or truncate the VEVENT.
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

/**
 * Escaping for the calendar's own name and description.
 *
 * Leaves `,` and `;` literal, unlike escapeIcsText. A parser only unescapes a
 * value whose type it knows, and no parser knows an X- property's — so
 * `X-WR-CALNAME:Washington\, DC Chapter` is what a subscriber sees the
 * calendar called, backslash and all. NAME is standard but new enough to land
 * in the same place. Literal is unambiguous here because none of these
 * properties permits a list of values, and `\` and a newline still have to go:
 * those break the line rather than a value.
 */
export function escapeIcsCalendarText(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/\\/g, "\\\\").replace(/\n/g, "\\n");
}

/**
 * RFC 5545 caps content lines at 75 octets; longer ones must be folded with
 * CRLF + a single leading space. Descriptions here run to 4000 chars.
 */
export function foldIcsLine(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;

  const chunks: string[] = [];
  const decoder = new TextDecoder();
  let offset = 0;
  while (offset < bytes.length) {
    // First line takes 75 octets, continuations 74 (the leading space counts).
    let limit = Math.min(offset === 0 ? 75 : 74, bytes.length - offset);
    // Don't split a multi-byte character across the fold.
    while (limit > 1 && (bytes[offset + limit]! & 0xc0) === 0x80) limit--;
    chunks.push(decoder.decode(bytes.subarray(offset, offset + limit)));
    offset += limit;
  }
  return chunks.join("\r\n ");
}

export function formatIcsUtc(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

export interface IcsEventOptions {
  event: EventRow;
  timezone: string;
  location: string;
  now: Date;
  /** The domain UIDs are minted under — this deployment's, not the code's. */
  rootDomain: string;
  /** A link back to the occurrence on the chapter's own site, when there is one. */
  url?: string;
  /**
   * One occurrence to pin this VEVENT to, for the single-occurrence download.
   * Omitted, the VEVENT is the series and carries its RRULE.
   */
  occurrence?: Occurrence;
}

/**
 * One VEVENT: either a whole series, or one occurrence of it.
 *
 * Both spellings carry the same UID, and the single occurrence adds a
 * RECURRENCE-ID naming which one it is. That is what RFC 5545 means by an
 * override, and it is the only way the two can coexist: someone who saved one
 * meeting by hand and later subscribed has the same event from two sources,
 * and a calendar deduplicates by UID. Giving the download its own UID would
 * show them a doubled meeting; giving it the series' UID with no
 * RECURRENCE-ID would let it replace the entire series.
 *
 * DTSTART is local-with-TZID rather than UTC because an RRULE repeats a wall
 * clock: 18:30 in New York is 22:30Z in July and 23:30Z in December, so a
 * rule hung off a UTC instant moves the meeting an hour every spring. DURATION
 * rather than DTEND for the same reason — an occurrence that straddles a
 * transition still lasts as long as the organizer said.
 */
export function icsEventLines({
  event,
  timezone,
  location,
  now,
  rootDomain,
  url,
  occurrence,
}: IcsEventOptions): string[] {
  const date = occurrence?.date ?? event.start_date;
  const start = `TZID=${timezone}:${localStamp(date, event.start_time)}`;

  const lines = [
    "BEGIN:VEVENT",
    `UID:${event.id}@${rootDomain}`,
    `DTSTAMP:${formatIcsUtc(now)}`,
    `DTSTART;${start}`,
    `DURATION:PT${event.duration_minutes}M`,
    `SUMMARY:${escapeIcsText(event.title)}`,
  ];

  const rule = recurrenceRule(event, timezone);
  if (occurrence) {
    if (rule) lines.push(`RECURRENCE-ID;${start}`);
  } else if (rule) {
    lines.push(`RRULE:${rule}`);
  }

  if (event.description) lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
  if (location) lines.push(`LOCATION:${escapeIcsText(location)}`);
  // URL is a URI, not TEXT (RFC 5545 3.3.13), so it carries no escaping: a
  // comma in a query string run through escapeIcsText becomes `\,` inside the
  // address the calendar entry links back to.
  if (url) lines.push(`URL:${url}`);

  lines.push("END:VEVENT");
  return lines;
}

export interface IcsCalendarOptions {
  event: EventRow;
  occurrence: Occurrence;
  timezone: string;
  location: string;
  rootDomain: string;
  now?: Date;
}

/** The "add to calendar" download: one occurrence, as its own document. */
export function buildIcsCalendar({
  event,
  occurrence,
  timezone,
  location,
  rootDomain,
  now = new Date(),
}: IcsCalendarOptions): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sortition USA//Chapters//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    // The TZID on DTSTART below names this, and a calendar that can't resolve
    // the name has to fall back to guessing the offset.
    ...vtimezoneLines(
      timezone,
      Math.min(Number(event.start_date.slice(0, 4)), Number(occurrence.date.slice(0, 4))),
    ),
    ...icsEventLines({ event, timezone, location, now, rootDomain, occurrence }),
    "END:VCALENDAR",
  ];

  return lines.map(foldIcsLine).join("\r\n");
}
