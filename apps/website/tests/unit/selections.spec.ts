import { describe, expect, it } from "vitest";
import { livesInOf, readDraft, readShares } from "../../src/lib/selections";

const form = (fields: Record<string, string | string[]>) => {
  const data = new FormData();
  for (const [name, values] of Object.entries(fields)) {
    for (const value of [values].flat()) data.append(name, value);
  }
  return data;
};
const FILLED = { title: " Board ", seats: "9", alternates: "", participation: "opt_in" };

describe("a draft's form", () => {
  it("reads blanks as their defaults and drops features there aren't", () => {
    const { draft, problems } = readDraft(
      form({ ...FILLED, features: ["race", "gender", "salary"], min_age: "", exclude_board: "1" }),
    );
    expect(problems).toEqual([]);
    expect(draft).toEqual({
      title: "Board",
      description: "",
      seats: 9,
      alternates: 9,
      features: '["gender","race"]',
      shares: null,
      participation: "opt_in",
      min_age: null,
      min_days_member: null,
      residences: null,
      exclude_board: 1,
      confirmed_email_only: 0,
    });
  });

  it.each([
    [{ title: " " }, "title"],
    [{ seats: "0" }, "Select from"],
    [{ seats: "1e3" }, "Select from"],
    [{ alternates: "-1" }, "alternates"],
    // A rule typed wrong isn't quietly no rule.
    [{ min_age: "eighteen" }, "age"],
    [{ min_days_member: "0" }, "days"],
    [{ lives_in: "chosen" }, "state or territory"],
  ])("refuses %o", (change, problem) => {
    const { problems } = readDraft(form({ ...FILLED, ...change }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(problem);
  });

  it("reads where members live as anywhere, the whole US, or the places ticked", () => {
    const read = (fields: Record<string, string | string[]>) => {
      const { residences } = readDraft(form({ ...FILLED, ...fields })).draft;
      return residences && (JSON.parse(residences) as string[]);
    };
    expect(read({ lives_in: "anywhere", residences: ["CA"] })).toBeNull();
    const us = read({ lives_in: "us" });
    expect(us).toHaveLength(56);
    expect(us).not.toContain("outside_us");
    expect(read({ lives_in: "chosen", residences: ["PR", "CA", "ZZ", "outside_us"] })).toEqual(["CA", "PR"]);
  });

  it("shows where members live as it was answered", () => {
    const shown = (fields: Record<string, string | string[]>) =>
      livesInOf(readDraft(form({ ...FILLED, ...fields })).draft);
    expect(shown({ lives_in: "anywhere" })).toEqual({ livesIn: "anywhere", ticked: [] });
    expect(shown({ lives_in: "us" })).toEqual({ livesIn: "us", ticked: [] });
    expect(shown({ lives_in: "chosen", residences: ["CA", "PR"] })).toEqual({
      livesIn: "chosen",
      ticked: ["CA", "PR"],
    });
  });

  it("reads percentages by cell, to two places", () => {
    const shares = readShares(
      form({ "share:man": "33.333", "share:woman": "66.67", "share:other": "", "share:": "x", title: "T" }),
      ["gender"],
    );
    expect(JSON.parse(shares)).toEqual({ man: 33.33, woman: 66.67 });
  });

  it("drops the percentages of groups the draft no longer has", () => {
    const { draft } = readDraft(
      form({
        ...FILLED,
        weighting: "custom",
        features: ["gender", "race"],
        "share:man": "50",
        "share:man|asian": "40",
        "share:|asian": "10",
        "share:asian|man": "50",
      }),
    );
    expect(JSON.parse(draft.shares!)).toEqual({ "man|asian": 40, "|asian": 10 });
  });
});
