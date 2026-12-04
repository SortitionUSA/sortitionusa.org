import { describe, expect, it } from "vitest";
import { describeRoster, hiddenMembersPhrase } from "../../src/lib/chapters/roster";
import type { UserRow } from "../../src/lib/db/types";

function member(name: string, show_on_about: 0 | 1): UserRow {
  return {
    id: name,
    email: `${name}@example.com`,
    display_name: name,
    first_name: "",
    last_name: "",
    squarespace_contact_id: null,
    photo_key: null,
    show_on_about,
    created_at: "2026-01-01 00:00:00",
    last_login_at: null,
    person_name: null,
  };
}

describe("the roster on About", () => {
  it("shows who allowed it and counts who didn't, never naming them", () => {
    const roster = describeRoster([member("Ana", 1), member("Ben", 0), member("Cy", 0)]);
    expect(roster).toEqual({ shown: [{ name: "Ana", photo: null }], hidden: 2 });
    expect(JSON.stringify(roster)).not.toContain("Ben");
    expect(hiddenMembersPhrase(roster)).toBe("and 2 more");
  });

  it("says nothing more when everyone is shown", () => {
    expect(hiddenMembersPhrase(describeRoster([member("Ana", 1)]))).toBe("");
  });

  it("counts the members on their own when nobody is shown to be beside", () => {
    expect(hiddenMembersPhrase(describeRoster([member("Ben", 0)]))).toBe("1 member");
    expect(hiddenMembersPhrase(describeRoster([member("Ben", 0), member("Cy", 0)]))).toBe("2 members");
  });
});
