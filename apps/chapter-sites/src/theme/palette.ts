/**
 * SortitionUSA brand accent colors. Admins/Editors pick one of these keys per
 * chapter (chapters.theme_accent_key); the rest of the visual theme in
 * tokens.css stays fixed. Placeholder hex values below — swap them for the
 * real brand palette in this one file once it's provided; nothing else in
 * the app needs to change.
 */
export interface BrandColor {
  key: string;
  label: string;
  hex: string;
}

export const BRAND_PALETTE: BrandColor[] = [
  { key: "default", label: "SortitionUSA Blue (placeholder)", hex: "#1f4e5f" },
  { key: "teal", label: "Civic Teal (placeholder)", hex: "#2a6f6f" },
  { key: "burgundy", label: "Burgundy (placeholder)", hex: "#7a2e3a" },
  { key: "gold", label: "Gold (placeholder)", hex: "#b08d2f" },
];

export function getBrandColor(key: string): BrandColor {
  return BRAND_PALETTE.find((c) => c.key === key) ?? BRAND_PALETTE[0]!;
}
