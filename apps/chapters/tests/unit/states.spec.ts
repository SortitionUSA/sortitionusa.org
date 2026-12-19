import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CHAPTER_STATE_CODES,
  US_STATES,
  stateName,
  stateTimezone,
} from "@sortitionusa/accounts/chapters/states";
import { CHAPTER_TIMEZONE_IDS } from "../../src/lib/time/timezones";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));
const migrationPath = `${repoRoot}../../packages/database/migrations/0007_chapter_state.sql`;

describe("the states a chapter can be in", () => {
  it("covers the 50 states plus D.C.", () => {
    expect(US_STATES).toHaveLength(51);
    for (const state of US_STATES) {
      expect(state.code).toMatch(/^[A-Z]{2}$/);
      expect(state.name).not.toBe("");
    }
  });

  it("has no duplicate codes", () => {
    expect(new Set(US_STATES.map((s) => s.code)).size).toBe(US_STATES.length);
  });

  it('offers exactly the stored codes plus "" as form options', () => {
    expect(CHAPTER_STATE_CODES[0]).toBe("");
    expect(CHAPTER_STATE_CODES.slice(1).sort()).toEqual(US_STATES.map((s) => s.code).sort());
  });

  it("names a state and nothing else", () => {
    expect(stateName("NY")).toBe("New York");
    expect(stateName("")).toBeNull();
    expect(stateName("PR")).toBeNull();
  });

  it("gives every state a time zone a chapter can be set to", () => {
    for (const { code } of US_STATES) expect(CHAPTER_TIMEZONE_IDS, code).toContain(stateTimezone(code));
  });
});

describe("the state list the database enforces", () => {
  /**
   * The CHECK in migration 0007 is a second copy of the list in
   * packages/accounts' chapters/states.ts. Two copies is the right shape — the column has to
   * refuse a code the app doesn't know, and SQLite can't read a TypeScript
   * module — but only if they can't drift apart, which is what this checks.
   */
  it("names exactly the codes the app knows", () => {
    const sql = readFileSync(migrationPath, "utf8");
    const check = sql.match(/CHECK \(state_code IN \(([\s\S]*?)\)\)/);
    expect(check).not.toBeNull();
    const codes = [...check![1]!.matchAll(/'([A-Z]*)'/g)].map((m) => m[1]!);
    expect(codes.sort()).toEqual([...CHAPTER_STATE_CODES].sort());
  });
});
