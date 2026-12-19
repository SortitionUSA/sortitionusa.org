import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedUser } from "../helpers/seed";
import { fakeContext } from "../helpers/fakeContext";
import { createEvent } from "../../src/lib/db/events";
import { GET as icsRoute } from "../../src/pages/api/events/[eventId]/ics";

describe("event ICS download", () => {
  it("returns a calendar attachment for a valid occurrence", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc", displayName: "DC Chapter" });
    const creator = await seedUser(env.DB, "organizer@example.com");
    const event = await createEvent(env.DB, {
      chapterId: chapter.id,
      title: "Monthly meetup",
      description: "Come join us",
      recurrenceType: "monthly",
      recurrenceAnchor: "date",
      recurrenceWeekday: null,
      recurrenceOrdinal: null,
      recurrenceEndDate: null,
      startDate: "2026-01-14",
      startTime: "18:00",
      durationMinutes: 60,
      locationType: "custom",
      locationText: "The usual spot",
      createdBy: creator.id,
    });

    const res = await icsRoute(
      fakeContext({
        request: new Request(`https://dc.sortitionusa.org/api/events/${event.id}/ics?date=2026-02-14`),
        tenant: { kind: "chapter", chapter },
        params: { eventId: event.id },
      }) as never,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/calendar");
    const body = await res.text();
    expect(body).toContain("BEGIN:VEVENT");
    expect(body).toContain("SUMMARY:Monthly meetup");
    // The series' UID, under this deployment's own domain, plus the
    // RECURRENCE-ID naming which occurrence this download is — so a
    // subscriber who has both sees one meeting, not two.
    expect(body).toContain(`UID:${event.id}@sortitionusa.org`);
    expect(body).toContain("RECURRENCE-ID;TZID=America/New_York:20260214T180000");
  });

  it("404s for a date that isn't a real occurrence", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc2", displayName: "DC Chapter" });
    const creator = await seedUser(env.DB, "organizer2@example.com");
    const event = await createEvent(env.DB, {
      chapterId: chapter.id,
      title: "One-off event",
      description: "",
      recurrenceType: "none",
      recurrenceAnchor: "date",
      recurrenceWeekday: null,
      recurrenceOrdinal: null,
      recurrenceEndDate: null,
      startDate: "2026-01-14",
      startTime: "18:00",
      durationMinutes: 60,
      locationType: "custom",
      locationText: "Somewhere",
      createdBy: creator.id,
    });

    const res = await icsRoute(
      fakeContext({
        request: new Request(`https://dc2.sortitionusa.org/api/events/${event.id}/ics?date=2026-02-14`),
        tenant: { kind: "chapter", chapter },
        params: { eventId: event.id },
      }) as never,
    );
    expect(res.status).toBe(404);
  });

  it("404s when the event belongs to a different chapter", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc3", displayName: "DC3" });
    const otherChapter = await seedChapter(env.DB, { slug: "dc4", displayName: "DC4" });
    const creator = await seedUser(env.DB, "organizer3@example.com");
    const event = await createEvent(env.DB, {
      chapterId: otherChapter.id,
      title: "Not yours",
      description: "",
      recurrenceType: "none",
      recurrenceAnchor: "date",
      recurrenceWeekday: null,
      recurrenceOrdinal: null,
      recurrenceEndDate: null,
      startDate: "2026-01-14",
      startTime: "18:00",
      durationMinutes: 60,
      locationType: "custom",
      locationText: "Somewhere",
      createdBy: creator.id,
    });

    const res = await icsRoute(
      fakeContext({
        request: new Request(`https://dc3.sortitionusa.org/api/events/${event.id}/ics?date=2026-01-14`),
        tenant: { kind: "chapter", chapter },
        params: { eventId: event.id },
      }) as never,
    );
    expect(res.status).toBe(404);
  });
});
