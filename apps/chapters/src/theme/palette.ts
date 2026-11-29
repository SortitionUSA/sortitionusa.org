import { groupVariable, skinNamed } from "@sortitionusa/astro/skins/index";
import { DEFAULT_SKIN } from "./tokens";

/**
 * The accents a chapter can choose between. Admins/Editors pick one key per
 * chapter (chapters.theme_accent_key); everything else in the visual theme
 * comes from the skin. An accent is one of the skin's color groups, so a
 * chapter's choice follows whichever skin is showing, and the default skin's
 * first four groups are the four accents the chapter sites have always
 * offered. The keys are what the database stores, so they outlive the labels.
 *
 * Every offered group's dark shade clears 4.5:1 under white text on the
 * default skin, which is what makes it safe for a handler to use any of them
 * as a button fill without checking. tests/unit/theme-contrast.spec.ts
 * enforces that.
 */
const ACCENT_GROUPS = [
  ["default", 1],
  ["pine", 2],
  ["teal", 3],
  ["clay", 4],
] as const;

export interface BrandColor {
  key: string;
  label: string;
  /** The skin's color group, 1 to 5. */
  group: number;
  /** Fills, link text, active states, on the default skin. */
  hex: string;
  /** A pale wash of the same hue, for tags and hovered rows, on the default skin. */
  softHex: string;
}

const { skin } = skinNamed(DEFAULT_SKIN);

export const BRAND_PALETTE: BrandColor[] = ACCENT_GROUPS.map(([key, group]) => {
  const colors = skin.colors[group - 1]!;
  return { key, label: colors.name, group, hex: colors.dark, softHex: colors.lightest };
});

export function getBrandColor(key: string): BrandColor {
  return BRAND_PALETTE.find((c) => c.key === key) ?? BRAND_PALETTE[0]!;
}

/**
 * The chapter accent as declarations for a `style` attribute on <html>.
 *
 * Each points at the skin's own variable rather than a hex, so the accent
 * follows the skin. All three travel together, from one place, so a chapter
 * that repoints the accent can't keep the default's wash. Nothing here comes
 * from input, so there is nothing to escape before it reaches an attribute.
 */
export function accentStyle(key: string): string {
  const { group } = getBrandColor(key);
  return [
    `--color-accent: var(${groupVariable(group, "dark")})`,
    `--color-accent-light: var(${groupVariable(group, "light")})`,
    `--color-accent-soft: var(${groupVariable(group, "lightest")})`,
  ].join("; ");
}
