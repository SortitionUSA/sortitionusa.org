import { describe, expect, it } from "vitest";
import {
  dayOfMonth,
  formatMonth,
  monthBounds,
  monthOf,
  monthWeeks,
  resolveMonth,
  shiftMonth,
  todayInZone,
} from "../../src/lib/events/calendar";

describe("resolveMonth", () => {
  it("takes a well-formed month from the query string", () => {
    expect(resolveMonth("2026-03", "2026-09")).toBe("2026-03");
  });

  it.each([null, "", "2026", "2026-3", "not-a-month", "2026-00", "2026-13", "2026-09-01"])(
    "falls back to the current month for %p",
    (value) => {
      // The calendar is a chapter's public page and the month is a query
      // parameter, so a value that isn't a month renders this month rather
      // than reaching Intl.DateTimeFormat and throwing.
      expect(resolveMonth(value, "2026-09")).toBe("2026-09");
    },
  );
});

describe("shiftMonth", () => {
  it("steps within a year", () => {
    expect(shiftMonth("2026-03", 1)).toBe("2026-04");
    expect(shiftMonth("2026-03", -1)).toBe("2026-02");
  });

  it("carries across a year boundary in both directions", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });

  it("keeps the two-digit month", () => {
    expect(shiftMonth("2026-09", 1)).toBe("2026-10");
    expect(shiftMonth("2026-10", -1)).toBe("2026-09");
  });
});

describe("monthBounds", () => {
  it("ends on the real last day, leap years included", () => {
    expect(monthBounds("2026-02")).toEqual({ first: "2026-02-01", last: "2026-02-28" });
    expect(monthBounds("2028-02")).toEqual({ first: "2028-02-01", last: "2028-02-29" });
    expect(monthBounds("2026-04")).toEqual({ first: "2026-04-01", last: "2026-04-30" });
  });
});

describe("monthWeeks", () => {
  it("pads both ends so every row is a full week", () => {
    const weeks = monthWeeks("2026-09");
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    // 1 September 2026 is a Tuesday: two empty cells lead the grid.
    expect(weeks[0]!.slice(0, 3)).toEqual([null, null, "2026-09-01"]);
    expect(weeks.flat().filter((cell) => cell !== null)).toHaveLength(30);
    expect(weeks.at(-1)!.at(-1)).toBeNull();
  });

  it("needs no padding when a month starts on Sunday and fills its last week", () => {
    // 1 February 2026 is a Sunday and February has 28 days: exactly four rows.
    const weeks = monthWeeks("2026-02");
    expect(weeks).toHaveLength(4);
    expect(weeks.flat().every((cell) => cell !== null)).toBe(true);
  });

  it("numbers each cell with its own day", () => {
    const dates = monthWeeks("2026-09")
      .flat()
      .filter((cell) => cell !== null);
    expect(dates.map(dayOfMonth).at(-1)).toBe(30);
  });
});

describe("todayInZone", () => {
  it("reads the wall-clock date in the chapter's zone, not the Worker's", () => {
    // 01:30 UTC is still the previous evening in New York. A calendar that
    // highlighted "today" in UTC would light the wrong cell for five hours a
    // day on the east coast.
    const instant = new Date("2026-09-15T01:30:00Z");
    expect(todayInZone(instant, "America/New_York")).toBe("2026-09-14");
    expect(todayInZone(instant, "UTC")).toBe("2026-09-15");
  });
});

describe("formatMonth", () => {
  it("names the month and year", () => {
    expect(formatMonth("2026-09")).toBe("September 2026");
    expect(formatMonth("2027-01")).toBe("January 2027");
  });
});

describe("monthOf", () => {
  it("is the month a date falls in", () => {
    expect(monthOf("2026-09-14")).toBe("2026-09");
  });
});
