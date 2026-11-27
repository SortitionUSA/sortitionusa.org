import { describe, expect, it } from "vitest";
import { personFromRow, type PersonRow } from "../../src/lib/people";

const row: PersonRow = {
  name: "Ada Example",
  role: null,
  section: "advisor",
  photo: null,
  photo_position: null,
  bio: "",
};

describe("a person read from the database", () => {
  it("names a photo by where the site serves it", () => {
    expect(personFromRow({ ...row, photo: "ada-example.jpg" }).photo).toBe("/people/ada-example.jpg");
    expect(personFromRow(row).photo).toBeNull();
  });

  it("splits a bio into its paragraphs at each blank line", () => {
    const bio = "First, with a line\nbreak.\n\nSecond.";
    expect(personFromRow({ ...row, bio }).bio).toEqual(["First, with a line\nbreak.", "Second."]);
  });

  it("has no paragraphs when there is no bio", () => {
    expect(personFromRow(row).bio).toEqual([]);
  });
});
