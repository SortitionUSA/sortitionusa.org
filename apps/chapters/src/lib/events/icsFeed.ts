import { readRichText, richTextToPlainText } from "@sortitionusa/astro/richtext/document";
import type { ChapterRow, EventRow } from "@sortitionusa/accounts/db/types";
import { escapeIcsCalendarText, foldIcsLine, formatIcsUtc, icsEventLines } from "./ics";
import { vtimezoneLines } from "../time/vtimezone";

/**
 * A chapter's whole calendar as one subscribable iCalendar document.
 *
 * One VEVENT per event, carrying the RRULE for its series — so a subscribed
 * calendar holds the rule rather than a list of dates, and a meeting three
 * years out is there without anyone having re-fetched. What makes that safe is
 * that every pattern the schema can store has exactly one RRULE spelling:
 * src/lib/events/rrule.ts is the only place that decides, `month_end` exists
 * precisely so a series on the 31st has a rule that can't skip February, and
 * tests/unit/rrule.spec.ts re-expands what we publish and holds it to the same
 * dates /events renders.
 */

/**
 * How often a client should come back, as an RFC 7986 REFRESH-INTERVAL and
 * the older X-PUBLISHED-TTL that Google and Outlook actually read.
 *
 * Both are hints: Google polls subscribed calendars on its own schedule
 * (hours, sometimes longer) and is documented not to promise more. We ask for
 * the shortest interval worth asking for and let it decide. It matters less
 * now than it did when the feed shipped dates: a client that never came back
 * would still have the series right, only not the edits.
 */
const REFRESH_INTERVAL = "PT6H";

/**
 * Where an event is, as a line of text a calendar can show.
 *
 * An event at the chapter's meeting location names no place of its own, so
 * the feed points at the chapter's page. The same choice the
 * single-event route makes, kept identical on purpose: the two produce VEVENTs
 * with the same UID, and a calendar that has both should not see them disagree
 * about where the meeting is.
 */
export function feedLocation(event: EventRow, chapter: ChapterRow, origin: string): string {
  return event.location_type === "meeting_location"
    ? `${chapter.display_name} meeting location — see ${origin}/`
    : (event.location_text ?? "");
}

/**
 * What a subscriber's calendar list calls this feed.
 *
 * A chapter's `display_name` is often just its place — "DC" — which is clear on
 * the chapter's own site and says nothing in a sidebar next to someone's work
 * and family calendars. A name that already says Sortition USA isn't told twice.
 * Outside production the deployment leads, because a staging subscription is
 * otherwise the same name as the real one, sitting beside it.
 */
export function calendarName(chapter: ChapterRow, deployment: string): string {
  const name = /sortition usa/i.test(chapter.display_name)
    ? chapter.display_name
    : `${chapter.display_name} · Sortition USA`;
  return deployment === "production" ? name : `${deployment.toUpperCase()} - ${name}`;
}

/** The earliest year any DTSTART in the document will name. */
function earliestYear(events: EventRow[], now: Date): number {
  return events.reduce(
    (earliest, event) => Math.min(earliest, Number(event.start_date.slice(0, 4))),
    now.getUTCFullYear(),
  );
}

export interface IcsFeedOptions {
  chapter: ChapterRow;
  events: EventRow[];
  timezone: string;
  /** The chapter's own origin, for the links inside each entry. */
  origin: string;
  /** The domain UIDs are minted under — this deployment's, not the code's. */
  rootDomain: string;
  /** `env.DEPLOYMENT`; anything but "production" labels the calendar's name. */
  deployment: string;
  now?: Date;
}

export function buildIcsFeed({
  chapter,
  events,
  timezone,
  origin,
  rootDomain,
  deployment,
  now = new Date(),
}: IcsFeedOptions): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sortition USA//Chapters//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    // What the calendar is called once subscribed. Without it Google names
    // the calendar after the URL, which is either an opaque token or the word
    // "feed".
    `X-WR-CALNAME:${escapeIcsCalendarText(calendarName(chapter, deployment))}`,
    `NAME:${escapeIcsCalendarText(calendarName(chapter, deployment))}`,
    `X-WR-CALDESC:${escapeIcsCalendarText(richTextToPlainText(readRichText(chapter.description)))}`,
    `X-WR-TIMEZONE:${timezone}`,
    `REFRESH-INTERVAL;VALUE=DURATION:${REFRESH_INTERVAL}`,
    `X-PUBLISHED-TTL:${REFRESH_INTERVAL}`,
    // Every DTSTART below names this zone, and an RRULE against a zone the
    // client can't resolve is a series at the wrong hour for half the year.
    // It has to reach back to the oldest series here, not just to today.
    ...vtimezoneLines(timezone, earliestYear(events, now)),
  ];

  for (const event of events) {
    lines.push(
      ...icsEventLines({
        event,
        timezone,
        location: feedLocation(event, chapter, origin),
        now,
        rootDomain,
        url: `${origin}/events?month=${event.start_date.slice(0, 7)}`,
      }),
    );
  }

  lines.push("END:VCALENDAR");

  return lines.map(foldIcsLine).join("\r\n");
}

/** Re-exported so routes have one import for the whole ICS surface. */
export { formatIcsUtc };
