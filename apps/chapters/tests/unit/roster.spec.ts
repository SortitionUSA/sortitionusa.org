import { describe, expect, it } from "vitest";
import { numberInWords } from "@sortitionusa/accounts/words";
import type { ShownPerson } from "@sortitionusa/accounts/db/roles";
import { describeRoster } from "../../src/lib/chapters/roster";

const person = (id: string, shown: Partial<ShownPerson> = {}): ShownPerson => ({
  id,
  display_name: id,
  person_name: null,
  photo_key: null,
  photo_hidden: 0,
  ...shown,
});

describe("the roster", () => {
  it("names the chairs first, and leaves them out of the rest", () => {
    const { chairs, others } = describeRoster(
      [person("Cy"), person("Ana")],
      [person("Ana"), person("Ben"), person("Cy")],
    );
    expect(chairs.map(({ name }) => name)).toEqual(["Cy", "Ana"]);
    expect(others.map(({ name }) => name)).toEqual(["Ben"]);
  });

  it("stands a Lotty Dot in for a photo the reader may not see, and says who has no name", () => {
    const hidden = person("x", { display_name: "", photo_hidden: 1 });
    expect(describeRoster([], [hidden]).others).toEqual([
      { name: null, photo: null, silhouette: true, label: "No name" },
    ]);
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
