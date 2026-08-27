import { describe, expect, it } from "vitest";
import { buildIcsCalendar } from "../../src/lib/events/ics";
import type { EventRow } from "../../src/lib/db/types";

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
    const ics = buildIcsCalendar(event, occurrence, "123 Main St", new Date("2026-01-01T00:00:00.000Z"));

    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("END:VCALENDAR");
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("UID:event-1-2026-01-14@sortitionusa.org");
    expect(ics).toContain("DTSTART:20260114T230000Z");
    expect(ics).toContain("DTEND:20260115T003000Z");
    expect(ics).toContain("DTSTAMP:20260101T000000Z");
    expect(ics).toContain("LOCATION:123 Main St");
  });

  it("escapes semicolons, commas, and newlines in text fields", () => {
    const ics = buildIcsCalendar(event, occurrence, "", new Date());
    expect(ics).toContain("SUMMARY:Chapter Meetup\\; Fall Session");
    expect(ics).toContain("DESCRIPTION:Bring a friend\\,\\nand an idea.");
  });

  // Regression: CR was not escaped, so CRLF textarea input emitted a raw
  // carriage return mid-property, which strict RFC 5545 parsers treat as a
  // line break and reject or truncate.
  it("normalizes CRLF input so no bare carriage return survives", () => {
    const ics = buildIcsCalendar(
      { ...event, description: "line one\r\nline two\rline three" },
      occurrence,
      "",
      new Date("2026-01-01T00:00:00.000Z"),
    );
    const descriptionLine = ics.split("\r\n").find((l) => l.startsWith("DESCRIPTION:"))!;
    expect(descriptionLine).toBe("DESCRIPTION:line one\\nline two\\nline three");
  });

  it("folds content lines longer than 75 octets", () => {
    const ics = buildIcsCalendar(
      { ...event, description: "x".repeat(300) },
      occurrence,
      "",
      new Date("2026-01-01T00:00:00.000Z"),
    );
    const lines = ics.split("\r\n");
    for (const line of lines) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    // Continuation lines are marked by a single leading space.
    expect(lines.some((l) => l.startsWith(" x"))).toBe(true);
  });

  it("omits DESCRIPTION and LOCATION lines when empty", () => {
    const ics = buildIcsCalendar({ ...event, description: "" }, occurrence, "", new Date());
    expect(ics).not.toContain("DESCRIPTION:");
    expect(ics).not.toContain("LOCATION:");
  });
});
