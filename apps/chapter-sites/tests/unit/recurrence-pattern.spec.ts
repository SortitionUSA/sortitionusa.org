import { describe, expect, it } from "vitest";
import {
  isOfferedPattern,
  recurrenceFromPattern,
  recurrencePatternOptions,
} from "../../src/lib/events/recurrencePattern";

const values = (date: string | null) => recurrencePatternOptions(date).map((o) => o.value);
const labels = (date: string | null) => recurrencePatternOptions(date).map((o) => o.label);

describe("recurrencePatternOptions", () => {
  it("names the date it was given, so the choice reads as a sentence about it", () => {
    // Monday 14 September 2026: the second Monday, with a third to come.
    expect(labels("2026-09-14")).toEqual([
      "Same day of the month (the 14th)",
      "Same weekday position (2nd Monday)",
    ]);
  });

  it("offers the end of the month only to a date that is the end of the month", () => {
    // Sunday 27 September 2026 is both the fourth Sunday and the last one.
    expect(values("2026-09-27")).toEqual(["date", "weekday", "last"]);
    expect(labels("2026-09-27").at(-1)).toBe("Last of the month (last Sunday)");

    // Sunday 22 November 2026 is a fourth Sunday with a fifth behind it.
    expect(values("2026-11-22")).toEqual(["date", "weekday"]);
  });

  it("offers a fifth weekday as the last one and not as a position", () => {
    // Sunday 29 November 2026. `recurrence_ordinal IN (1, 2, 3, 4, -1)` has no
    // room for a fifth, and a fifth Sunday is the last one in any case.
    expect(values("2026-11-29")).toEqual(["date", "last"]);
    expect(labels("2026-11-29")).toEqual([
      "Same day of the month (the 29th)",
      "Last of the month (last Sunday)",
    ]);
  });

  it("falls back to examples while there is no date to describe", () => {
    // What the page renders before anything is picked, and what a browser
    // running no scripts keeps: every pattern, generically named.
    for (const date of [null, "", "not-a-date", "2026-02-30"]) {
      expect(values(date), String(date)).toEqual(["date", "weekday", "last"]);
    }
    expect(labels(null)[0]).toBe("Same day of the month (e.g. the 14th)");
  });

  it("writes ordinals the way they're said", () => {
    expect(labels("2026-09-01")[0]).toBe("Same day of the month (the 1st)");
    expect(labels("2026-09-02")[0]).toBe("Same day of the month (the 2nd)");
    expect(labels("2026-09-03")[0]).toBe("Same day of the month (the 3rd)");
    expect(labels("2026-09-11")[0]).toBe("Same day of the month (the 11th)");
    expect(labels("2026-09-21")[0]).toBe("Same day of the month (the 21st)");
    expect(labels("2026-09-23")[0]).toBe("Same day of the month (the 23rd)");
  });
});

describe("isOfferedPattern", () => {
  it("refuses a pattern the form would not have shown", () => {
    // The handler's guard: a hand-built POST asking a mid-month date to repeat
    // on the last Tuesday would move the series off the date that was picked.
    expect(isOfferedPattern("last", "2026-09-14")).toBe(false);
    expect(isOfferedPattern("weekday", "2026-11-29")).toBe(false);
  });

  it("accepts the ones it would have", () => {
    expect(isOfferedPattern("date", "2026-09-14")).toBe(true);
    expect(isOfferedPattern("weekday", "2026-09-14")).toBe(true);
    expect(isOfferedPattern("last", "2026-09-27")).toBe(true);
  });
});

describe("recurrenceFromPattern", () => {
  it("reads the weekday and its position off the date", () => {
    expect(recurrenceFromPattern("weekday", "2026-09-14")).toEqual({
      anchor: "weekday",
      weekday: 1,
      ordinal: 2,
    });
    expect(recurrenceFromPattern("last", "2026-09-27")).toEqual({
      anchor: "weekday",
      weekday: 0,
      ordinal: -1,
    });
  });

  it("stores a fifth weekday as the last one, which is the only thing it is", () => {
    expect(recurrenceFromPattern("weekday", "2026-11-29")).toEqual({
      anchor: "weekday",
      weekday: 0,
      ordinal: -1,
    });
  });

  it("anchors to the day of the month without a weekday to remember", () => {
    expect(recurrenceFromPattern("date", "2026-09-14")).toEqual({
      anchor: "date",
      weekday: null,
      ordinal: null,
    });
  });
});
