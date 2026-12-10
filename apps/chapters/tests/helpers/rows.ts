import type { UserRow } from "@sortitionusa/accounts/db/types";

/** An account row as a query returns it, for unit tests of what reads one: unnamed, no photo, shown on About. */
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
    created_at: "2026-01-01 00:00:00",
    last_login_at: null,
    person_name: null,
    ...overrides,
  };
}
