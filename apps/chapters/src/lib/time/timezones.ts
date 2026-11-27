/**
 * The set of timezones a chapter can be set to, and the only place that
 * decides what a valid chapter timezone is.
 *
 * `chapters.timezone` is TEXT with no CHECK constraint, deliberately: the
 * valid IANA zone ids are ICU's, that set changes with every tzdata release,
 * and freezing a 400-entry `IN (...)` list into a migration would go stale
 * with nothing to notice. So the allow-list lives in the app instead, and the
 * column stores whatever id it hands out.
 *
 * The list is US-only because every chapter is a US local chapter. Adding a
 * zone is a one-line change; tests/unit/timezones.spec.ts checks each id
 * against ICU, so a typo can't ship as an option nobody can select.
 */
export interface ChapterTimezone {
  id: string;
  label: string;
}

export const CHAPTER_TIMEZONES: readonly ChapterTimezone[] = [
  { id: "America/New_York", label: "Eastern (New York)" },
  { id: "America/Chicago", label: "Central (Chicago)" },
  { id: "America/Denver", label: "Mountain (Denver)" },
  { id: "America/Phoenix", label: "Mountain, no daylight saving (Phoenix)" },
  { id: "America/Los_Angeles", label: "Pacific (Los Angeles)" },
  { id: "America/Anchorage", label: "Alaska (Anchorage)" },
  { id: "America/Adak", label: "Hawaii-Aleutian (Adak)" },
  { id: "Pacific/Honolulu", label: "Hawaii (Honolulu)" },
  { id: "America/Puerto_Rico", label: "Atlantic (Puerto Rico)" },
  { id: "Pacific/Guam", label: "Chamorro (Guam, Northern Mariana Islands)" },
  { id: "Pacific/Pago_Pago", label: "Samoa (American Samoa)" },
];

/** Mirrors the `DEFAULT` on `chapters.timezone` in packages/database/migrations/0001_init.sql. */
export const DEFAULT_CHAPTER_TIMEZONE = "America/New_York";

/**
 * Tuple form for `z.enum()`, which is how the write path rejects anything
 * that isn't on the list above.
 */
export const CHAPTER_TIMEZONE_IDS = CHAPTER_TIMEZONES.map((zone) => zone.id) as [string, ...string[]];

/**
 * Read-side guard for a stored zone id.
 *
 * `Intl.DateTimeFormat` throws a `RangeError` on an id ICU doesn't know, and
 * every consumer of this column runs during a page render — so one bad row
 * wouldn't just break that chapter's admin screen, it would 500 its public
 * home page. Writes all go through `CHAPTER_TIMEZONE_IDS`, so this should be
 * unreachable; it's here so a hand-edited or migrated row degrades to the
 * default instead of taking the site down.
 *
 * It asks ICU rather than checking `CHAPTER_TIMEZONES`, because a row holding
 * a real zone that has since been dropped from the list above is still a zone
 * we can render correctly.
 */
export function resolveChapterTimezone(stored: string): string {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: stored });
    return stored;
  } catch {
    return DEFAULT_CHAPTER_TIMEZONE;
  }
}
