/**
 * A chapter's level: Sortition USA's assessment of how far along it is.
 *
 * This is the one thing on the admin page that a chapter does not say about
 * itself. `chapter.level.edit` is held by the global admin row and by no
 * chapter role (../rbac/capabilities.ts), so a chapter admin sees their
 * level and cannot change it — a chapter promoting itself to Leading would be
 * the concept defeating its own purpose.
 *
 * `unassessed` is a real member of the list rather than an absence. Every
 * chapter has a standing from the moment it is created; "nobody has looked at
 * this one yet" is one of them. Spelling it out (rather than storing "" the way
 * `state_code` does for a chapter with no state) also keeps the write path
 * honest: every option the form can submit has a non-empty value, so a `null`
 * arriving at the action unambiguously means "the control wasn't rendered" —
 * which is exactly what happens for the readers who may not edit it. See
 * apps/chapters' src/actions/chapter.ts.
 */
export interface ChapterLevel {
  key: string;
  /** What the badge says. */
  label: string;
  /** One line under the option in the admin page. */
  description: string;
  /**
   * The badge's dot. These four tiers are the reference's own scale from the
   * old sortitionusa.org/chapter-map, unchanged — see docs/design-system.md.
   */
  fill: string;
  /** A pale wash of the same hue, for the badge. */
  wash: string;
  /** Badge text on `wash`. The base darkened on its own hue until it clears AA. */
  ink: string;
}

/**
 * In order. The order is the scale — the admin page renders this list as-is,
 * so it reads from "not looked at" through the three tiers, with the one
 * non-tier standing last.
 *
 * Every colour here is derived by the rules in docs/design-system.md and
 * checked by tests/unit/level-contrast.spec.ts, which fails on a pairing that
 * drops below WCAG AA. The tiering colours are light (they are the
 * reference's), which is precisely why `ink` is a darkened version of each
 * rather than the fill itself: #8bbcb1 as badge text would be unreadable.
 */
export const CHAPTER_LEVELS: readonly ChapterLevel[] = [
  {
    key: "unassessed",
    label: "Not assessed",
    description: "No level has been set for this chapter yet.",
    // A warm neutral (sortition-green's --color-text-muted), not a green. The
    // reference shades an unassessed chapter with its full-strength accent,
    // which puts the one level carrying no information at the loudest end of
    // the scale — darker than Leading, and reading as a rank rather than as
    // the absence of one. A warm grey says "present, not yet placed".
    fill: "#6b6560",
    wash: "#edeceb",
    ink: "#6b6560",
  },
  {
    key: "starting",
    label: "Starting",
    description: "Getting off the ground: forming, recruiting, holding first meetings.",
    fill: "#8bbcb1",
    wash: "#e7f1ef",
    ink: "#437469",
  },
  {
    key: "established",
    label: "Established",
    description: "Meeting regularly with a steady core of members.",
    fill: "#3a8f7d",
    wash: "#e6f2ef",
    ink: "#307768",
  },
  {
    key: "leading",
    label: "Leading",
    description: "Running its own programming and supporting other chapters.",
    fill: "#1b5e6e",
    wash: "#e6eff2",
    ink: "#1b5e6e",
  },
  {
    key: "local_partner",
    label: "Local Partner",
    description: "An allied local organization rather than a Sortition USA chapter.",
    fill: "#d4a853",
    wash: "#f2eee6",
    ink: "#886522",
  },
];

/** Mirrors the `DEFAULT` on `chapters.chapter_level` in migration 0008. */
export const DEFAULT_CHAPTER_LEVEL = "unassessed";

/**
 * Tuple form for `z.enum()`, and the list migration 0008's CHECK mirrors.
 *
 * Frozen in the schema as well as here, for the same reason `state_code` is:
 * these are our own categories, they don't move with anyone else's data
 * release, and a stored level the app has no entry for would render as
 * nothing.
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
 * All three properties travel together, so a component can't wear one level's
 * wash with another's ink.
 */
export function levelStyle(key: string): string {
  const level = getChapterLevel(key);
  return [`--level-fill: ${level.fill}`, `--level-wash: ${level.wash}`, `--level-ink: ${level.ink}`].join(
    "; ",
  );
}
