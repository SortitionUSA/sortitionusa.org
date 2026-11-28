import { describe, expect, it } from "vitest";
import { wranglerFailure } from "../../src/lib/database";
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

describe("a failed read", () => {
  it("says what wrangler said, from its JSON on stdout", () => {
    const stdout =
      '\u001b[33mbanner\u001b[0m\n{"error":{"text":"No account.","notes":[{"text":"Set CLOUDFLARE_ACCOUNT_ID."}]}}';
    expect(wranglerFailure({ stdout, stderr: "" })).toBe("No account.\nSet CLOUDFLARE_ACCOUNT_ID.");
  });

  it("falls back to stderr when stdout holds no JSON", () => {
    expect(wranglerFailure({ stdout: "", stderr: "  spawn ENOENT\n" })).toBe("spawn ENOENT");
  });
});
