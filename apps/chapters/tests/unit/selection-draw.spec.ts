import { describe, expect, it } from "vitest";
import { RESIDENCES, US_RESIDENCES } from "@sortitionusa/accounts/accounts/demographics";
import { allocate, draw, secureRandom, type Random } from "@sortitionusa/accounts/selections/draw";
import {
  exclusionOf,
  rulesShown,
  sharesProblem,
  sharesTotal,
} from "@sortitionusa/accounts/selections/eligibility";
import {
  cellLabels,
  cellOf,
  cellsListed,
  featuresNamed,
  shownCounts,
  shownTotal,
  type Facts,
} from "@sortitionusa/accounts/selections/features";

/** A repeatable source (mulberry32), so a failure can be run again. */
function seeded(seed: number): Random {
  return (below) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * below);
  };
}

const sum = (numbers: Iterable<number>) => [...numbers].reduce((a, b) => a + b, 0);
const poolOf = (sizes: Record<string, number>) =>
  Object.entries(sizes).flatMap(([cell, n]) =>
    Array.from({ length: n }, (_, i) => ({ id: `${cell}#${i}`, cell })),
  );

describe("dividing seats among cells", () => {
  const sizes = new Map([
    ["man|white", 37],
    ["man|black", 11],
    ["woman|white", 29],
    ["woman|black", 20],
    ["other|asian", 3],
  ]);

  it("rounds each cell's share up or down, and each group's of the first feature, and gives every seat", () => {
    const random = seeded(1);
    for (let i = 0; i < 2000; i++) {
      const given = allocate(sizes, sizes, 9, random);
      expect(sum(given.values())).toBe(9);
      for (const [cell, size] of sizes) {
        expect(Math.abs((given.get(cell) ?? 0) - (9 * size) / 100)).toBeLessThan(1);
      }
      const men = (given.get("man|white") ?? 0) + (given.get("man|black") ?? 0);
      expect([4, 5]).toContain(men);
    }
  });

  it("gives everyone the same chance when shares follow the pool", () => {
    const random = seeded(2);
    const pool = poolOf({ a: 1, b: 4, c: 15 });
    const times = new Map<string, number>();
    const rounds = 20_000;
    for (let i = 0; i < rounds; i++) {
      const shares = new Map([
        ["a", 1],
        ["b", 4],
        ["c", 15],
      ]);
      for (const { id } of draw(pool, { seats: 5, alternates: 0, shares }, random).selected) {
        times.set(id, (times.get(id) ?? 0) + 1);
      }
    }
    for (const { id } of pool) expect((times.get(id) ?? 0) / rounds).toBeCloseTo(0.25, 1);
    expect(Math.abs(times.get("a#0")! / rounds - 0.25)).toBeLessThan(0.02);
  });

  it("takes all of a cell too small for its share and gives the rest to the others", () => {
    const given = allocate(
      new Map([
        ["few", 2],
        ["many", 50],
        ["some", 10],
      ]),
      new Map([
        ["few", 60],
        ["many", 20],
        ["some", 20],
      ]),
      10,
      seeded(3),
    );
    expect(Object.fromEntries(given)).toEqual({ few: 2, many: 4, some: 4 });
  });

  it("gives a cell with no share nothing, though seats go unfilled", () => {
    const given = allocate(
      new Map([
        ["in", 3],
        ["out", 9],
      ]),
      new Map([["in", 100]]),
      5,
      seeded(4),
    );
    expect(Object.fromEntries(given)).toEqual({ in: 3 });
  });
});

describe("a draw", () => {
  it("selects each person once, as many as asked for or as there are", () => {
    for (const [seats, alternates] of [
      [3, 3],
      [7, 7],
      [20, 5],
    ] as const) {
      const pool = poolOf({ a: 6, b: 4 });
      const shares = new Map([
        ["a", 6],
        ["b", 4],
      ]);
      const drawn = draw(pool, { seats, alternates, shares }, secureRandom);
      const all = [...drawn.selected, ...drawn.alternates];
      expect(new Set(all).size).toBe(all.length);
      expect(drawn.selected).toHaveLength(Math.min(seats, 10));
      expect(drawn.alternates).toHaveLength(Math.min(alternates, 10 - drawn.selected.length));
    }
  });

  it("draws from platform randomness within range", () => {
    for (let i = 0; i < 500; i++) {
      const n = secureRandom(7);
      expect(Number.isInteger(n) && n >= 0 && n < 7).toBe(true);
    }
  });
});

describe("cells", () => {
  const nobody: Facts = {
    gender_choice: null,
    races: null,
    political_choice: null,
    birth_year: null,
    state_code: null,
  };
  const everything = featuresNamed(["region", "age", "politics", "race", "gender"]);

  it("group by the answers, and by none for one missing or withheld", () => {
    const facts: Facts = {
      gender_choice: "woman",
      races: '["black"]',
      political_choice: "prefer_not",
      birth_year: 1981,
      state_code: "DC",
    };
    const cell = cellOf(everything, facts, "seed", 2026);
    expect(cellLabels(everything, cell)).toEqual([
      "Woman",
      "Black or African American",
      "Not given",
      "45 to 59",
      "South",
    ]);
    expect(cellLabels(everything, cellOf(everything, nobody, "seed", 2026))).toEqual(
      Array(5).fill("Not given"),
    );
  });

  it("count a few eligible members only as few", () => {
    expect([0, 1, 4, 5, 12].map(shownTotal)).toEqual(["0", "Under 5", "Under 5", "5", "12"]);
  });

  it("put everywhere someone may live in a region", () => {
    const region = featuresNamed(["region"]);
    const without = RESIDENCES.filter(
      ({ value }) => cellOf(region, { ...nobody, state_code: value }, "seed", 2026) === "",
    );
    expect(without).toEqual([]);
  });

  it("count someone of two races as one of them, the same each time, and people about evenly", () => {
    const race = featuresNamed(["race"]);
    const facts = { ...nobody, races: '["black","white"]' };
    const cells = Array.from({ length: 400 }, (_, i) => cellOf(race, facts, `s:user-${i}`, 2026));
    expect(cells).toEqual(Array.from({ length: 400 }, (_, i) => cellOf(race, facts, `s:user-${i}`, 2026)));
    const black = cells.filter((cell) => cell === "black").length;
    expect(black).toBeGreaterThan(140);
    expect(black).toBeLessThan(260);
  });

  it("list every combination, and one with an answer missing only if someone is in it", () => {
    const gender = featuresNamed(["gender"]);
    expect(cellsListed(gender, new Map()).cells).toEqual(["woman", "man", "other"]);
    expect(cellsListed(gender, new Map([["", 2]])).cells).toEqual(["woman", "man", "other", ""]);
    expect(cellsListed([], new Map()).cells).toEqual([""]);
    const large = cellsListed(everything, new Map([["man|||", 1]]));
    expect(large).toEqual({ cells: ["man|||"], complete: false });
  });

  describe("shown", () => {
    const shown = (counts: Record<string, number>, zeros: boolean) =>
      [...shownCounts(Object.keys(counts), new Map(Object.entries(counts)), { zeros }).values()].map(
        ({ text }) => text,
      );

    it.each([
      [{ a: 12, b: 0, c: 1, d: 4 }, ["12", "0", "Under 5", "Under 5"]],
      [{ a: 12, b: 7 }, ["12", "7"]],
      [{ a: 12, b: 7, c: 1 }, ["12", "5 or more", "Under 5"]],
      // 34 less 20 and 12 would leave two groups one each.
      [{ a: 20, b: 12, c: 1, d: 1 }, ["20", "5 or more", "Under 5", "Under 5"]],
      // 26 less 20 would leave five and one, the fewest they could be.
      [{ a: 20, b: 5, c: 1 }, ["5 or more", "5 or more", "Under 5"]],
    ])("to admins, %o", (counts, texts) => {
      expect(shown(counts, true)).toEqual(texts);
    });

    it.each([
      // Not which are empty, which would say where someone of the other group is.
      [{ a: 12, b: 0, c: 1 }, ["12", "Under 5", "Under 5"]],
      [{ a: 12, b: 0, c: 0 }, ["5 or more", "Under 5", "Under 5"]],
    ])("to members, %o", (counts, texts) => {
      expect(shown(counts, false)).toEqual(texts);
    });

    it("never leave a small count that can be worked out from the total, while any is left to blur", () => {
      const sizes = [0, 1, 2, 4, 5, 6, 9];
      for (const zeros of [true, false]) {
        for (const counts of sizes.flatMap((a) => sizes.flatMap((b) => sizes.map((c) => [a, b, c])))) {
          const total = sum(counts);
          const texts = shown(Object.fromEntries(counts.map((n, i) => [`c${i}`, n])), zeros);
          const could = texts.map((text) =>
            text === "Under 5"
              ? [0, 1, 2, 3, 4].slice(zeros ? 1 : 0)
              : text === "5 or more"
                ? Array.from({ length: 30 }, (_, i) => i + 5)
                : [Number(text)],
          );
          const ways = could[0]!
            .flatMap((a) => could[1]!.flatMap((b) => could[2]!.map((c) => [a, b, c])))
            .filter((way) => sum(way) === total);
          texts.forEach((text, i) => {
            if (text !== "Under 5" || !texts.some((other) => /^([5-9]|\d\d)$/.test(other))) return;
            expect(new Set(ways.map((way) => way[i])).size, `${counts} as ${texts}`).toBeGreaterThan(1);
          });
        }
      }
    });
  });
});

describe("who can be selected", () => {
  const member = {
    email_verified: 1,
    birth_year: 1990,
    days_member: 40,
    state_code: "CA",
    on_board: 0,
    taking_part: 1,
  } as const;
  const rules = {
    participation: "opt_in",
    min_age: 18,
    min_days_member: 30,
    residences: '["CA","PR"]',
    exclude_board: 1,
    confirmed_email_only: 1,
  } as const;

  it.each([
    [{}, null],
    [{ email_verified: 0 }, "email"],
    [{ birth_year: null }, "age"],
    // 18 this year, on a birthday that may not have come yet.
    [{ birth_year: 2008 }, "age"],
    [{ birth_year: 2007 }, null],
    [{ days_member: 29 }, "days"],
    [{ state_code: "PR" }, null],
    [{ state_code: "NY" }, "residence"],
    [{ state_code: "outside_us" }, "residence"],
    [{ state_code: null }, "residence"],
    [{ on_board: 1 }, "board"],
    [{ taking_part: 0 }, "declined"],
    [{ taking_part: null }, "no-response"],
  ] as const)("%o is kept out by %s", (change, exclusion) => {
    expect(exclusionOf({ ...member, ...change }, rules, 2026)).toBe(exclusion);
  });

  it("takes silence as yes for an opt-out selection, and no as no", () => {
    const optOut = { ...rules, participation: "opt_out" } as const;
    expect(exclusionOf({ ...member, taking_part: null }, optOut, 2026)).toBeNull();
    expect(exclusionOf({ ...member, taking_part: 0 }, optOut, 2026)).toBe("declined");
  });

  it("takes anyone, wherever they live, when it says nowhere", () => {
    const anywhere = { ...rules, residences: null };
    for (const state_code of ["NY", "outside_us", null]) {
      expect(exclusionOf({ ...member, state_code }, anywhere, 2026)).toBeNull();
    }
  });

  it("says the whole US as one, and chosen places by name", () => {
    const us = JSON.stringify(US_RESIDENCES.map(({ value }) => value));
    expect(rulesShown({ ...rules, residences: us })).toContain("Lives in the US, including its territories");
    expect(rulesShown(rules)).toContain("Lives in California or Puerto Rico");
    expect(rulesShown({ ...rules, residences: null }).join()).not.toContain("Lives in");
  });

  it("adds percentages without a float's error", () => {
    expect(sharesTotal([33.33, 33.33, 33.34])).toBe(100);
    expect(sharesTotal([0.1, 0.2])).toBe(0.3);
    expect(sharesProblem([33.33, 33.33, 33.34])).toBeNull();
    expect(sharesProblem([])).toContain("add up to 0");
  });
});
