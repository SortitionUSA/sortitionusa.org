import { describe, expect, it } from "vitest";
import { buildIcsFeed, calendarName } from "../../src/lib/events/icsFeed";
import { buildIcsCalendar } from "../../src/lib/events/ics";
import type { ChapterRow, EventRow } from "@sortitionusa/accounts/db/types";

const NOW = new Date("2026-09-14T12:00:00Z");
const TZ = "America/New_York";
const ROOT = "sortitionusa.org";

/** What a calendar client does before reading a property: undo RFC 5545's
 * 75-octet line folding. */
function unfold(ics: string): string {
  return ics.replace(/\r\n /g, "");
}

function chapter(overrides: Partial<ChapterRow> = {}): ChapterRow {
  return {
    id: "chapter-dc",
    slug: "dc",
    display_name: "DC Chapter",
    description: "The Washington DC chapter of Sortition USA.",
    group_photo_key: null,
    timezone: TZ,
    accepting_members: 1,
    requires_approval: 0,
    visibility: "public",
    meeting_location_doc: "",
    theme_accent_key: "default",
    state_code: "DC",
    scope: "local",
    locality: "",
    chapter_level: "leading",
    goal: "",
    google_calendar_id: null,
    cochair_1_user_id: null,
    cochair_1_name: "",
    cochair_2_user_id: null,
    cochair_2_name: "",
    links: "[]",
    status: "active",
    created_at: "2026-01-01 00:00:00",
    updated_at: "2026-01-01 00:00:00",
    ...overrides,
  };
}

function event(overrides: Partial<EventRow> = {}): EventRow {
  return {
    id: "ev-1",
    chapter_id: "chapter-dc",
    title: "Monthly meetup",
    description: "",
    recurrence_type: "none",
    recurrence_anchor: "date",
    recurrence_weekday: null,
    recurrence_ordinal: null,
    recurrence_end_date: null,
    start_date: "2026-09-22",
    start_time: "18:30",
    duration_minutes: 60,
    location_type: "custom",
    location_text: "Community hall",
    status: "active",
    created_by: null,
    created_at: "2026-01-01 00:00:00",
    updated_at: "2026-01-01 00:00:00",
    ...overrides,
  };
}

describe("buildIcsFeed", () => {
  it("is a calendar a client can name and re-poll", () => {
    const ics = buildIcsFeed({
      chapter: chapter(),
      events: [event()],
      timezone: TZ,
      origin: "https://dc.sortitionusa.org",
      rootDomain: ROOT,
      deployment: "production",
      now: NOW,
    });

    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("X-WR-CALNAME:DC Chapter · Sortition USA");
    // The refresh hints are what a subscribing client reads to decide how
    // often to come back; without them it picks its own, much longer, interval.
    expect(ics).toContain("REFRESH-INTERVAL;VALUE=DURATION:PT6H");
    expect(ics).toContain("X-PUBLISHED-TTL:PT6H");
    expect(ics.endsWith("END:VCALENDAR")).toBe(true);
    expect(ics).toContain("\r\n");
  });

  it("gives the series the UID the single-occurrence download overrides", () => {
    // A person who added one occurrence by hand and later subscribed has the
    // same meeting from two sources; calendars deduplicate by UID. The
    // download names the same series and says which instance it is, so it
    // lands as an override rather than a second meeting.
    const one = event({ recurrence_type: "monthly", start_date: "2026-09-22" });
    const occurrence = {
      date: "2026-09-22",
      startUtc: new Date("2026-09-22T22:30:00Z"),
      endUtc: new Date("2026-09-22T23:30:00Z"),
    };

    const single = buildIcsCalendar({
      event: one,
      occurrence,
      timezone: TZ,
      location: "Community hall",
      rootDomain: ROOT,
      now: NOW,
    });
    const feed = buildIcsFeed({
      chapter: chapter(),
      events: [one],
      timezone: TZ,
      origin: "https://dc.sortitionusa.org",
      rootDomain: ROOT,
      deployment: "production",
      now: NOW,
    });

    expect(single).toContain("UID:ev-1@sortitionusa.org");
    expect(feed).toContain("UID:ev-1@sortitionusa.org");
    expect(single).toContain("RECURRENCE-ID;TZID=America/New_York:20260922T183000");
    // Only the feed carries the series rule; the download is one instance of
    // it. (Both carry the VTIMEZONE's own yearly RRULEs, hence the FREQ here.)
    expect(feed).toContain("RRULE:FREQ=MONTHLY;BYMONTHDAY=22");
    expect(single).not.toContain("RRULE:FREQ=MONTHLY");
  });

  it("mints UIDs under the deployment's own domain", () => {
    const feed = buildIcsFeed({
      chapter: chapter(),
      events: [event()],
      timezone: TZ,
      origin: "https://dc.sortitionusa.dev",
      rootDomain: "sortitionusa.dev",
      deployment: "staging",
      now: NOW,
    });

    // Staging and production are different calendars, and a shared UID would
    // let one silently overwrite the other's events in a subscriber's client.
    expect(feed).toContain("UID:ev-1@sortitionusa.dev");
    expect(feed).not.toContain("@sortitionusa.org");
  });

  it("escapes text that would otherwise break the document", () => {
    const ics = buildIcsFeed({
      chapter: chapter(),
      events: [event({ title: "Meet; talk, plan", description: "Line one\r\nLine two" })],
      timezone: TZ,
      origin: "https://dc.sortitionusa.org",
      rootDomain: ROOT,
      deployment: "production",
      now: NOW,
    });

    expect(ics).toContain("SUMMARY:Meet\\; talk\\, plan");
    expect(ics).toContain("DESCRIPTION:Line one\\nLine two");
  });

  it("leaves the calendar's own name and description unescaped", () => {
    // A client unescapes a value whose type it knows, and X-WR-* is
    // registered nowhere — so an escaped comma is what a subscriber reads the
    // calendar as being called, backslash and all.
    const ics = buildIcsFeed({
      chapter: chapter({ display_name: "DC; Chapter, one", description: "Ward 1, DC; since 2026" }),
      events: [],
      timezone: TZ,
      origin: "https://dc.sortitionusa.org",
      rootDomain: ROOT,
      deployment: "production",
      now: NOW,
    });

    expect(ics).toContain("X-WR-CALNAME:DC; Chapter, one · Sortition USA");
    expect(ics).toContain("NAME:DC; Chapter, one · Sortition USA");
    expect(ics).toContain("X-WR-CALDESC:Ward 1, DC; since 2026");
  });

  it("still escapes what would break the line rather than the value", () => {
    const ics = buildIcsFeed({
      chapter: chapter({ display_name: "DC \\ Chapter", description: "One\r\nTwo" }),
      events: [],
      timezone: TZ,
      origin: "https://dc.sortitionusa.org",
      rootDomain: ROOT,
      deployment: "production",
      now: NOW,
    });

    expect(ics).toContain("X-WR-CALNAME:DC \\\\ Chapter · Sortition USA");
    expect(ics).toContain("X-WR-CALDESC:One\\nTwo");
  });

  it("points a meeting-location event at the page that renders it", () => {
    const ics = buildIcsFeed({
      chapter: chapter(),
      events: [event({ location_type: "meeting_location", location_text: null })],
      timezone: TZ,
      origin: "https://dc.sortitionusa.org",
      rootDomain: ROOT,
      deployment: "production",
      now: NOW,
    });

    // Unfolded first, the way a client reads it: this LOCATION runs past 75
    // octets, so the URL arrives split across a CRLF + space and asserting on
    // the raw string would be asserting that folding is broken.
    expect(unfold(ics)).toContain(
      "LOCATION:DC Chapter meeting location — see https://dc.sortitionusa.org/location",
    );
  });

  it("is a valid empty calendar when a chapter has no events", () => {
    const ics = buildIcsFeed({
      chapter: chapter(),
      events: [],
      timezone: TZ,
      origin: "https://dc.sortitionusa.org",
      rootDomain: ROOT,
      deployment: "production",
      now: NOW,
    });

    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).not.toContain("BEGIN:VEVENT");
    expect(ics.endsWith("END:VCALENDAR")).toBe(true);
  });
});

describe("calendarName", () => {
  it("says whose calendar it is, since a sidebar has no chapter site around it", () => {
    expect(calendarName(chapter({ display_name: "DC" }), "production")).toBe("DC · Sortition USA");
  });

  it("doesn't repeat a name that already says it", () => {
    expect(calendarName(chapter({ display_name: "Sortition USA DC" }), "production")).toBe(
      "Sortition USA DC",
    );
  });

  it("leads with the deployment anywhere but production", () => {
    // A staging subscription otherwise sits beside the real one under the same
    // name, and nothing in the sidebar says which meetings are test data.
    expect(calendarName(chapter({ display_name: "DC" }), "staging")).toBe("STAGING - DC · Sortition USA");
    expect(calendarName(chapter({ display_name: "DC" }), "preview")).toBe("PREVIEW - DC · Sortition USA");
  });
});
