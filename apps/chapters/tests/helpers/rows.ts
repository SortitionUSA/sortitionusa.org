import type { ChapterRow, UserRow } from "@sortitionusa/accounts/db/types";

/** An account row as a query returns it, for unit tests of what reads one: unnamed, no photo, listed by their chapters. */
export function userRow(overrides: Partial<UserRow> = {}): UserRow {
  return {
    id: "user-1",
    email: "dana@example.com",
    display_name: "",
    first_name: "",
    last_name: "",
    squarespace_contact_id: null,
    photo_key: null,
    show_on_about: 1,
    notify_chapter_changes: 1,
    bio: "",
    created_at: "2026-01-01 00:00:00",
    last_login_at: null,
    email_verified: 0,
    person_name: null,
    ...overrides,
  };
}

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
    meeting_location_doc: "",
    theme_accent_key: "default",
    state_code: "DC",
    scope: "local",
    locality: "",
    chapter_level: "established",
    google_calendar_id: null,
    cochair_1_user_id: null,
    cochair_1_name: "",
    cochair_2_user_id: null,
    cochair_2_name: "",
    links: "[]",
    status: "active",
    created_at: "2026-01-01 00:00:00",
    updated_at: "2026-01-01 00:00:00",
    ...overrides,
  };
}
