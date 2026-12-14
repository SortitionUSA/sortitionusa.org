import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { fakeContext } from "../helpers/fakeContext";
import { createEvent } from "../../src/lib/db/events";
import { GET as icsRoute } from "../../src/pages/api/events/[eventId]/ics";
import { getUserRoles } from "@sortitionusa/accounts/db/roles";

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

/**
 * A closed chapter's meetings are not public, and this route is outside the
 * page gate: /api is exempt there because each route answers for itself, so
 * this one has to actually do it.
 *
 * The pages that link here are already closed on such a chapter, so what this
 * refuses is a link that left the chapter — including one kept from before the
 * chapter closed itself, which is the case that makes going members-only reach
 * the events already handed out rather than only the next ones.
 */
describe("a members-only chapter's ICS download", () => {
  async function seedMeeting(slug: string, visibility: "public" | "members_only") {
    const chapter = await seedChapter(
      env.DB,
      { slug, displayName: "Chapter" },
      visibility === "members_only" ? { visibility } : {},
    );
    const creator = await seedUser(env.DB, `organizer-${slug}@example.com`);
    const event = await createEvent(env.DB, {
      chapterId: chapter.id,
      title: "Members only meetup",
      description: "",
      recurrenceType: "none",
      recurrenceAnchor: "date",
      recurrenceWeekday: null,
      recurrenceOrdinal: null,
      recurrenceEndDate: null,
      startDate: "2026-02-14",
      startTime: "18:00",
      durationMinutes: 60,
      locationType: "custom",
      locationText: "The usual spot",
      createdBy: creator.id,
    });
    return { chapter, event };
  }

  function fetchIcs(chapter: Awaited<ReturnType<typeof seedChapter>>, eventId: string, roles = []) {
    return icsRoute(
      fakeContext({
        request: new Request(
          `https://${chapter.slug}.sortitionusa.org/api/events/${eventId}/ics?date=2026-02-14`,
        ),
        tenant: { kind: "chapter", chapter },
        params: { eventId },
        roles,
      }) as never,
    ) as Promise<Response>;
  }

  it("refuses a visitor with no role, even holding a real event id", async () => {
    const { chapter, event } = await seedMeeting("ics-closed", "members_only");

    const res = await fetchIcs(chapter, event.id);

    expect(res.status).toBe(404);
    expect(await res.text()).not.toContain("Members only meetup");
  });

  it("answers a real id exactly as it answers a made-up one, so it names nothing", async () => {
    // Both ids are asked of the chapter that owns the real one, so the only
    // thing that could distinguish the answers is whether the event exists —
    // which is what the refusal has to not say. Checked before the event is
    // read, so there is nothing to tell apart.
    const { chapter, event } = await seedMeeting("ics-closed-oracle", "members_only");

    const real = await fetchIcs(chapter, event.id);
    const madeUp = await fetchIcs(chapter, "00000000-0000-4000-8000-000000000000");

    expect(real.status).toBe(madeUp.status);
    expect(await real.text()).toBe(await madeUp.text());
  });

  /*
   * The other half, and the one worth pinning: the people this is for are
   * unaffected. "Add to calendar" is a same-origin link from a page they are
   * already signed in to, so their session travels with it.
   */
  it("still serves a member of that chapter", async () => {
    const { chapter, event } = await seedMeeting("ics-member", "members_only");
    const member = await seedUser(env.DB, "member-ics@example.com");
    await seedRole(env.DB, member.id, chapter.id, "member");
    const roles = await getUserRoles(env.DB, member.id);

    const res = await fetchIcs(chapter, event.id, roles as never);

    expect(res.status).toBe(200);
    expect(await res.text()).toContain("SUMMARY:Members only meetup");
  });

  it("leaves a public chapter's download open to anyone", async () => {
    const { chapter, event } = await seedMeeting("ics-open", "public");

    const res = await fetchIcs(chapter, event.id);

    expect(res.status).toBe(200);
    expect(await res.text()).toContain("SUMMARY:Members only meetup");
  });
});
