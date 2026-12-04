import { describe, expect, it } from "vitest";
import {
  cochairChoiceOf,
  describeCochairs,
  othersPhrase,
  cochairUserIds,
  parseCochairChoice,
  readCochair,
  readCochairs,
} from "../../src/lib/chapters/cochairs";
import { adminLabelFor, displayNameOf } from "../../src/lib/accounts/profile";
import type { ChapterRow, UserRow } from "../../src/lib/db/types";

function chapterRow(overrides: Partial<ChapterRow> = {}): ChapterRow {
  return {
    id: "chapter-1",
    slug: "dc",
    display_name: "DC",
    description: "",
    group_photo_key: null,
    timezone: "America/New_York",
    accepting_members: 1,
    requires_approval: 0,
    visibility: "public",
    meeting_location_doc: "",
    theme_accent_key: "default",
    state_code: "",
    scope: "local",
    locality: "",
    chapter_level: "unassessed",
    goal: "",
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

function userRow(overrides: Partial<UserRow> = {}): UserRow {
  return {
    id: "user-1",
    email: "dana@example.com",
    display_name: "",
    first_name: "",
    last_name: "",
    squarespace_contact_id: null,
    photo_key: null,
    show_on_about: 1,
    created_at: "2026-01-01 00:00:00",
    last_login_at: null,
    person_name: null,
    ...overrides,
  };
}

describe("reading a co-chair slot", () => {
  it("reads an empty slot as unset", () => {
    expect(readCochair(chapterRow(), 1)).toEqual({ kind: "none" });
  });

  it("reads each of the two forms out of its own slot", () => {
    const chapter = chapterRow({ cochair_1_user_id: "user-7", cochair_2_name: "Sam Patel" });

    expect(readCochairs(chapter)).toEqual({
      1: { kind: "member", userId: "user-7" },
      2: { kind: "text", name: "Sam Patel" },
    });
  });

  it("prefers the member link if a row somehow holds both halves", () => {
    // The CHECK constraint in migration 0006 makes this unwritable through the
    // app; it stands in for a hand-edited row. The member link wins because it
    // is the half that stays accurate as the person's name changes.
    const chapter = chapterRow({ cochair_1_user_id: "user-7", cochair_1_name: "Stale Name" });

    expect(readCochair(chapter, 1)).toEqual({ kind: "member", userId: "user-7" });
  });

  it("treats a whitespace-only name as unset", () => {
    expect(readCochair(chapterRow({ cochair_1_name: "   " }), 1)).toEqual({ kind: "none" });
  });

  it("collects the member ids for a single batched lookup", () => {
    const chapter = chapterRow({ cochair_1_user_id: "user-7", cochair_2_name: "Sam Patel" });

    expect(cochairUserIds(chapter)).toEqual(["user-7"]);
  });
});

describe("the names a chapter shows for its co-chairs", () => {
  it("shows a linked member by the name they set on their own account", () => {
    const chapter = chapterRow({ cochair_1_user_id: "user-7" });
    const users = new Map([["user-7", userRow({ id: "user-7", display_name: "Dana Ruiz" })]]);

    expect(describeCochairs(chapter, users).named.map(({ name }) => name)).toEqual(["Dana Ruiz"]);
  });

  it("never falls back to a member's email address", () => {
    // The whole reason a co-chair links to an account instead of copying a
    // name is that the address stays private. A member who hasn't set a name
    // is shown as nothing at all — the Design form warns the admin instead.
    const chapter = chapterRow({ cochair_1_user_id: "user-7" });
    const users = new Map([["user-7", userRow({ id: "user-7", display_name: "" })]]);

    expect(describeCochairs(chapter, users).named.map(({ name }) => name)).toEqual([]);
  });

  it("shows nothing for a member whose account has gone", () => {
    const chapter = chapterRow({ cochair_1_user_id: "deleted-user" });

    expect(describeCochairs(chapter, new Map()).named.map(({ name }) => name)).toEqual([]);
  });

  it("keeps slot order and skips the gaps", () => {
    const chapter = chapterRow({ cochair_1_user_id: "user-7", cochair_2_name: "Sam Patel" });
    const users = new Map([["user-7", userRow({ id: "user-7", display_name: "Dana Ruiz" })]]);

    expect(describeCochairs(chapter, users).named.map(({ name }) => name)).toEqual([
      "Dana Ruiz",
      "Sam Patel",
    ]);
  });

  it("shows the second slot alone when the first is empty", () => {
    expect(
      describeCochairs(chapterRow({ cochair_2_name: "Sam Patel" }), new Map()).named.map(({ name }) => name),
    ).toEqual(["Sam Patel"]);
  });
});

describe("naming a user", () => {
  it("has no public name until one is set", () => {
    expect(displayNameOf(userRow())).toBeNull();
    expect(displayNameOf(userRow({ display_name: "  " }))).toBeNull();
    expect(displayNameOf(undefined)).toBeNull();
  });

  it("labels admin listings with the address as well, where the reader may see it", () => {
    expect(adminLabelFor(userRow({ display_name: "Dana Ruiz" }))).toBe("Dana Ruiz (dana@example.com)");
    expect(adminLabelFor(userRow())).toBe("dana@example.com");
  });
});

describe("the Design form's co-chair dropdown", () => {
  it("reads a member choice as that member, whatever was typed in the name field", () => {
    expect(parseCochairChoice("member:user-1", "Jane Doe")).toEqual({ kind: "member", userId: "user-1" });
  });

  it("reads the typed name only when the choice is to name someone", () => {
    expect(parseCochairChoice("text", "  Jane Doe ")).toEqual({ kind: "text", name: "Jane Doe" });
    expect(parseCochairChoice("none", "Jane Doe")).toEqual({ kind: "none" });
  });

  it("reads a blank, a nameless or an unknown choice as an empty slot", () => {
    expect(parseCochairChoice("", "")).toEqual({ kind: "none" });
    expect(parseCochairChoice("text", "   ")).toEqual({ kind: "none" });
    expect(parseCochairChoice("member:", "")).toEqual({ kind: "none" });
    expect(parseCochairChoice("user-1", "")).toEqual({ kind: "none" });
  });

  it("renders each stored slot as the choice that saves it back unchanged", () => {
    for (const cochair of [
      { kind: "none" },
      { kind: "member", userId: "user-1" },
      { kind: "text", name: "Jane Doe" },
    ] as const) {
      const name = cochair.kind === "text" ? cochair.name : "";
      expect(parseCochairChoice(cochairChoiceOf(cochair), name)).toEqual(cochair);
    }
  });
});

describe("co-chairs who can be counted but not named", () => {
  const unnamed = userRow({ id: "user-7", display_name: "" });

  it("are counted beside a co-chair who can be named", () => {
    const chapter = chapterRow({ cochair_1_user_id: "user-7", cochair_2_name: "Sam Patel" });

    const listing = describeCochairs(chapter, new Map([["user-7", unnamed]]));
    expect(listing).toEqual({ named: [{ name: "Sam Patel", photo: null }], others: 1 });
    expect(othersPhrase(listing.others)).toBe("and one other");
  });

  it("are not counted alone, where 'one other' would have nothing to follow", () => {
    const chapter = chapterRow({ cochair_1_user_id: "user-7" });

    expect(describeCochairs(chapter, new Map([["user-7", unnamed]]))).toEqual({ named: [], others: 0 });
  });

  it("don't include a slot whose account has gone", () => {
    const chapter = chapterRow({ cochair_1_user_id: "deleted-user", cochair_2_name: "Sam Patel" });

    expect(describeCochairs(chapter, new Map())).toEqual({
      named: [{ name: "Sam Patel", photo: null }],
      others: 0,
    });
  });

  it("add nothing to the line when there are none", () => {
    expect(othersPhrase(0)).toBe("");
  });
});

describe("a co-chair's photo", () => {
  it("is a linked member's, and a typed-in co-chair has none", () => {
    const chapter = chapterRow({ cochair_1_user_id: "user-1", cochair_2_name: "Sam Patel" });
    const dana = userRow({ display_name: "Dana Ruiz", photo_key: "users/dana.png" });
    expect(describeCochairs(chapter, new Map([["user-1", dana]])).named).toEqual([
      { name: "Dana Ruiz", photo: "/photos/users/dana.png" },
      { name: "Sam Patel", photo: null },
    ]);
  });
});
