import type { EventRow } from "../db/types";
import type { Occurrence } from "./occurrences";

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
  occurrence: Occurrence;
  location: string;
  now: Date;
  /** A link back to the occurrence on the chapter's own site, when there is one. */
  url?: string;
}

/**
 * One VEVENT.
 *
 * The single-event download and the subscribable feed both come through here,
 * which is what keeps their UIDs identical. That matters more than it looks:
 * a person who downloads one occurrence and later subscribes to the whole
 * calendar has the same event twice, and a calendar deduplicates by UID. Two
 * spellings of the same occurrence would show them a doubled meeting.
 */
export function icsEventLines({ event, occurrence, location, now, url }: IcsEventOptions): string[] {
  const lines = [
    "BEGIN:VEVENT",
    `UID:${event.id}-${occurrence.date}@sortitionusa.org`,
    `DTSTAMP:${formatIcsUtc(now)}`,
    `DTSTART:${formatIcsUtc(occurrence.startUtc)}`,
    `DTEND:${formatIcsUtc(occurrence.endUtc)}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
  ];

  if (event.description) lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
  if (location) lines.push(`LOCATION:${escapeIcsText(location)}`);
  if (url) lines.push(`URL:${escapeIcsText(url)}`);

  lines.push("END:VEVENT");
  return lines;
}

export function buildIcsCalendar(
  event: EventRow,
  occurrence: Occurrence,
  location: string,
  now = new Date(),
): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sortition USA//Local Chapter Sites//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...icsEventLines({ event, occurrence, location, now }),
    "END:VCALENDAR",
  ];

  return lines.map(foldIcsLine).join("\r\n");
}
