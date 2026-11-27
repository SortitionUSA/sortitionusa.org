import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CHAPTER_LEVELS,
  CHAPTER_LEVEL_KEYS,
  DEFAULT_CHAPTER_LEVEL,
  getChapterLevel,
  levelStyle,
  levelsAmong,
} from "../../src/lib/chapters/levels";

const migrationPath = fileURLToPath(
  new URL("../../../../packages/database/migrations/0008_chapter_level.sql", import.meta.url),
);

describe("the chapter level list", () => {
  it("has no duplicate keys and every level is described", () => {
    expect(new Set(CHAPTER_LEVELS.map((l) => l.key)).size).toBe(CHAPTER_LEVELS.length);
    for (const level of CHAPTER_LEVELS) {
      expect(level.label).not.toBe("");
      expect(level.description).not.toBe("");
    }
  });

  it("starts at the default, which is what a new chapter gets", () => {
    // `unassessed` has to be first for two separate reasons: it is the
    // column's DEFAULT, and it is the floor `shadingLevel` in ChapterMap
    // counts up from when a state holds several chapters.
    expect(CHAPTER_LEVELS[0]!.key).toBe(DEFAULT_CHAPTER_LEVEL);
  });

  it('never uses "" as a key, so an absent form field stays distinguishable', () => {
    // The whole read-only path depends on this: the Design form renders the
    // <select> only for someone holding chapter.level.edit, so a null arriving
    // at the action has to mean "no control was rendered" and never "the
    // control was rendered and left blank".
    for (const key of CHAPTER_LEVEL_KEYS) expect(key).not.toBe("");
  });

  it("resolves an unknown stored key to the default rather than throwing", () => {
    // Every consumer runs during a page render. One hand-edited row should
    // degrade, not 500 a chapter's admin page.
    expect(getChapterLevel("leading").label).toBe("Leading");
    expect(getChapterLevel("who-knows").key).toBe(DEFAULT_CHAPTER_LEVEL);
    expect(getChapterLevel("").key).toBe(DEFAULT_CHAPTER_LEVEL);
  });
});

describe("the level list the database enforces", () => {
  it("names exactly the keys the app knows", () => {
    const sql = readFileSync(migrationPath, "utf8");
    const check = sql.match(/CHECK \(chapter_level IN \(([\s\S]*?)\)\)/);
    expect(check).not.toBeNull();
    const keys = [...check![1]!.matchAll(/'([a-z_]*)'/g)].map((m) => m[1]!);
    expect(keys.sort()).toEqual([...CHAPTER_LEVEL_KEYS].sort());
  });

  it("defaults to the same level the app calls the default", () => {
    const sql = readFileSync(migrationPath, "utf8");
    expect(sql).toContain(`DEFAULT '${DEFAULT_CHAPTER_LEVEL}'`);
  });
});

describe("levelStyle", () => {
  it("emits all five properties together", () => {
    // Partial output is the bug this guards: a component that set only the
    // fill would hover to whatever the previous level left behind, and the
    // D.C. callout would keep the wrong ink.
    const style = levelStyle("leading");
    for (const property of [
      "--level-fill",
      "--level-fill-hover",
      "--level-on-fill",
      "--level-wash",
      "--level-ink",
    ]) {
      expect(style).toContain(`${property}: `);
    }
  });

  it("emits hex literals only, so nothing needs escaping into an attribute", () => {
    for (const level of CHAPTER_LEVELS) {
      expect(levelStyle(level.key)).toMatch(/^(--level-[a-z-]+: #[0-9a-f]{6}(; )?)+$/);
    }
  });

  it("falls back rather than emitting an empty declaration for an unknown key", () => {
    expect(levelStyle("nonsense")).toBe(levelStyle(DEFAULT_CHAPTER_LEVEL));
  });
});

describe("levelsAmong", () => {
  it("keeps the scale's order rather than the order it was asked in", () => {
    // The legend is read against the map, and a scale shuffled by which state
    // happened to be drawn first stops being a scale.
    expect(levelsAmong(["local_partner", "starting", "leading"]).map((l) => l.key)).toEqual([
      "starting",
      "leading",
      "local_partner",
    ]);
  });

  it("names each level once however many states wear it", () => {
    expect(levelsAmong(["starting", "starting", "starting"]).map((l) => l.key)).toEqual(["starting"]);
  });

  it("is empty for no states, so a map with no chapters keys nothing", () => {
    expect(levelsAmong([])).toEqual([]);
  });

  it("keys an unknown stored level by the level it is drawn in", () => {
    // `getChapterLevel` shades a hand-edited row as the default, so that is
    // the swatch the legend owes the reader — not a missing one.
    expect(levelsAmong(["who-knows"]).map((l) => l.key)).toEqual([DEFAULT_CHAPTER_LEVEL]);
  });
});
