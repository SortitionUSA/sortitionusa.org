import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedUser } from "../helpers/seed";
import { updateChapterDesign } from "../../src/lib/db/chapters";
import { listActiveEvents, createEvent } from "../../src/lib/db/events";
import { expandOccurrences } from "../../src/lib/events/occurrences";
import {
  CHAPTER_TIMEZONE_IDS,
  DEFAULT_CHAPTER_TIMEZONE,
  resolveChapterTimezone,
} from "../../src/lib/time/timezones";

describe("chapter timezone", () => {
  it("defaults to a zone the app is willing to offer", async () => {
    const chapter = await seedChapter(env.DB, { slug: "tz-default", displayName: "Default" });
    // The column's SQL DEFAULT and DEFAULT_CHAPTER_TIMEZONE have to agree, or
    // a freshly created chapter opens the Design form on a zone that isn't in
    // the <select> and gets silently moved on the first save.
    expect(chapter.timezone).toBe(DEFAULT_CHAPTER_TIMEZONE);
    expect(CHAPTER_TIMEZONE_IDS).toContain(chapter.timezone);
  });

  it("persists a new zone and leaves the other settings alone", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "tz-update", displayName: "Update" },
      { description: "Original", themeAccentKey: "teal" },
    );

    await updateChapterDesign(env.DB, chapter.id, { timezone: "America/Denver" });

    const row = await env.DB.prepare("SELECT * FROM chapters WHERE id = ?").bind(chapter.id).first();
    expect(row).toMatchObject({
      timezone: "America/Denver",
      description: "Original",
      theme_accent_key: "teal",
    });
  });

  it("moves an event's real instant when the chapter's zone changes", async () => {
    const chapter = await seedChapter(env.DB, { slug: "tz-events", displayName: "Events" });
    const organizer = await seedUser(env.DB, "organizer@example.com");
    await createEvent(env.DB, {
      chapterId: chapter.id,
      title: "Chapter meeting",
      description: "",
      recurrenceType: "none",
      recurrenceAnchor: "date",
      recurrenceWeekday: null,
      recurrenceOrdinal: null,
      recurrenceEndDate: null,
      startDate: "2026-07-15",
      startTime: "19:00",
      durationMinutes: 60,
      locationType: "custom",
      locationText: "Somewhere",
      createdBy: organizer.id,
    });

    const [event] = await listActiveEvents(env.DB, chapter.id);
    const range = { from: new Date("2026-01-01T00:00:00Z"), to: new Date("2027-01-01T00:00:00Z") };

    const eastern = expandOccurrences(event!, "America/New_York", range.from, range.to);
    const pacific = expandOccurrences(event!, "America/Los_Angeles", range.from, range.to);

    // Same wall-clock row, three hours apart in UTC — the stored 19:00 is
    // local to the chapter, never an absolute instant.
    expect(eastern[0]!.startUtc.toISOString()).toBe("2026-07-15T23:00:00.000Z");
    expect(pacific[0]!.startUtc.toISOString()).toBe("2026-07-16T02:00:00.000Z");
  });

  it("renders rather than 500s when a row holds a zone ICU doesn't know", async () => {
    const chapter = await seedChapter(env.DB, { slug: "tz-corrupt", displayName: "Corrupt" });
    // Nothing in the app can write this — the action validates against
    // CHAPTER_TIMEZONE_IDS. It stands in for a hand-edited or migrated row,
    // which would otherwise take down the chapter's public home page.
    await env.DB.prepare("UPDATE chapters SET timezone = ? WHERE id = ?")
      .bind("Mars/Olympus_Mons", chapter.id)
      .run();

    const row = await env.DB.prepare("SELECT timezone FROM chapters WHERE id = ?")
      .bind(chapter.id)
      .first<{ timezone: string }>();
    expect(resolveChapterTimezone(row!.timezone)).toBe(DEFAULT_CHAPTER_TIMEZONE);
  });
});
