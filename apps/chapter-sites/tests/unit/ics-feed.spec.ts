import { describe, expect, it } from "vitest";
import { buildIcsFeed, feedEntries } from "../../src/lib/events/icsFeed";
import { buildIcsCalendar } from "../../src/lib/events/ics";
import { expandOccurrences } from "../../src/lib/events/occurrences";
import type { ChapterRow, EventRow } from "../../src/lib/db/types";

const NOW = new Date("2026-09-14T12:00:00Z");
const TZ = "America/New_York";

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
    chapter_level: "leading",
    goal: "",
    cochair_1_user_id: null,
    cochair_1_name: "",
    cochair_2_user_id: null,
    cochair_2_name: "",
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

describe("the feed window", () => {
  it("carries a recurring series far enough ahead to survive between fetches", () => {
    const entries = feedEntries([event({ recurrence_type: "monthly" })], TZ, NOW);
    // Monthly, so more than a year of them — a calendar that only ever held
    // the current month would look empty to anyone planning ahead.
    expect(entries.length).toBeGreaterThan(12);
  });

  it("keeps the recent past, so an event this month doesn't vanish mid-month", () => {
    const entries = feedEntries([event({ start_date: "2026-09-01" })], TZ, NOW);
    expect(entries.map((e) => e.occurrence.date)).toContain("2026-09-01");
  });

  it("orders every event's occurrences together, by time", () => {
    const entries = feedEntries(
      [event({ id: "b", start_date: "2026-10-01" }), event({ id: "a", start_date: "2026-09-20" })],
      TZ,
      NOW,
    );
    const times = entries.map((e) => e.occurrence.startUtc.getTime());
    expect([...times].sort((x, y) => x - y)).toEqual(times);
  });
});

describe("the feed agrees with the site", () => {
  /*
   * The reason the feed expands occurrences instead of emitting RRULE. A
   * monthly event on the 31st is clamped to the last day of a short month by
   * expandOccurrences; `RRULE:FREQ=MONTHLY;BYMONTHDAY=31` skips that month
   * instead. Expressing our rules as RRULE would mean writing them twice, and
   * this is the case where the two answers differ.
   */
  it("shows the clamped day a short month gets, as the calendar page does", () => {
    const monthly = event({ start_date: "2026-01-31", recurrence_type: "monthly" });
    const entries = feedEntries([monthly], TZ, new Date("2026-02-01T12:00:00Z"));
    const dates = entries.map((e) => e.occurrence.date);

    expect(dates).toContain("2026-02-28");
    // And it is the same list the page renders, from the same function.
    const fromPage = expandOccurrences(
      monthly,
      TZ,
      new Date("2026-02-01T00:00:00Z"),
      new Date("2026-03-01T00:00:00Z"),
    ).map((o) => o.date);
    expect(dates.filter((d) => fromPage.includes(d))).toEqual(fromPage);
  });
});

describe("buildIcsFeed", () => {
  it("is a calendar a client can name and re-poll", () => {
    const ics = buildIcsFeed({
      chapter: chapter(),
      events: [event()],
      timezone: TZ,
      origin: "https://dc.sortitionusa.org",
      now: NOW,
    });

    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("X-WR-CALNAME:DC Chapter");
    // The refresh hints are what a subscribing client reads to decide how
    // often to come back; without them it picks its own, much longer, interval.
    expect(ics).toContain("REFRESH-INTERVAL;VALUE=DURATION:PT6H");
    expect(ics).toContain("X-PUBLISHED-TTL:PT6H");
    expect(ics.endsWith("END:VCALENDAR")).toBe(true);
    expect(ics).toContain("\r\n");
  });

  it("gives an occurrence the same UID the single-event download does", () => {
    // A person who added one occurrence by hand and later subscribed has the
    // same meeting twice; calendars deduplicate by UID, so two spellings
    // would show it doubled.
    const one = event();
    const occurrence = expandOccurrences(
      one,
      TZ,
      new Date("2026-09-22T00:00:00Z"),
      new Date("2026-09-23T00:00:00Z"),
    )[0]!;

    const single = buildIcsCalendar(one, occurrence, "Community hall", NOW);
    const feed = buildIcsFeed({
      chapter: chapter(),
      events: [one],
      timezone: TZ,
      origin: "https://dc.sortitionusa.org",
      now: NOW,
    });

    const uid = `UID:ev-1-2026-09-22@sortitionusa.org`;
    expect(single).toContain(uid);
    expect(feed).toContain(uid);
  });

  it("escapes text that would otherwise break the document", () => {
    const ics = buildIcsFeed({
      chapter: chapter({ display_name: "DC; Chapter, one" }),
      events: [event({ title: "Meet; talk, plan", description: "Line one\r\nLine two" })],
      timezone: TZ,
      origin: "https://dc.sortitionusa.org",
      now: NOW,
    });

    expect(ics).toContain("SUMMARY:Meet\\; talk\\, plan");
    expect(ics).toContain("DESCRIPTION:Line one\\nLine two");
    expect(ics).toContain("X-WR-CALNAME:DC\\; Chapter\\, one");
  });

  it("points a meeting-location event at the page that renders it", () => {
    const ics = buildIcsFeed({
      chapter: chapter(),
      events: [event({ location_type: "meeting_location", location_text: null })],
      timezone: TZ,
      origin: "https://dc.sortitionusa.org",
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
      now: NOW,
    });

    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).not.toContain("BEGIN:VEVENT");
    expect(ics.endsWith("END:VCALENDAR")).toBe(true);
  });
});
