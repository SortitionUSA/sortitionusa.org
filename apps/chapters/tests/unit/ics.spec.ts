import { describe, expect, it } from "vitest";
import { buildIcsCalendar, icsEventLines } from "../../src/lib/events/ics";

const TZ = "America/New_York";
const ROOT = "sortitionusa.org";
import type { EventRow } from "@sortitionusa/accounts/db/types";

const event: EventRow = {
  id: "event-1",
  chapter_id: "c1",
  title: "Chapter Meetup; Fall Session",
  description: "Bring a friend,\nand an idea.",
  recurrence_type: "none",
  recurrence_anchor: "date",
  recurrence_weekday: null,
  recurrence_ordinal: null,
  recurrence_end_date: null,
  start_date: "2026-01-14",
  start_time: "18:00",
  duration_minutes: 90,
  location_type: "custom",
  location_text: "123 Main St",
  status: "active",
  created_by: null,
  created_at: "now",
  updated_at: "now",
};

const occurrence = {
  date: "2026-01-14",
  startUtc: new Date("2026-01-14T23:00:00.000Z"),
  endUtc: new Date("2026-01-15T00:30:00.000Z"),
};

describe("buildIcsCalendar", () => {
  it("produces a valid VCALENDAR with the expected fields", () => {
    const ics = buildIcsCalendar({
      event: event,
      occurrence: occurrence,
      timezone: TZ,
      location: "123 Main St",
      rootDomain: ROOT,
      now: new Date("2026-01-01T00:00:00.000Z"),
    });

    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("END:VCALENDAR");
    expect(ics).toContain("BEGIN:VEVENT");
    // The UID names the deployment, not the codebase: a staging feed and a
    // production one must not collide in one person's calendar.
    expect(ics).toContain("UID:event-1@sortitionusa.org");
    // Local-with-TZID rather than UTC, and a duration rather than an end, so
    // the series survives a daylight-saving change — see src/lib/events/rrule.ts.
    expect(ics).toContain("DTSTART;TZID=America/New_York:20260114T180000");
    expect(ics).toContain("DURATION:PT90M");
    expect(ics).toContain("DTSTAMP:20260101T000000Z");
    expect(ics).toContain("LOCATION:123 Main St");
    // The zone the DTSTART names has to be in the document that uses it.
    expect(ics).toContain("BEGIN:VTIMEZONE");
    expect(ics).toContain("TZID:America/New_York");
  });

  it("escapes semicolons, commas, and newlines in text fields", () => {
    const ics = buildIcsCalendar({
      event: event,
      occurrence: occurrence,
      timezone: TZ,
      location: "",
      rootDomain: ROOT,
      now: new Date(),
    });
    expect(ics).toContain("SUMMARY:Chapter Meetup\\; Fall Session");
    expect(ics).toContain("DESCRIPTION:Bring a friend\\,\\nand an idea.");
  });

  // Regression: CR was not escaped, so CRLF textarea input emitted a raw
  // carriage return mid-property, which strict RFC 5545 parsers treat as a
  // line break and reject or truncate.
  it("normalizes CRLF input so no bare carriage return survives", () => {
    const ics = buildIcsCalendar({
      event: { ...event, description: "line one\r\nline two\rline three" },
      occurrence: occurrence,
      timezone: TZ,
      location: "",
      rootDomain: ROOT,
      now: new Date("2026-01-01T00:00:00.000Z"),
    });
    const descriptionLine = ics.split("\r\n").find((l) => l.startsWith("DESCRIPTION:"))!;
    expect(descriptionLine).toBe("DESCRIPTION:line one\\nline two\\nline three");
  });

  it("folds content lines longer than 75 octets", () => {
    const ics = buildIcsCalendar({
      event: { ...event, description: "x".repeat(300) },
      occurrence: occurrence,
      timezone: TZ,
      location: "",
      rootDomain: ROOT,
      now: new Date("2026-01-01T00:00:00.000Z"),
    });
    const lines = ics.split("\r\n");
    for (const line of lines) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    // Continuation lines are marked by a single leading space.
    expect(lines.some((l) => l.startsWith(" x"))).toBe(true);
  });

  it("omits DESCRIPTION and LOCATION lines when empty", () => {
    const ics = buildIcsCalendar({
      event: { ...event, description: "" },
      occurrence: occurrence,
      timezone: TZ,
      location: "",
      rootDomain: ROOT,
      now: new Date(),
    });
    expect(ics).not.toContain("DESCRIPTION:");
    expect(ics).not.toContain("LOCATION:");
  });
});

describe("icsEventLines", () => {
  it("leaves a URL unescaped, because a URI is not TEXT", () => {
    // Escaped, the comma reaches the calendar entry as `\,` and the link goes
    // to an address that was never ours.
    const lines = icsEventLines({
      event,
      occurrence,
      timezone: TZ,
      location: "",
      now: new Date("2026-01-01T00:00:00.000Z"),
      rootDomain: ROOT,
      url: "https://dc.sortitionusa.org/events?month=2026-01&tag=a,b",
    });

    expect(lines).toContain("URL:https://dc.sortitionusa.org/events?month=2026-01&tag=a,b");
  });
});
