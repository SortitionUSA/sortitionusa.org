import { describe, expect, it } from "vitest";
import { describeRoster, hiddenMembersPhrase } from "../../src/lib/chapters/roster";
import { userRow } from "../helpers/rows";

const member = (name: string, show_on_about: 0 | 1) =>
  userRow({ id: name, display_name: name, show_on_about });

describe("the roster on About", () => {
  it("shows who allowed it and counts who didn't, never naming them", () => {
    const roster = describeRoster([member("Ana", 1), member("Ben", 0), member("Cy", 0)]);
    expect(roster).toEqual({ shown: [{ name: "Ana", photo: null }], hidden: 2 });
    expect(JSON.stringify(roster)).not.toContain("Ben");
    expect(hiddenMembersPhrase(roster)).toBe("and 2 more");
  });

  it("spells out one, as the co-chairs' line does", () => {
    expect(hiddenMembersPhrase(describeRoster([member("Ana", 1), member("Ben", 0)]))).toBe("and one more");
  });

  it("says nothing more when everyone is shown", () => {
    expect(hiddenMembersPhrase(describeRoster([member("Ana", 1)]))).toBe("");
  });

  it("counts the members on their own when nobody is shown to be beside", () => {
    expect(hiddenMembersPhrase(describeRoster([member("Ben", 0)]))).toBe("one member");
    expect(hiddenMembersPhrase(describeRoster([member("Ben", 0), member("Cy", 0)]))).toBe("2 members");
  });
});
