import { describe, expect, it } from "vitest";
import ICAL from "ical.js";
import { vtimezoneLines } from "../../src/lib/time/vtimezone";
import { zonedTimeToUtc } from "../../src/lib/events/occurrences";
import { CHAPTER_TIMEZONES } from "../../src/lib/time/timezones";

/**
 * The VTIMEZONE is derived from one sample year and then applies forever, so
 * the thing worth testing is the years it was not derived from. These read it
 * back with a real iCalendar engine — the way a subscribing client does — and
 * check that a wall-clock time resolves to the instant ICU puts it at, a
 * decade past the year the rules were read from.
 */

const SAMPLE_YEAR = 2026;
const REFERENCE_TIME = "18:30";

function register(zone: string): ICAL.Timezone {
  const lines = vtimezoneLines(zone, SAMPLE_YEAR);
  const component = new ICAL.Component(
    ICAL.parse(["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//t//EN", ...lines, "END:VCALENDAR"].join("\r\n")),
  );
  return new ICAL.Timezone(component.getFirstSubcomponent("vtimezone")!);
}

/** Dates around both daylight-saving boundaries, plus midwinter and midsummer. */
function sampleDates(year: number): string[] {
  const days = ["01", "08", "15", "22", "29"];
  return [
    ...days.map((day) => `${year}-03-${day}`),
    ...days.map((day) => `${year}-11-${day}`),
    `${year}-01-15`,
    `${year}-07-15`,
  ];
}

describe("the VTIMEZONE a subscriber resolves DTSTART against", () => {
  for (const { id: zone } of CHAPTER_TIMEZONES) {
    it(`puts ${zone} where ICU does, ten years past the year it was read from`, () => {
      const icalZone = register(zone);

      for (let year = SAMPLE_YEAR; year <= SAMPLE_YEAR + 10; year++) {
        for (const date of sampleDates(year)) {
          const [y, m, d] = date.split("-").map(Number) as [number, number, number];
          const [hour, minute] = REFERENCE_TIME.split(":").map(Number) as [number, number];
          const asClientReadsIt = ICAL.Time.fromData(
            { year: y, month: m, day: d, hour, minute, second: 0 },
            icalZone,
          ).toJSDate();

          expect(asClientReadsIt.toISOString(), `${zone} ${date}`).toBe(
            zonedTimeToUtc(date, REFERENCE_TIME, zone).toISOString(),
          );
        }
      }
    });
  }

  it("gives a zone that never moves the single STANDARD component RFC 5545 requires", () => {
    const lines = vtimezoneLines("America/Phoenix", SAMPLE_YEAR);

    expect(lines).toContain("BEGIN:STANDARD");
    expect(lines).not.toContain("BEGIN:DAYLIGHT");
    expect(lines).toContain("TZOFFSETTO:-0700");
  });

  it("reads the daylight-saving rule off ICU rather than assuming the statute", () => {
    const lines = vtimezoneLines("America/New_York", SAMPLE_YEAR);

    // Second Sunday in March, first Sunday in November — what US law says
    // today, but arrived at by asking where the offset actually changes.
    expect(lines).toContain("RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU");
    expect(lines).toContain("RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU");
    expect(lines).toContain("TZOFFSETFROM:-0500");
    expect(lines).toContain("TZOFFSETTO:-0400");
  });
});
