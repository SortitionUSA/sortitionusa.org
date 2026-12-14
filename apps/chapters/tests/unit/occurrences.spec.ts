import { describe, expect, it } from "vitest";
import { expandOccurrences, zonedTimeToUtc } from "../../src/lib/events/occurrences";
import type { EventRow } from "@sortitionusa/accounts/db/types";

function event(overrides: Partial<EventRow>): EventRow {
  return {
    id: "e1",
    chapter_id: "c1",
    title: "Monthly meetup",
    description: "",
    recurrence_type: "none",
    recurrence_anchor: "date",
    recurrence_weekday: null,
    recurrence_ordinal: null,
    recurrence_end_date: null,
    start_date: "2026-01-14",
    start_time: "18:00",
    duration_minutes: 60,
    location_type: "custom",
    location_text: "Somewhere",
    status: "active",
    created_by: null,
    created_at: "now",
    updated_at: "now",
    ...overrides,
  };
}

const FAR_PAST = new Date("2020-01-01T00:00:00Z");
const FAR_FUTURE = new Date("2030-01-01T00:00:00Z");

describe("zonedTimeToUtc", () => {
  it("converts EST wall-clock time to UTC", () => {
    const utc = zonedTimeToUtc("2026-01-15", "05:00", "America/New_York");
    expect(utc.toISOString()).toBe("2026-01-15T10:00:00.000Z");
  });

  it("converts EDT (daylight saving) wall-clock time to UTC", () => {
    const utc = zonedTimeToUtc("2026-07-15", "05:00", "America/New_York");
    expect(utc.toISOString()).toBe("2026-07-15T09:00:00.000Z");
  });
});

describe("expandOccurrences", () => {
  it("returns a single occurrence for a one-off event", () => {
    const occ = expandOccurrences(event({ recurrence_type: "none" }), "UTC", FAR_PAST, FAR_FUTURE);
    expect(occ).toHaveLength(1);
    expect(occ[0]!.date).toBe("2026-01-14");
  });

  it("repeats monthly on the same day-of-month", () => {
    const occ = expandOccurrences(
      event({ recurrence_type: "monthly", recurrence_anchor: "date", recurrence_end_date: "2026-05-01" }),
      "UTC",
      FAR_PAST,
      FAR_FUTURE,
    );
    expect(occ.map((o) => o.date)).toEqual(["2026-01-14", "2026-02-14", "2026-03-14", "2026-04-14"]);
  });

  it("clamps day-of-month recurrence at short months", () => {
    const occ = expandOccurrences(
      event({
        start_date: "2026-01-31",
        recurrence_type: "monthly",
        recurrence_anchor: "date",
        recurrence_end_date: "2026-04-01",
      }),
      "UTC",
      FAR_PAST,
      FAR_FUTURE,
    );
    // 2026 is not a leap year, so February clamps to the 28th.
    expect(occ.map((o) => o.date)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
  });

  it("repeats quarterly", () => {
    const occ = expandOccurrences(
      event({ recurrence_type: "quarterly", recurrence_end_date: "2026-10-01" }),
      "UTC",
      FAR_PAST,
      FAR_FUTURE,
    );
    expect(occ.map((o) => o.date)).toEqual(["2026-01-14", "2026-04-14", "2026-07-14"]);
  });

  it("repeats on the Nth weekday of the month", () => {
    // 2nd Tuesday of each month, starting January 2026.
    const occ = expandOccurrences(
      event({
        recurrence_type: "monthly",
        recurrence_anchor: "weekday",
        recurrence_weekday: 2,
        recurrence_ordinal: 2,
        recurrence_end_date: "2026-04-01",
      }),
      "UTC",
      FAR_PAST,
      FAR_FUTURE,
    );
    expect(occ.map((o) => o.date)).toEqual(["2026-01-13", "2026-02-10", "2026-03-10"]);
    for (const o of occ) {
      expect(new Date(`${o.date}T00:00:00Z`).getUTCDay()).toBe(2);
    }
  });

  it("repeats on the last weekday of the month when ordinal is -1", () => {
    const occ = expandOccurrences(
      event({
        recurrence_type: "monthly",
        recurrence_anchor: "weekday",
        recurrence_weekday: 5, // Friday
        recurrence_ordinal: -1,
        recurrence_end_date: "2026-03-01",
      }),
      "UTC",
      FAR_PAST,
      FAR_FUTURE,
    );
    expect(occ.map((o) => o.date)).toEqual(["2026-01-30", "2026-02-27"]);
  });

  it("only returns occurrences overlapping the requested range", () => {
    const occ = expandOccurrences(
      event({ recurrence_type: "monthly", recurrence_end_date: "2026-12-01" }),
      "UTC",
      new Date("2026-03-01T00:00:00Z"),
      new Date("2026-05-01T00:00:00Z"),
    );
    expect(occ.map((o) => o.date)).toEqual(["2026-03-14", "2026-04-14"]);
  });

  // Regression: the iteration cap used to count from start_date, so a
  // long-running series exhausted its budget before reaching the requested
  // window and returned nothing — the event silently vanished from the
  // homepage, the admin calendar, and its .ics route.
  it("still returns occurrences for a monthly series that began years ago", () => {
    const occ = expandOccurrences(
      event({ start_date: "2020-01-14", recurrence_type: "monthly" }),
      "UTC",
      new Date("2026-03-01T00:00:00Z"),
      new Date("2026-05-01T00:00:00Z"),
    );
    expect(occ.map((o) => o.date)).toEqual(["2026-03-14", "2026-04-14"]);
  });

  it("still returns occurrences for a quarterly series that began years ago", () => {
    const occ = expandOccurrences(
      event({ start_date: "2015-01-14", recurrence_type: "quarterly" }),
      "UTC",
      new Date("2026-01-01T00:00:00Z"),
      new Date("2026-12-31T00:00:00Z"),
    );
    // Quarterly from January keeps the Jan/Apr/Jul/Oct cadence.
    expect(occ.map((o) => o.date)).toEqual(["2026-01-14", "2026-04-14", "2026-07-14", "2026-10-14"]);
  });

  it("keeps a long-running weekday-anchored series on its Nth-weekday cadence", () => {
    const occ = expandOccurrences(
      event({
        start_date: "2020-01-14",
        recurrence_type: "monthly",
        recurrence_anchor: "weekday",
        recurrence_weekday: 2, // Tuesday
        recurrence_ordinal: 2,
      }),
      "UTC",
      new Date("2026-03-01T00:00:00Z"),
      new Date("2026-04-30T00:00:00Z"),
    );
    expect(occ.map((o) => o.date)).toEqual(["2026-03-10", "2026-04-14"]);
  });

  // Regression: the weekday anchor was applied even to one-off events, so a
  // one-off created while "same weekday position" was selected in the form
  // silently moved off the date the organizer picked.
  it("ignores the weekday anchor for a one-off event", () => {
    const occ = expandOccurrences(
      event({
        start_date: "2026-01-14",
        recurrence_type: "none",
        recurrence_anchor: "weekday",
        recurrence_weekday: 0,
        recurrence_ordinal: 1,
      }),
      "UTC",
      FAR_PAST,
      FAR_FUTURE,
    );
    expect(occ.map((o) => o.date)).toEqual(["2026-01-14"]);
  });
});
