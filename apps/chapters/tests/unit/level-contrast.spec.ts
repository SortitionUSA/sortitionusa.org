import { describe, expect, it } from "vitest";
import { CHAPTER_LEVELS } from "@sortitionusa/accounts/chapters/levels";
import { TOKENS } from "@sortitionusa/astro/skins/tokens";

/** WCAG 2.1 relative luminance of a `#rrggbb` colour. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
  const linear = channels.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrast(a: string, b: string): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (lighter + 0.05) / (darker + 0.05);
}

const AA = 4.5;
/** WCAG 1.4.11, the non-text threshold: a graphic that carries meaning. */
const NON_TEXT = 3;

const cases = CHAPTER_LEVELS.map((level) => [level.label, level] as const);

/**
 * The reference's tiering scale was kept but its badge pairings were not:
 * `#5A9A8D` on `#E3F0ED` is 2.6:1, which nobody can read. Each level's `ink`
 * is its fill darkened on its own hue until it clears AA on its own wash.
 *
 * Checking it here means a future edit to the scale has to stay legible to
 * pass, rather than only having to look right to whoever picked it. This is
 * the levels' counterpart to tests/unit/theme-contrast.spec.ts, kept separate
 * because these colours live outside the theme tokens: they are a scale, not
 * a palette (docs/design-system.md).
 */
describe("every level badge is readable", () => {
  it.each(cases)("%s: badge text on its wash", (_label, level) => {
    expect(contrast(level.ink, level.wash)).toBeGreaterThanOrEqual(AA);
  });

  it.each(cases)("%s: the badge wash stays a wash against a card", (_label, level) => {
    // A "pale wash" that is darker than the card it sits on is not a wash, and
    // the badge would read as a solid chip in the wrong colour.
    expect(luminance(level.wash)).toBeGreaterThan(luminance(level.fill));
    expect(contrast(level.wash, TOKENS["--color-surface"])).toBeLessThan(NON_TEXT);
  });
});
