import { describe, expect, it } from "vitest";
import { describeRoster, hiddenMembersPhrase, rosterBeyond, rosterSize } from "../../src/lib/chapters/roster";
import { showsMembers } from "@sortitionusa/accounts/chapters/memberVisibility";
import { numberInWords } from "@sortitionusa/accounts/words";
import { userRow } from "../helpers/rows";

const member = (name: string, show_on_about: 0 | 1) =>
  userRow({ id: name, display_name: name, show_on_about });

describe("the roster", () => {
  it("shows who allowed it and counts who didn't, never naming them", () => {
    const roster = describeRoster([member("Ana", 1), member("Ben", 0), member("Cy", 0)]);
    expect(roster).toEqual({ shown: [{ name: "Ana", photo: null, id: "Ana", label: "Ana" }], hidden: 2 });
    expect(JSON.stringify(roster)).not.toContain("Ben");
  });

  it("follows a stack tersely and a list in words", () => {
    const roster = describeRoster([member("Ana", 1), member("Ben", 0), member("Cy", 0)]);
    expect(hiddenMembersPhrase(roster, "stack")).toBe("+2");
    expect(hiddenMembersPhrase(roster, "list")).toBe("and two more");
  });

  it("says nothing more when everyone is shown", () => {
    const roster = describeRoster([member("Ana", 1)]);
    expect(hiddenMembersPhrase(roster, "stack")).toBe("");
    expect(hiddenMembersPhrase(roster, "list")).toBe("");
  });

  it("counts the members on their own when nobody is shown to follow", () => {
    expect(hiddenMembersPhrase(describeRoster([member("Ben", 0)]), "stack")).toBe("1");
    expect(hiddenMembersPhrase(describeRoster([member("Ben", 0)]), "list")).toBe("One member");
    const two = describeRoster([member("Ben", 0), member("Cy", 0)]);
    expect(hiddenMembersPhrase(two, "stack")).toBe("2");
    expect(hiddenMembersPhrase(two, "list")).toBe("Two members");
  });
});

describe("a count in words", () => {
  it.each([
    [1, "one"],
    [13, "thirteen"],
    [20, "twenty"],
    [42, "forty-two"],
    [99, "ninety-nine"],
    [100, "100"],
    [142, "142"],
  ])("writes %i as %s", (n, words) => {
    expect(numberInWords(n)).toBe(words);
  });
});

describe("whether members are shown", () => {
  it("waits for more than five, except in local development", () => {
    expect(showsMembers(5, "production")).toBe(false);
    expect(showsMembers(6, "production")).toBe(true);
    expect(showsMembers(5, "preview")).toBe(false);
    expect(showsMembers(1, "local")).toBe(true);
  });

  it("leaves out the members already named, shown or only counted", () => {
    const roster = describeRoster([member("Ana", 1), member("Ben", 1), member("Cy", 0), member("Di", 0)]);
    const beyond = rosterBeyond(roster, new Set(["Ana"]));
    expect(beyond.shown.map(({ id }) => id)).toEqual(["Ben"]);
    expect(beyond.hidden).toBe(2);
    // To a reader who sees only the count, the named are taken from it all the same.
    expect(rosterBeyond({ shown: [], hidden: 4 }, new Set(["Ana"]))).toEqual({ shown: [], hidden: 3 });
  });

  it("counts everyone a roster stands for, shown or not", () => {
    expect(rosterSize(describeRoster([member("Ana", 1), member("Ben", 0)]))).toBe(2);
  });
});
