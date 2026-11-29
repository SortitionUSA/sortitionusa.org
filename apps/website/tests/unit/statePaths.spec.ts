import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DC_POINT, MAP_VIEWBOX, STATE_OUTLINES } from "../../src/lib/statePaths";

// The codes chapters.state_code may hold, read from the CHECK that freezes them, so every
// chapter with a state is drawn.
const migration = readFileSync(
  fileURLToPath(new URL("../../../../packages/database/migrations/0007_chapter_state.sql", import.meta.url)),
  "utf8",
);
const STATE_CODES = [
  ...migration.match(/CHECK \(state_code IN \(([\s\S]*?)\)\)/)![1]!.matchAll(/'([A-Z]+)'/g),
]
  .map((match) => match[1]!)
  .sort();

describe("the map's state outlines", () => {
  it("draw every state a chapter can be in, once", () => {
    expect(STATE_OUTLINES.map((state) => state.code).sort()).toEqual(STATE_CODES);
  });

  it("are absolute paths, each with something to draw", () => {
    for (const state of STATE_OUTLINES) {
      expect(state.name).not.toBe("");
      expect(state.d).toMatch(/^M[\d.,LMZ-]+Z$/);
    }
  });

  it("fit a viewBox wide enough for Alaska's inset, and D.C.'s callout inside it", () => {
    const [minX, minY, width, height] = MAP_VIEWBOX.split(" ").map(Number);
    expect(minX).toBeLessThan(0);
    expect(DC_POINT.x).toBeGreaterThan(minX!);
    expect(DC_POINT.x).toBeLessThan(minX! + width!);
    expect(DC_POINT.y).toBeGreaterThan(minY!);
    expect(DC_POINT.y).toBeLessThan(minY! + height!);
  });
});
