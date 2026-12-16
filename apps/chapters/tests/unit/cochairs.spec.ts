import { describe, expect, it } from "vitest";
import { describeCochairs, othersPhrase } from "@sortitionusa/accounts/chapters/cochairs";
import { adminLabelFor, displayNameOf } from "@sortitionusa/accounts/accounts/profile";
import { userRow } from "../helpers/rows";

describe("the names a chapter shows for its co-chairs", () => {
  it("shows a chair by the name they set on their own account", () => {
    const chairs = [userRow({ id: "user-7", display_name: "Dana Ruiz" })];

    expect(describeCochairs(chairs).named.map(({ name }) => name)).toEqual(["Dana Ruiz"]);
  });

  it("never falls back to a member's email address", () => {
    // A chair who hasn't set a name is shown as nothing at all, so the
    // address stays private.
    const chairs = [userRow({ id: "user-7", display_name: "" })];

    expect(describeCochairs(chairs).named.map(({ name }) => name)).toEqual([]);
  });

  it("shows nothing for a chapter with no chairs", () => {
    expect(describeCochairs([])).toEqual({ named: [], others: 0 });
  });

  it("keeps the order it is given", () => {
    const chairs = [
      userRow({ id: "user-7", display_name: "Dana Ruiz" }),
      userRow({ id: "user-8", display_name: "Sam Patel" }),
    ];

    expect(describeCochairs(chairs).named.map(({ name }) => name)).toEqual(["Dana Ruiz", "Sam Patel"]);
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
    expect(adminLabelFor({ display_name: "Dana Ruiz", person_name: null, email: null })).toBe("Dana Ruiz");
    expect(adminLabelFor({ display_name: "", person_name: null, email: null })).toBe("No name");
  });
});

describe("co-chairs who can be counted but not named", () => {
  const unnamed = userRow({ id: "user-7", display_name: "" });

  it("are counted beside a co-chair who can be named", () => {
    const listing = describeCochairs([unnamed, userRow({ id: "user-8", display_name: "Sam Patel" })]);
    expect(listing).toEqual({ named: [{ name: "Sam Patel", photo: null }], others: 1 });
    expect(othersPhrase(listing.others)).toBe("and one other");
  });

  it("are not counted alone, where 'one other' would have nothing to follow", () => {
    expect(describeCochairs([unnamed])).toEqual({ named: [], others: 0 });
  });

  it("add nothing to the line when there are none", () => {
    expect(othersPhrase(0)).toBe("");
  });
});

describe("a co-chair's photo", () => {
  it("is their account's, if it has one", () => {
    const dana = userRow({ display_name: "Dana Ruiz", photo_key: "users/dana.png" });
    expect(describeCochairs([dana, userRow({ id: "user-8", display_name: "Sam Patel" })]).named).toEqual([
      { name: "Dana Ruiz", photo: "/photos/users/dana.png" },
      { name: "Sam Patel", photo: null },
    ]);
  });
});
