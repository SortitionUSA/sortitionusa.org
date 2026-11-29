import {
  accentStyle as groupAccentStyle,
  literalTheme,
  skinNamed,
  tokens,
} from "@sortitionusa/astro/skins/index";
import { DEFAULT_SKIN } from "./tokens";

/**
 * The accents a chapter can choose between. Admins/Editors pick one key per
 * chapter (chapters.theme_accent_key); everything else in the visual theme
 * comes from the skin. An accent is one of the skin's color groups — the key
 * at index n is group n + 1 — so a chapter's choice follows whichever skin is
 * showing, and the default skin's first four groups are the four accents the
 * chapter sites have always offered. The keys are what the database stores,
 * so they outlive the labels.
 *
 * Every offered group's dark shade clears 4.5:1 under white text on the
 * default skin, which is what makes it safe for a handler to use any of them
 * as a button fill without checking. tests/unit/theme-contrast.spec.ts
 * enforces that.
 */
const ACCENT_KEYS = ["default", "pine", "teal", "clay"] as const;

export interface BrandColor {
  key: string;
  label: string;
  /** The skin's color group, 1 to 5. */
  group: number;
  /** The accent's literal fill on the default skin, for HTML built as a string. */
  hex: string;
}

const { skin } = skinNamed(DEFAULT_SKIN);

export const BRAND_PALETTE: BrandColor[] = ACCENT_KEYS.map((key, i) => ({
  key,
  label: skin.colors[i]!.name,
  group: i + 1,
  hex: literalTheme(skin, tokens, i + 1)["--color-accent"]!,
}));

export function getBrandColor(key: string): BrandColor {
  return BRAND_PALETTE.find((c) => c.key === key) ?? BRAND_PALETTE[0]!;
}

/**
 * The chapter accent as declarations for a `style` attribute on <html>: every
 * accent role, pointing at the skin's own variables for the chosen group.
 * Nothing here comes from input, so there is nothing to escape before it
 * reaches an attribute.
 */
export function accentStyle(key: string): string {
  return groupAccentStyle(getBrandColor(key).group);
}
