import { describe, expect, it } from "vitest";
import ICAL from "ical.js";
import { buildIcsFeed } from "../../src/lib/events/icsFeed";
import { expandOccurrences } from "../../src/lib/events/occurrences";
import { recurrenceRule } from "../../src/lib/events/rrule";
import type { ChapterRow, EventRow } from "@sortitionusa/accounts/db/types";

/**
 * The feed publishes a rule now, not a list of dates, so the thing worth
 * testing is that the rule means what expandOccurrences means. These tests
 * read the published document back with a real iCalendar engine and compare
 * the instants it produces against the ones /events renders — a second
 * implementation on purpose, because agreeing with ourselves proves nothing.
 */

const NOW = new Date("2026-09-15T12:00:00Z");

function chapter(overrides: Partial<ChapterRow> = {}): ChapterRow {
  return {
    id: "chapter-dc",
    slug: "dc",
    display_name: "DC Chapter",
    description: "",
    group_photo_key: null,
    timezone: "America/New_York",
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
    recurrence_type: "monthly",
    recurrence_anchor: "date",
    recurrence_weekday: null,
    recurrence_ordinal: null,
    recurrence_end_date: null,
    start_date: "2026-09-08",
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

/**
 * The UTC instants a real calendar client would put on the calendar, by
 * expanding the feed's own RRULE against the feed's own VTIMEZONE.
 */
function instantsFromFeed(row: EventRow, timezone: string, count: number): string[] {
  const ics = buildIcsFeed({
    chapter: chapter({ timezone }),
    events: [row],
    timezone,
    origin: "https://dc.sortitionusa.org",
    rootDomain: "sortitionusa.org",
    deployment: "production",
    now: NOW,
  });

  const comp = new ICAL.Component(ICAL.parse(ics));
  // Registering the calendar's VTIMEZONE is what a client does before reading
  // a DTSTART that names it; without it ical.js falls back to floating time.
  for (const vtimezone of comp.getAllSubcomponents("vtimezone")) {
    const zone = new ICAL.Timezone(vtimezone);
    if (!ICAL.TimezoneService.has(zone.tzid)) ICAL.TimezoneService.register(zone);
  }

  const vevent = comp.getAllSubcomponents("vevent")[0]!;
  const expansion = new ICAL.RecurExpansion({
    component: vevent,
    dtstart: vevent.getFirstPropertyValue("dtstart") as ICAL.Time,
  });

  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const next = expansion.next();
    if (!next) break;
    out.push(new Date(next.toJSDate()).toISOString());
  }
  return out;
}

/** The same instants the website renders, from expandOccurrences. */
function instantsFromSite(row: EventRow, timezone: string, count: number): string[] {
  return expandOccurrences(
    row,
    timezone,
    new Date(`${row.start_date}T00:00:00Z`),
    // Far enough out that a quarterly series still has 18 of them to compare.
    new Date("2036-01-01T00:00:00Z"),
  )
    .slice(0, count)
    .map((occurrence) => occurrence.startUtc.toISOString());
}

describe("the published RRULE and the rendered series", () => {
  const cases: Array<[string, EventRow, string]> = [
    [
      "a day of the month",
      event({ recurrence_anchor: "date", start_date: "2026-09-08" }),
      "America/New_York",
    ],
    [
      "the 28th, the last day every month has",
      event({ recurrence_anchor: "date", start_date: "2026-09-28" }),
      "America/New_York",
    ],
    [
      "the last day of the month",
      event({ recurrence_anchor: "month_end", start_date: "2026-09-30" }),
      "America/New_York",
    ],
    [
      "the second Tuesday",
      event({
        recurrence_anchor: "weekday",
        recurrence_weekday: 2,
        recurrence_ordinal: 2,
        start_date: "2026-09-08",
      }),
      "America/New_York",
    ],
    [
      "the last Tuesday",
      event({
        recurrence_anchor: "weekday",
        recurrence_weekday: 2,
        recurrence_ordinal: -1,
        start_date: "2026-09-29",
      }),
      "America/New_York",
    ],
    [
      "a quarterly series",
      event({ recurrence_type: "quarterly", recurrence_anchor: "date", start_date: "2026-09-08" }),
      "America/New_York",
    ],
    [
      "a zone that never changes offset",
      event({ recurrence_anchor: "date", start_date: "2026-09-08" }),
      "America/Phoenix",
    ],
    [
      "a Pacific chapter",
      event({ recurrence_anchor: "date", start_date: "2026-09-08" }),
      "America/Los_Angeles",
    ],
  ];

  for (const [label, row, timezone] of cases) {
    it(`agrees on ${label}`, () => {
      // 18 months of it: enough to cross both daylight-saving transitions,
      // which is where a rule hung off a UTC instant drifts an hour.
      expect(instantsFromFeed(row, timezone, 18)).toEqual(instantsFromSite(row, timezone, 18));
    });
  }

  it("stops where recurrence_end_date says, inclusively", () => {
    const row = event({
      recurrence_anchor: "date",
      start_date: "2026-09-08",
      recurrence_end_date: "2027-01-08",
    });
    const fromFeed = instantsFromFeed(row, "America/New_York", 12);

    expect(fromFeed).toEqual(instantsFromSite(row, "America/New_York", 12));
    // The end date's own occurrence is part of the series, not cut off before it.
    expect(fromFeed.at(-1)).toBe(new Date("2027-01-08T23:30:00Z").toISOString());
  });

  it("keeps a series at the same wall-clock hour across a daylight-saving change", () => {
    const instants = instantsFromFeed(
      event({ recurrence_anchor: "date", start_date: "2026-10-08" }),
      "America/New_York",
      2,
    );
    // 18:30 in New York is 22:30Z in October and 23:30Z in November. A rule
    // anchored to a UTC instant would hold 22:30Z and move the meeting.
    expect(instants[0]).toBe(new Date("2026-10-08T22:30:00Z").toISOString());
    expect(instants[1]).toBe(new Date("2026-11-08T23:30:00Z").toISOString());
  });
});

describe("recurrenceRule", () => {
  it("has no rule for a one-off", () => {
    expect(recurrenceRule(event({ recurrence_type: "none" }), "America/New_York")).toBeNull();
  });

  it("spells the end of the month as BYMONTHDAY=-1, which no month is missing", () => {
    expect(recurrenceRule(event({ recurrence_anchor: "month_end" }), "America/New_York")).toBe(
      "FREQ=MONTHLY;BYMONTHDAY=-1",
    );
  });

  it("steps a quarterly series three months at a time", () => {
    expect(recurrenceRule(event({ recurrence_type: "quarterly" }), "America/New_York")).toBe(
      "FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=8",
    );
  });
});
