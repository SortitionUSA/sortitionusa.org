import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedUser } from "../helpers/seed";
import { designChanges, type DesignIntent } from "../../src/lib/chapters/designChanges";
import { readChapterLinks } from "@sortitionusa/accounts/chapters/links";
import { readChapterResources } from "@sortitionusa/accounts/chapters/resources";
import { getChapterById } from "@sortitionusa/accounts/db/chapters";
import type { ChapterRow } from "@sortitionusa/accounts/db/types";
import { updateChapterDesign } from "@sortitionusa/accounts/db/chapters";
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
    // a freshly created chapter opens the admin page on a zone that isn't in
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

describe("chapter.google_calendar_id", () => {
  it("is absent on a freshly created chapter", async () => {
    const chapter = await seedChapter(env.DB, { slug: "cal-default", displayName: "Default" });
    expect(chapter.google_calendar_id).toBeNull();
  });

  it("persists a normalized id and leaves the other settings alone", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "cal-set", displayName: "Set" },
      { description: "Original", themeAccentKey: "teal" },
    );

    await updateChapterDesign(env.DB, chapter.id, {
      googleCalendarId: "abc123@group.calendar.google.com",
    });

    const row = await getChapterById(env.DB, chapter.id);
    expect(row).toMatchObject({
      google_calendar_id: "abc123@group.calendar.google.com",
      description: "Original",
      theme_accent_key: "teal",
    });
  });

  it("clears back to null, distinctly from leaving it untouched", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "cal-clear", displayName: "Clear" },
      { googleCalendarId: "abc123@group.calendar.google.com" },
    );

    // undefined (no key at all) must leave the column alone — the same
    // "undefined means untouched" contract every other field here has —
    // while an explicit null is the disconnect action actually sends.
    await updateChapterDesign(env.DB, chapter.id, { description: "Still set" });
    expect((await getChapterById(env.DB, chapter.id))!.google_calendar_id).toBe(
      "abc123@group.calendar.google.com",
    );

    await updateChapterDesign(env.DB, chapter.id, { googleCalendarId: null });
    expect((await getChapterById(env.DB, chapter.id))!.google_calendar_id).toBeNull();
  });
});

describe("chapter.luma_calendar_id", () => {
  it("is kept beside the Google Calendar, and cleared by null", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "cal-luma", displayName: "Luma" },
      { googleCalendarId: "abc123@group.calendar.google.com" },
    );
    expect(chapter.luma_calendar_id).toBeNull();

    await updateChapterDesign(env.DB, chapter.id, { lumaCalendarId: "cal-abc123" });
    expect(await getChapterById(env.DB, chapter.id)).toMatchObject({
      google_calendar_id: "abc123@group.calendar.google.com",
      luma_calendar_id: "cal-abc123",
    });

    await updateChapterDesign(env.DB, chapter.id, { lumaCalendarId: null });
    expect((await getChapterById(env.DB, chapter.id))!.luma_calendar_id).toBeNull();
  });
});

/** Every section's form as rendered off this row, with nothing edited. */
function asRendered(chapter: ChapterRow, overrides: Partial<DesignIntent> = {}): DesignIntent {
  return {
    displayName: chapter.display_name,
    description: chapter.description,
    website: chapter.website,
    membership: chapter.membership,
    resources: readChapterResources(chapter),
    acceptingMembers: chapter.accepting_members === 1,
    requiresApproval: chapter.requires_approval === 1,
    visibility: chapter.visibility,
    themeAccentKey: chapter.theme_accent_key,
    timezone: chapter.timezone,
    scope: chapter.scope,
    stateCode: chapter.state_code,
    locality: chapter.locality,
    level: chapter.chapter_level,
    links: readChapterLinks(chapter),
    ...overrides,
  };
}

/**
 * A section of the admin page posts every field it has on every save, so what a save is allowed
 * to do is decided by what it actually changes. These run the diff against a
 * chapter row that has been through D1 — the column types are the thing that
 * bites, `accepting_members` being 0/1 where the form says true/false.
 */
describe("what a save changes decides what it needs", () => {
  it("asks for no capability and writes no column when the form comes back as it went out", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "chg-none", displayName: "None" },
      { description: "As it was", themeAccentKey: "teal", membership: "Come along" },
    );

    const { capabilities, update } = designChanges(chapter, asRendered(chapter)).pending();
    expect(capabilities).toEqual([]);
    expect(update).toEqual({});

    // And the write is a no-op all the way down: updated_at is the tell, since
    // updateChapterDesign stamps it on any real write.
    await updateChapterDesign(env.DB, chapter.id, update);
    const after = await getChapterById(env.DB, chapter.id);
    expect(after).toEqual(chapter);
  });

  it("asks for one capability and moves one column when one field was edited", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "chg-one", displayName: "One" },
      { description: "As it was", themeAccentKey: "teal" },
    );

    const { capabilities, update } = designChanges(
      chapter,
      asRendered(chapter, { themeAccentKey: "amber" }),
    ).pending();

    expect(capabilities).toEqual(["chapter.theme.edit"]);

    await updateChapterDesign(env.DB, chapter.id, update);
    const after = (await getChapterById(env.DB, chapter.id))!;
    expect(after.theme_accent_key).toBe("amber");
    // Everything else untouched — the fields the save never asked to write.
    expect(after.description).toBe(chapter.description);
    expect(after.visibility).toBe(chapter.visibility);
    expect(after.timezone).toBe(chapter.timezone);
    expect(after.accepting_members).toBe(chapter.accepting_members);
  });

  it("does not charge a settings capability for a membership toggle nobody moved", async () => {
    // Regression bait: comparing the form's booleans against the columns'
    // 0/1 makes every save look like it flipped both switches, which puts
    // chapter.membership.settings.edit in front of a save that only fixed a
    // typo in the description.
    const chapter = await seedChapter(env.DB, { slug: "chg-bools", displayName: "Bools" });
    // The premise: D1 hands these back as integers, not booleans.
    expect(typeof chapter.accepting_members).toBe("number");

    const { capabilities } = designChanges(
      chapter,
      asRendered(chapter, { description: "Fixed a typo" }),
    ).pending();

    expect(capabilities).toEqual(["chapter.content.edit"]);
  });
});

describe("chapter.links", () => {
  it("starts empty, and stores a list that reads back as written", async () => {
    const chapter = await seedChapter(env.DB, { slug: "links-set", displayName: "Links" });
    expect(readChapterLinks(chapter)).toEqual([]);

    const links = [
      { kind: "signal", url: "https://signal.group/#abc", label: "", membersOnly: true },
      { kind: "custom", url: "https://example.org/", label: "Newsletter", membersOnly: false },
    ] as const;
    await updateChapterDesign(env.DB, chapter.id, { links: [...links] });
    const after = (await getChapterById(env.DB, chapter.id))!;
    expect(readChapterLinks(after)).toEqual(links);
    expect(after.description).toBe(chapter.description);
  });

  it("refuses a value that isn't JSON at the database", async () => {
    const chapter = await seedChapter(env.DB, { slug: "links-check", displayName: "Check" });
    await expect(
      env.DB.prepare("UPDATE chapters SET links = ? WHERE id = ?").bind("not json", chapter.id).run(),
    ).rejects.toThrow();
  });
});

describe("what a chapter writes about itself", () => {
  it("starts blank, and each column reads back as written", async () => {
    const chapter = await seedChapter(env.DB, { slug: "own-words", displayName: "Own words" });
    expect(chapter).toMatchObject({ logo_key: null, favicon_key: null, website: "", membership: "" });
    expect(readChapterResources(chapter)).toEqual([]);

    const resources = [{ url: "https://example.org/notes", description: "Meeting notes" }];
    await updateChapterDesign(env.DB, chapter.id, {
      displayName: "Our own words",
      website: "https://example.org/",
      membership: "Come along",
      logoKey: "chapters/own-words/public/logos/a.png",
      faviconKey: "chapters/own-words/public/favicons/a.png",
      scope: "local",
      locality: "Berkeley",
      resources,
    });

    const after = (await getChapterById(env.DB, chapter.id))!;
    expect(after).toMatchObject({
      display_name: "Our own words",
      website: "https://example.org/",
      membership: "Come along",
      logo_key: "chapters/own-words/public/logos/a.png",
      favicon_key: "chapters/own-words/public/favicons/a.png",
      scope: "local",
      locality: "Berkeley",
      // Nothing it wasn't told to write.
      slug: "own-words",
      description: chapter.description,
    });
    expect(readChapterResources(after)).toEqual(resources);

    await updateChapterDesign(env.DB, chapter.id, { logoKey: null });
    expect(await getChapterById(env.DB, chapter.id)).toMatchObject({
      logo_key: null,
      favicon_key: "chapters/own-words/public/favicons/a.png",
    });
  });

  it("refuses resources that aren't JSON at the database", async () => {
    const chapter = await seedChapter(env.DB, { slug: "resources-check", displayName: "Check" });
    await expect(
      env.DB.prepare("UPDATE chapters SET resources = ? WHERE id = ?").bind("not json", chapter.id).run(),
    ).rejects.toThrow();
  });
});

describe("settings no form offers", () => {
  it("are accepting members and public on a new chapter", async () => {
    const chapter = await seedChapter(env.DB, { slug: "hidden-defaults", displayName: "Defaults" });
    expect(chapter.accepting_members).toBe(1);
    expect(chapter.visibility).toBe("public");
    expect(chapter.requires_approval).toBe(0);
  });

  it("are left as they are by a save, on a chapter that set them otherwise", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "hidden-kept", displayName: "Kept" },
      { acceptingMembers: false, visibility: "members_only" },
    );

    const { capabilities, update } = designChanges(chapter, {
      ...asRendered(chapter),
      description: "Edited",
      acceptingMembers: undefined,
      visibility: undefined,
    }).pending();
    expect(capabilities).toEqual(["chapter.content.edit"]);

    await updateChapterDesign(env.DB, chapter.id, update);
    const after = (await getChapterById(env.DB, chapter.id))!;
    expect(after.accepting_members).toBe(0);
    expect(after.visibility).toBe("members_only");
  });
});
