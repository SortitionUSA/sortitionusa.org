import { describe, expect, it } from "vitest";
import { BRAND_PALETTE } from "../../src/theme/palette";
import { literalTheme, skinNamed, skins, tokens } from "@sortitionusa/astro/skins/index";
import { DEFAULT_SKIN, TOKENS, type TokenName } from "@sortitionusa/astro/skins/tokens";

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
 * The default skin has to clear these numbers, which is what sets how dark its
 * gold's dark shade is: gold is an accent, so it has to read as text on its
 * own pale wash.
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
  const { skin } = skinNamed(DEFAULT_SKIN);

  it.each(BRAND_PALETTE.map((c) => [c.label, c] as const))("%s", (_label, colour) => {
    const theme = literalTheme(skin, tokens, colour.group);

    expect(
      contrast(theme["--color-accent"]!, theme["--color-accent-contrast"]!),
      "fill",
    ).toBeGreaterThanOrEqual(AA);
    // The soft wash is the opposite case: it's a background for accent-coloured
    // text, so it has to be pale enough rather than dark enough.
    expect(
      contrast(theme["--color-accent"]!, theme["--color-accent-soft"]!),
      "on its wash",
    ).toBeGreaterThanOrEqual(AA);
  });
});

/**
 * Every skin the tester offers draws the default accent under the white text
 * of a primary button. The other groups a chapter can pick are checked only on
 * the default skin above: skins being tried out aren't held to every accent,
 * but a page must stay readable in any of them.
 */
describe("every skin's default accent is safe to put white text on", () => {
  it.each(skins.map(({ slug, skin }) => [slug, skin] as const))("%s", (_slug, skin) => {
    const theme = literalTheme(skin, tokens);
    expect(contrast(theme["--color-accent"]!, theme["--color-accent-contrast"]!)).toBeGreaterThanOrEqual(AA);
  });
});

/**
 * The alternate background is a second page ground, a step darker, under every other band on a
 * page of bands. Page text has to read on it in every skin, since a skin's grays and its accent
 * both move.
 */
describe.each(skins)("$slug's page text reads on the alternate background", ({ skin }) => {
  const theme = literalTheme(skin, tokens);

  it.each(["--color-text", "--color-text-muted", "--color-heading", "--color-accent"])("%s", (role) => {
    expect(contrast(theme[role]!, theme["--color-background-alt"]!)).toBeGreaterThanOrEqual(AA);
  });
});

/** ChapterLayout draws a chapter's header and footer on iron, a step lighter than the chrome they stand in for. */
describe.each(skins)("$slug's chrome text reads on a chapter's header", ({ skin }) => {
  const theme = literalTheme(skin, tokens);

  it("in white", () => {
    expect(contrast(theme["--color-chrome-text"]!, skin.grays.iron)).toBeGreaterThanOrEqual(AA);
  });
});
