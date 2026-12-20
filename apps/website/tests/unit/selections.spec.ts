import { describe, expect, it } from "vitest";
import { readDraft, readShares } from "../../src/lib/selections";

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
  ])("refuses %o", (change, problem) => {
    const { problems } = readDraft(form({ ...FILLED, ...change }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(problem);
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
