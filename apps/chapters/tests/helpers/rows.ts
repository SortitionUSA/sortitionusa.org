import type { ChapterRow } from "@sortitionusa/accounts/db/types";

/** A public local chapter as a query returns it, with nothing filled in. */
export function chapterRow(overrides: Partial<ChapterRow> = {}): ChapterRow {
  return {
    id: "chapter-dc",
    slug: "dc",
    display_name: "DC Chapter",
    description: "",
    logo_key: null,
    favicon_key: null,
    website: "",
    membership: "",
    resources: "[]",
    timezone: "America/New_York",
    accepting_members: 1,
    requires_approval: 0,
    visibility: "public",
    theme_accent_key: "default",
    state_code: "DC",
    scope: "local",
    locality: "",
    chapter_level: "established",
    google_calendar_id: null,
    luma_calendar_id: null,
    links: "[]",
    status: "active",
    created_at: "2026-01-01 00:00:00",
    updated_at: "2026-01-01 00:00:00",
    ...overrides,
  };
}
