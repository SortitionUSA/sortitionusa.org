import { describe, expect, it } from "vitest";
import { listedNameOf, listedPerson, type ListedPerson } from "@sortitionusa/accounts/accounts/profile";

const person = (overrides: Partial<ListedPerson>): ListedPerson => ({
  display_name: "",
  person_name: null,
  email: "jen@example.org",
  first_name: null,
  last_name: null,
  ...overrides,
});

describe("how an admin listing shows a person", () => {
  it("puts the first and last name under a public name they differ from, before the address", () => {
    expect(
      listedPerson(
        person({ display_name: "Jen Rivera", first_name: "Jennifer", last_name: "Rivera-Okafor" }),
      ),
    ).toEqual({ label: "Jen Rivera", unnamed: false, detail: "Jennifer Rivera-Okafor · jen@example.org" });
  });

  it("doesn't repeat a first and last name the public name already says", () => {
    expect(
      listedPerson(person({ display_name: "Jane  smith", first_name: "Jane", last_name: "Smith" })).detail,
    ).toBe("jen@example.org");
  });

  it("names someone with no public name by their first and last, saying the public sees none", () => {
    expect(listedPerson(person({ first_name: "Jane", last_name: "Smith" }))).toEqual({
      label: "Jane Smith",
      unnamed: false,
      detail: "No public name · jen@example.org",
    });
  });

  it("says no name for someone with neither, or whose names the reader may not see", () => {
    expect(listedPerson(person({}))).toEqual({ label: "No name", unnamed: true, detail: "jen@example.org" });
    expect(listedPerson(person({ email: null }))).toEqual({ label: "No name", unnamed: true, detail: null });
    expect(listedPerson(person({ display_name: "Jen", email: null }))).toEqual({
      label: "Jen",
      unnamed: false,
      detail: null,
    });
  });

  it("calls them in its controls by the name the row is labelled with, or nothing for the caller to fill", () => {
    expect(listedNameOf(person({ display_name: "Jen", first_name: "Jennifer", last_name: "Okafor" }))).toBe(
      "Jen",
    );
    expect(listedNameOf(person({ first_name: "Jennifer", last_name: "Okafor" }))).toBe("Jennifer Okafor");
    expect(listedNameOf(person({}))).toBeNull();
  });
});
