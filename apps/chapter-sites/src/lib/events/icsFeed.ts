import type { ChapterRow, EventRow } from "../db/types";
import { expandOccurrences, type Occurrence } from "./occurrences";
import { escapeIcsText, foldIcsLine, formatIcsUtc, icsEventLines } from "./ics";

/**
 * A chapter's whole calendar as one subscribable iCalendar document.
 *
 * Deliberately *not* built from RRULE. Expressing our recurrence rules as
 * RRULE means writing them a second time, and the two would not agree: a
 * monthly event on the 31st is clamped to the last day of a short month by
 * expandOccurrences (see clampedMonthDate), while `BYMONTHDAY=31` skips that
 * month entirely. The website would show a February meeting the subscribed
 * calendar didn't. So the feed expands the same occurrences the /events page
 * renders, through the same function, and there is no second implementation
 * to drift.
 *
 * What makes that safe is the refetch. A subscribed feed is polled — it is
 * the whole point of subscribing rather than downloading — so the window
 * below slides forward every time a client asks, and the series never runs
 * out. WINDOW_MONTHS_AHEAD is how far ahead a calendar is populated between
 * fetches, not how far the series goes.
 */
const WINDOW_MONTHS_BEHIND = 1;
const WINDOW_MONTHS_AHEAD = 24;

/**
 * How often a client should come back, as an RFC 7986 REFRESH-INTERVAL and
 * the older X-PUBLISHED-TTL that Google and Outlook actually read.
 *
 * Both are hints: Google polls subscribed calendars on its own schedule
 * (hours, sometimes longer) and is documented not to promise more. We ask for
 * the shortest interval worth asking for and let it decide.
 */
const REFRESH_INTERVAL = "PT6H";

function addMonths(date: Date, months: number): Date {
  const out = new Date(date);
  out.setUTCMonth(out.getUTCMonth() + months);
  return out;
}

export interface FeedEntry {
  event: EventRow;
  occurrence: Occurrence;
}

/**
 * Every occurrence of every active event inside the feed window, in time
 * order. Exported for the tests, which assert on the entries rather than on
 * the string.
 */
export function feedEntries(events: EventRow[], timezone: string, now: Date): FeedEntry[] {
  const rangeStart = addMonths(now, -WINDOW_MONTHS_BEHIND);
  const rangeEnd = addMonths(now, WINDOW_MONTHS_AHEAD);

  return events
    .flatMap((event) =>
      expandOccurrences(event, timezone, rangeStart, rangeEnd).map((occurrence) => ({
        event,
        occurrence,
      })),
    )
    .sort((a, b) => a.occurrence.startUtc.getTime() - b.occurrence.startUtc.getTime());
}

/**
 * Where an occurrence is, as a line of text a calendar can show.
 *
 * A chapter's meeting location is a rich-text document, and a calendar entry
 * is a single line — so rather than flattening a document into it, the feed
 * points at the page that renders it properly. The same choice the
 * single-event route makes, kept identical on purpose: the two produce
 * VEVENTs with the same UID, and a calendar that has both should not see them
 * disagree about where the meeting is.
 */
export function feedLocation(event: EventRow, chapter: ChapterRow, origin: string): string {
  return event.location_type === "meeting_location"
    ? `${chapter.display_name} meeting location — see ${origin}/location`
    : (event.location_text ?? "");
}

export interface IcsFeedOptions {
  chapter: ChapterRow;
  events: EventRow[];
  timezone: string;
  /** The chapter's own origin, for the links inside each entry. */
  origin: string;
  now?: Date;
}

export function buildIcsFeed({
  chapter,
  events,
  timezone,
  origin,
  now = new Date(),
}: IcsFeedOptions): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sortition USA//Local Chapter Sites//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    // What the calendar is called once subscribed. Without it Google names
    // the calendar after the URL, which is either an opaque token or the word
    // "feed".
    `X-WR-CALNAME:${escapeIcsText(chapter.display_name)}`,
    `NAME:${escapeIcsText(chapter.display_name)}`,
    `X-WR-CALDESC:${escapeIcsText(chapter.description)}`,
    `X-WR-TIMEZONE:${timezone}`,
    `REFRESH-INTERVAL;VALUE=DURATION:${REFRESH_INTERVAL}`,
    `X-PUBLISHED-TTL:${REFRESH_INTERVAL}`,
  ];

  for (const { event, occurrence } of feedEntries(events, timezone, now)) {
    lines.push(
      ...icsEventLines({
        event,
        occurrence,
        location: feedLocation(event, chapter, origin),
        now,
        url: `${origin}/events?month=${occurrence.date.slice(0, 7)}`,
      }),
    );
  }

  lines.push("END:VCALENDAR");

  return lines.map(foldIcsLine).join("\r\n");
}

/** Re-exported so routes have one import for the whole ICS surface. */
export { formatIcsUtc };
