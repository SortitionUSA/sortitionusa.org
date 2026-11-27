import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CHAPTER_STATE_CODES, MAP_VIEWBOX, US_STATES, stateName } from "../../src/lib/map/states";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));
const generatedPath = `${repoRoot}src/lib/map/statePaths.ts`;
const migrationPath = `${repoRoot}../../packages/database/migrations/0007_chapter_state.sql`;
const generatorPath = `${repoRoot}scripts/generate-state-paths.mjs`;

describe("the map's states", () => {
  it("covers the 50 states plus D.C., each with geometry", () => {
    expect(US_STATES).toHaveLength(51);
    for (const state of US_STATES) {
      expect(state.code).toMatch(/^[A-Z]{2}$/);
      expect(state.name).not.toBe("");
      // Absolute moveto/lineto and closepath only — what the generator emits,
      // and what the page interpolates straight into a `d` attribute.
      expect(state.d).toMatch(/^[MLZ0-9.,-]+$/);
      expect(state.d.startsWith("M")).toBe(true);
    }
  });

  it("has no duplicate codes", () => {
    expect(new Set(US_STATES.map((s) => s.code)).size).toBe(US_STATES.length);
  });

  it('offers exactly the stored codes plus "" as form options', () => {
    expect(CHAPTER_STATE_CODES[0]).toBe("");
    expect(CHAPTER_STATE_CODES.slice(1).sort()).toEqual(US_STATES.map((s) => s.code).sort());
  });

  it("names a state it draws and nothing else", () => {
    expect(stateName("NY")).toBe("New York");
    expect(stateName("")).toBeNull();
    expect(stateName("PR")).toBeNull();
  });

  it("draws into a viewBox wide enough for Alaska's inset", () => {
    // d3.geoAlbersUsa puts Alaska in a clip window starting ~65 units left of
    // the origin, so a viewBox pinned at x=0 slices the Aleutians off. The
    // generator measures the frame from the geometry for that reason.
    const [minX, , width] = MAP_VIEWBOX.split(" ").map(Number);
    expect(minX).toBeLessThan(0);
    expect(width).toBeGreaterThan(1000);
  });
});

describe("the state list the database enforces", () => {
  /**
   * The CHECK in migration 0007 is a second copy of the list in
   * src/lib/map/states.ts. Two copies is the right shape — the column has to
   * refuse a code the map can't draw, and SQLite can't read a TypeScript
   * module — but only if they can't drift apart, which is what this checks.
   */
  it("names exactly the codes the map can draw", () => {
    const sql = readFileSync(migrationPath, "utf8");
    const check = sql.match(/CHECK \(state_code IN \(([\s\S]*?)\)\)/);
    expect(check).not.toBeNull();
    const codes = [...check![1]!.matchAll(/'([A-Z]*)'/g)].map((m) => m[1]!);
    expect(codes.sort()).toEqual([...CHAPTER_STATE_CODES].sort());
  });
});

describe("the committed geometry", () => {
  /**
   * statePaths.ts is generated and committed rather than built, so nothing
   * would otherwise notice an edit to the generator that was never re-run —
   * or an edit to the generated file itself, which is the one that would be
   * invisible in review. Re-running the generator and comparing closes both.
   *
   * It writes to its real destination, so a mismatch leaves the regenerated
   * file in the working tree: the fix for a failure here is to look at the
   * diff and either keep it or revert it.
   */
  it("is what the generator produces today", () => {
    const before = readFileSync(generatedPath, "utf8");
    execFileSync(process.execPath, [generatorPath], { cwd: repoRoot, stdio: "pipe" });
    expect(readFileSync(generatedPath, "utf8")).toBe(before);
  });
});
