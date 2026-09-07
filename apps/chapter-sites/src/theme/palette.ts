/**
 * The accent colours a chapter can choose between. Admins/Editors pick one key
 * per chapter (chapters.theme_accent_key); everything else in the visual theme
 * (src/theme/tokens.css) stays fixed. Adding an entry here is the whole change
 * — it appears in the Design admin page, in BaseLayout, and on the sign-in
 * confirmation page with no other edit.
 *
 * Three values per accent, not one, because the accent is used three ways: as a
 * fill, as a hovered fill, and as a wash behind accent-coloured text. A chapter
 * that overrode only the base would hover to the default green.
 *
 * The values come from sortitionusa.org/chapter-map — see
 * docs/design-system.md. `default` is the reference's own hand-picked accent;
 * the rest follow the rule that reproduces it: hover is the base at +8 points
 * of HSL lightness, soft is the base's hue at 92.5% lightness with saturation
 * capped at 30%.
 *
 * Every base clears 4.5:1 against --color-accent-contrast (white), which is
 * what makes it safe for a handler to use any of them as a button fill without
 * checking. tests/unit/theme-contrast.spec.ts enforces that, so the map's
 * lighter tiering colours and the gold from the wordmark can't be added here
 * by mistake — gold is --color-highlight and carries dark text instead.
 */
export interface BrandColor {
  key: string;
  label: string;
  /** Fills, link text, active states. */
  hex: string;
  /** The same fill, hovered. */
  hoverHex: string;
  /** A pale wash of the same hue, for tags and hovered rows. */
  softHex: string;
}

export const BRAND_PALETTE: BrandColor[] = [
  { key: "default", label: "Chapter Green", hex: "#2d5f3a", hoverHex: "#3a7a4d", softHex: "#e8f0ea" },
  { key: "pine", label: "Deep Pine", hex: "#2d4d44", hoverHex: "#3c675b", softHex: "#e7f1ee" },
  { key: "teal", label: "Civic Teal", hex: "#1b5e6e", hoverHex: "#237a8f", softHex: "#e6eff2" },
  { key: "clay", label: "Clay", hex: "#8c2f22", hoverHex: "#ad3a2a", softHex: "#f2e8e6" },
];

export function getBrandColor(key: string): BrandColor {
  return BRAND_PALETTE.find((c) => c.key === key) ?? BRAND_PALETTE[0]!;
}

/**
 * The chapter accent as declarations for a `style` attribute on <html>.
 *
 * All three properties travel together for the reason above, and they travel
 * from one place so BaseLayout and the sign-in confirmation page — which is
 * built outside Astro and never sees BaseLayout — can't drift into overriding
 * different subsets. Hex literals only, so there is nothing here that needs
 * escaping before it reaches an attribute.
 */
export function accentStyle(key: string): string {
  const accent = getBrandColor(key);
  return [
    `--color-accent: ${accent.hex}`,
    `--color-accent-hover: ${accent.hoverHex}`,
    `--color-accent-soft: ${accent.softHex}`,
  ].join("; ");
}
