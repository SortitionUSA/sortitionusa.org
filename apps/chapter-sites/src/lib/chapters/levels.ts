/**
 * A chapter's level: Sortition USA's assessment of how far along it is.
 *
 * This is the one thing on the Design form that a chapter does not say about
 * itself. `chapter.level.edit` is held by the global admin row and by no
 * chapter role (src/lib/rbac/capabilities.ts), so a chapter admin sees their
 * level and cannot change it — a chapter promoting itself to Leading would be
 * the concept defeating its own purpose.
 *
 * `unassessed` is a real member of the list rather than an absence. Every
 * chapter has a standing from the moment it is created; "nobody has looked at
 * this one yet" is one of them, and it is what the reference map shows as a
 * plain green state. Spelling it out (rather than storing "" the way
 * `state_code` does for a chapter with no state) also keeps the write path
 * honest: every option the form can submit has a non-empty value, so a `null`
 * arriving at the action unambiguously means "the control wasn't rendered" —
 * which is exactly what happens for the readers who may not edit it. See
 * src/actions/design.ts.
 */
export interface ChapterLevel {
  key: string;
  /** What the badge and the map legend say. */
  label: string;
  /** One line under the option in the Design form. */
  description: string;
  /**
   * The map fill. These four are the reference's own tiering scale from
   * sortitionusa.org/chapter-map, unchanged — see docs/design-system.md, and
   * see ChapterMap.astro for why the map cannot rely on them alone to say
   * whether a state has a chapter at all.
   */
  fill: string;
  /** The same fill, hovered: the base at +8 points of HSL lightness. */
  fillHover: string;
  /**
   * Text on `fill` — the D.C. callout's label, which is the only place a
   * level's fill has anything written on it.
   *
   * Usually white or the theme's near-black, whichever clears AA on that
   * fill. `established` is the exception and is worth knowing about: at
   * #3a8f7d it is 3.9:1 against white and 4.5:1 against #1a1a1a, so it clears
   * neither, and pure black (5.4:1) is the only value that works. A mid-range
   * fill has that problem by construction, which is why this is a per-level
   * value rather than one rule applied to all of them.
   */
  onFill: string;
  /** A pale wash of the same hue, for the badge. */
  wash: string;
  /** Badge text on `wash`. The base darkened on its own hue until it clears AA. */
  ink: string;
}

/**
 * In order. The order is the scale — the Design form renders this list as-is
 * and the map's legend renders the part of it in use, so it reads from "not
 * looked at" through the three tiers, with the one non-tier standing last.
 *
 * Every colour here is derived by the rules in docs/design-system.md and
 * checked by tests/unit/level-contrast.spec.ts, which fails on a pairing that
 * drops below WCAG AA. The tiering colours are light on purpose (they are the
 * reference's), which is precisely why `ink` is a darkened version of each
 * rather than the fill itself: #8bbcb1 as badge text would be unreadable.
 */
export const CHAPTER_LEVELS: readonly ChapterLevel[] = [
  {
    key: "unassessed",
    label: "Not assessed",
    description: "No level has been set for this chapter yet.",
    // The theme's muted neutral (--color-text-muted), not a green. The
    // reference shades an unassessed chapter with its full-strength accent,
    // which puts the one level carrying no information at the loudest end of
    // the scale — darker than Leading, and reading as a rank rather than as
    // the absence of one. A warm grey says "present, not yet placed", and
    // still clears the no-chapter grey by 3.5:1.
    fill: "#6b6560",
    fillHover: "#817973",
    onFill: "#ffffff",
    wash: "#edeceb",
    ink: "#6b6560",
  },
  {
    key: "starting",
    label: "Starting",
    description: "Getting off the ground: forming, recruiting, holding first meetings.",
    fill: "#8bbcb1",
    fillHover: "#a5cbc2",
    onFill: "#1a1a1a",
    wash: "#e7f1ef",
    ink: "#437469",
  },
  {
    key: "established",
    label: "Established",
    description: "Meeting regularly with a steady core of members.",
    fill: "#3a8f7d",
    fillHover: "#46ac96",
    // Pure black, not the theme's #1a1a1a — see `onFill` above.
    onFill: "#000000",
    wash: "#e6f2ef",
    ink: "#307768",
  },
  {
    key: "leading",
    label: "Leading",
    description: "Running its own programming and supporting other chapters.",
    fill: "#1b5e6e",
    fillHover: "#237a8f",
    onFill: "#ffffff",
    wash: "#e6eff2",
    ink: "#1b5e6e",
  },
  {
    key: "local_partner",
    label: "Local Partner",
    description: "An allied local organization rather than a Sortition USA chapter.",
    fill: "#d4a853",
    fillHover: "#dcb974",
    onFill: "#1a1a1a",
    wash: "#f2eee6",
    ink: "#886522",
  },
];

/**
 * The map's fill for a state with no chapter — the reference's `--state-off`.
 *
 * It lives beside the levels because it is the other end of the same scale,
 * and because the one thing the map must never get wrong is the difference
 * between this and any of them. A warm grey rather than a neutral one, for the
 * reason the theme's other neutrals are warm: against the cream ground a true
 * grey reads as dirty rather than as a lighter version of it.
 *
 * Not a theme token: exactly two things use it, both in ChapterMap.astro, and
 * docs/design-system.md is explicit that this scale is one visualization's
 * rather than a palette. tests/unit/level-contrast.spec.ts asserts what has to
 * hold of it.
 */
export const NO_CHAPTER_FILL = "#cecac3";

/** Mirrors the `DEFAULT` on `chapters.chapter_level` in migration 0008. */
export const DEFAULT_CHAPTER_LEVEL = "unassessed";

/**
 * Tuple form for `z.enum()`, and the list migration 0008's CHECK mirrors.
 *
 * Frozen in the schema as well as here, for the same reason `state_code` is:
 * these are our own categories, they don't move with anyone else's data
 * release, and a stored level the app has no entry for would render as
 * nothing on a map whose whole job is to show it.
 */
export const CHAPTER_LEVEL_KEYS = CHAPTER_LEVELS.map((level) => level.key) as [string, ...string[]];

/**
 * The level a stored key names, falling back to the default.
 *
 * A read-side guard rather than a lookup that can fail: every consumer runs
 * during a page render, and one hand-edited row should degrade to "Not
 * assessed" rather than 500 a chapter's admin page. Writes all go through
 * `CHAPTER_LEVEL_KEYS` and the column's CHECK, so this should be unreachable.
 */
export function getChapterLevel(key: string): ChapterLevel {
  return CHAPTER_LEVELS.find((level) => level.key === key) ?? CHAPTER_LEVELS[0]!;
}

/**
 * The level's colours as declarations for a `style` attribute.
 *
 * The same arrangement as `accentStyle` in src/theme/palette.ts, and for the
 * same reason: the value varies per chapter, so no build-time hash can cover
 * it and `style-src 'self'` refuses an inline <style> element. Attributes are
 * HTML-escaped by Astro, and these are hex literals besides, so there is
 * nothing here that needs escaping.
 *
 * All five properties travel together. A component that set only `--level-fill`
 * would hover to whatever the previous level left behind.
 */
export function levelStyle(key: string): string {
  const level = getChapterLevel(key);
  return [
    `--level-fill: ${level.fill}`,
    `--level-fill-hover: ${level.fillHover}`,
    `--level-on-fill: ${level.onFill}`,
    `--level-wash: ${level.wash}`,
    `--level-ink: ${level.ink}`,
  ].join("; ");
}

/**
 * The levels among `keys`, in the scale's own order.
 *
 * The map's legend is a key to the map rather than a statement of the scale:
 * a swatch for a level nothing on the page wears sends a reader hunting for a
 * colour that isn't there, and on a map with two chapters that is most of the
 * legend. The Design form is where the whole list belongs, because there every
 * entry is a choice you can make.
 *
 * Keys run through `getChapterLevel` first, so a state shaded by the read-side
 * fallback is keyed by the level it was actually drawn in.
 */
export function levelsAmong(keys: Iterable<string>): ChapterLevel[] {
  const shown = new Set([...keys].map((key) => getChapterLevel(key).key));
  return CHAPTER_LEVELS.filter((level) => shown.has(level.key));
}
