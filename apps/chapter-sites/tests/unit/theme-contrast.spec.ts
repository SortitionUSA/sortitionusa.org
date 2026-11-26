import { describe, expect, it } from "vitest";
import { BRAND_PALETTE } from "../../src/theme/palette";
import { TOKENS, type TokenName } from "../../src/theme/tokens";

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

/** WCAG AA for normal-size text. Nothing in the app relies on the 3:1 large-text exemption. */
const AA = 4.5;

const token = (name: TokenName) => TOKENS[name];

/**
 * The palette in docs/design-system.md was chosen against these numbers, and
 * the numbers are the reason some of the reference site's colours are here and
 * others aren't — its map tiering scale and its gold are too light to carry
 * white text, so they are a highlight and a chart scale rather than accents.
 *
 * Checking that here rather than in review means a future restyle has to stay
 * legible to pass, instead of only having to look right to whoever picked it.
 */
describe("the theme keeps every text pairing above WCAG AA", () => {
  const pairs: Array<[string, TokenName, TokenName]> = [
    ["body text on the page", "--color-text", "--color-background"],
    ["body text on a card", "--color-text", "--color-surface"],
    ["muted text on the page", "--color-text-muted", "--color-background"],
    ["muted text on a card", "--color-text-muted", "--color-surface"],
    ["accent text on the page", "--color-accent", "--color-background"],
    ["accent text on a card", "--color-accent", "--color-surface"],
    ["text on an accent fill", "--color-accent-contrast", "--color-accent"],
    ["text on a hovered accent fill", "--color-accent-contrast", "--color-accent-hover"],
    ["accent text on the accent wash", "--color-accent", "--color-accent-soft"],
    ["text on the highlight", "--color-highlight-contrast", "--color-highlight"],
    ["error text on the error surface", "--color-error-text", "--color-error-surface"],
  ];

  it.each(pairs)("%s", (_label, foreground, background) => {
    expect(contrast(token(foreground), token(background))).toBeGreaterThanOrEqual(AA);
  });
});

/**
 * A chapter's accent replaces --color-accent everywhere at once, including
 * under the white text of every primary button. Handlers and components treat
 * "white on the accent" as safe without checking, so the palette is where that
 * has to be true — an accent light enough to need dark text can't be added
 * without this failing first.
 */
describe("every chapter accent is safe to put white text on", () => {
  it.each(BRAND_PALETTE.map((c) => [c.label, c] as const))("%s", (_label, colour) => {
    const contrastText = token("--color-accent-contrast");

    expect(contrast(colour.hex, contrastText), "base fill").toBeGreaterThanOrEqual(AA);
    expect(contrast(colour.hoverHex, contrastText), "hovered fill").toBeGreaterThanOrEqual(AA);
    // The soft wash is the opposite case: it's a background for accent-coloured
    // text, so it has to be pale enough rather than dark enough.
    expect(contrast(colour.softHex, colour.hex), "accent text on its own wash").toBeGreaterThanOrEqual(AA);
  });
});
