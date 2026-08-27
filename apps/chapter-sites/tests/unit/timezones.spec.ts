import { describe, expect, it } from "vitest";
import {
  CHAPTER_TIMEZONES,
  CHAPTER_TIMEZONE_IDS,
  DEFAULT_CHAPTER_TIMEZONE,
  resolveChapterTimezone,
} from "../../src/lib/time/timezones";

describe("CHAPTER_TIMEZONES", () => {
  // The column has no CHECK constraint, so this list *is* the schema. A typo
  // in an id would sail through review and only surface as a RangeError when
  // a chapter picked that option.
  it("offers only ids ICU actually recognizes", () => {
    for (const zone of CHAPTER_TIMEZONES) {
      expect(() => new Intl.DateTimeFormat("en-US", { timeZone: zone.id }), zone.id).not.toThrow();
    }
  });

  it("contains no duplicate ids", () => {
    expect(new Set(CHAPTER_TIMEZONE_IDS).size).toBe(CHAPTER_TIMEZONE_IDS.length);
  });

  // A default that isn't selectable would render the Design form with no
  // option marked `selected`, so saving anything would silently move the
  // chapter to whichever zone happened to be first.
  it("includes the default the chapters table falls back to", () => {
    expect(CHAPTER_TIMEZONE_IDS).toContain(DEFAULT_CHAPTER_TIMEZONE);
  });
});

describe("resolveChapterTimezone", () => {
  it("passes through every offered zone unchanged", () => {
    for (const id of CHAPTER_TIMEZONE_IDS) {
      expect(resolveChapterTimezone(id)).toBe(id);
    }
  });

  it("keeps a valid zone that isn't on the offered list", () => {
    expect(resolveChapterTimezone("UTC")).toBe("UTC");
    expect(resolveChapterTimezone("Europe/London")).toBe("Europe/London");
  });

  it("falls back to the default rather than throwing on a junk value", () => {
    expect(resolveChapterTimezone("Not/AZone")).toBe(DEFAULT_CHAPTER_TIMEZONE);
    expect(resolveChapterTimezone("")).toBe(DEFAULT_CHAPTER_TIMEZONE);
  });
});
