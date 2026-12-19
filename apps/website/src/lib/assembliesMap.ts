// A link to one assembly on the assemblies page's map: the page hands its hash to DWP's map,
// which opens the record with that id. Ids are the feed's own, which DWP keeps stable.
export const assemblyHref = (eventId: string) => `/assemblies#dwp=1&event=${encodeURIComponent(eventId)}`;

// This site's settings for DWP's map renderer, over its own defaults, which name DWP's feed.
export const MAP_OPTIONS = {
  title: "Assemblies map",
  // The page has its own heading over the map, so the map leaves out its h1.
  showTitle: false,
  home: "/",
  homeLabel: "Sortition USA",
  // DWP hasn't cleared the feed's photos for reuse.
  showPhotos: false,
  // Dots with a thin white rim, the selected one's three times as wide.
  markerOutlines: "white",
  selectedOutline: 3,
};

export type Rgb = readonly [number, number, number];
export interface MapGroups {
  local: number;
  standing: number;
  wider: number;
}

// The palette groups the map's dots take, by the colors of the skin at hand: local events in
// one group's dark shade, standing institutions in another's base, and what covers a wider
// area — its meeting places in the dark shade, its areas in the base — in a third. Group 1, the
// primary, stays out. The skins order their groups differently, so no fixed choice keeps the
// three dots apart in all of them; this takes the three that differ most, as the eye sees it.
export function distinctMapGroups(groups: Record<number, { dark: Rgb; base: Rgb }>): MapGroups {
  const candidates = [2, 3, 4, 5].filter((group) => groups[group]);
  let best: MapGroups = { local: 3, standing: 5, wider: 2 };
  let bestScore = -1;
  for (const local of candidates)
    for (const standing of candidates)
      for (const wider of candidates) {
        if (new Set([local, standing, wider]).size < 3) continue;
        const dots = [groups[local].dark, groups[standing].base, groups[wider].dark].map(oklab);
        const score = Math.min(
          distance(dots[0], dots[1]),
          distance(dots[0], dots[2]),
          distance(dots[1], dots[2]),
        );
        if (score > bestScore) [best, bestScore] = [{ local, standing, wider }, score];
      }
  return best;
}

const distance = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// sRGB, 0–255, to OKLab, where distance tracks how different two colors look.
function oklab(rgb: Rgb): number[] {
  const [r, g, b] = rgb.map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
