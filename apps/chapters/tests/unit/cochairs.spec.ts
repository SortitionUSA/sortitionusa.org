import { describe, expect, it } from "vitest";
import { describeCochairs, othersPhrase, cochairUserIds } from "@sortitionusa/accounts/chapters/cochairs";
import { adminLabelFor, displayNameOf } from "@sortitionusa/accounts/accounts/profile";
import { chapterRow, userRow } from "../helpers/rows";

describe("a chapter's co-chair slots", () => {
  it("collect the accounts they hold, in slot order, for a single batched lookup", () => {
    expect(cochairUserIds(chapterRow())).toEqual([]);
    expect(cochairUserIds(chapterRow({ cochair_2_user_id: "user-8" }))).toEqual(["user-8"]);
    expect(cochairUserIds(chapterRow({ cochair_1_user_id: "user-7", cochair_2_user_id: "user-8" }))).toEqual([
      "user-7",
      "user-8",
    ]);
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
    const chapter = chapterRow({ cochair_1_user_id: "user-7", cochair_2_user_id: "user-8" });
    const users = new Map([
      ["user-7", userRow({ id: "user-7", display_name: "Dana Ruiz" })],
      ["user-8", userRow({ id: "user-8", display_name: "Sam Patel" })],
    ]);

    expect(describeCochairs(chapter, users).named.map(({ name }) => name)).toEqual([
      "Dana Ruiz",
      "Sam Patel",
    ]);
  });

  it("shows the second slot alone when the first is empty", () => {
    const chapter = chapterRow({ cochair_2_user_id: "user-8" });

    expect(
      describeCochairs(
        chapter,
        new Map([["user-8", userRow({ id: "user-8", display_name: "Sam Patel" })]]),
      ).named.map(({ name }) => name),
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

describe("co-chairs who can be counted but not named", () => {
  const unnamed = userRow({ id: "user-7", display_name: "" });

  it("are counted beside a co-chair who can be named", () => {
    const chapter = chapterRow({ cochair_1_user_id: "user-7", cochair_2_user_id: "user-8" });

    const listing = describeCochairs(
      chapter,
      new Map([
        ["user-7", unnamed],
        ["user-8", userRow({ id: "user-8", display_name: "Sam Patel" })],
      ]),
    );
    expect(listing).toEqual({ named: [{ name: "Sam Patel", photo: null }], others: 1 });
    expect(othersPhrase(listing.others)).toBe("and one other");
  });

  it("are not counted alone, where 'one other' would have nothing to follow", () => {
    const chapter = chapterRow({ cochair_1_user_id: "user-7" });

    expect(describeCochairs(chapter, new Map([["user-7", unnamed]]))).toEqual({ named: [], others: 0 });
  });

  it("don't include a slot whose account has gone", () => {
    const chapter = chapterRow({ cochair_1_user_id: "deleted-user", cochair_2_user_id: "user-8" });

    expect(
      describeCochairs(chapter, new Map([["user-8", userRow({ id: "user-8", display_name: "Sam Patel" })]])),
    ).toEqual({
      named: [{ name: "Sam Patel", photo: null }],
      others: 0,
    });
  });

  it("add nothing to the line when there are none", () => {
    expect(othersPhrase(0)).toBe("");
  });
});

describe("a co-chair's photo", () => {
  it("is their account's, if it has one", () => {
    const chapter = chapterRow({ cochair_1_user_id: "user-1", cochair_2_user_id: "user-8" });
    const dana = userRow({ display_name: "Dana Ruiz", photo_key: "users/dana.png" });
    expect(
      describeCochairs(
        chapter,
        new Map([
          ["user-1", dana],
          ["user-8", userRow({ id: "user-8", display_name: "Sam Patel" })],
        ]),
      ).named,
    ).toEqual([
      { name: "Dana Ruiz", photo: "/photos/users/dana.png" },
      { name: "Sam Patel", photo: null },
    ]);
  });
});
