/**
 * The wave every page meets its header and footer on, as clip paths in a layer's own
 * proportions (`clipPathUnits="objectBoundingBox"`): `above` clips a layer to the side above
 * the wave, `below` to the side below. ./Page.astro draws them, and so do pages built as
 * strings outside Astro: the sign-in confirmation page (packages/accounts'
 * auth/accountSwitch.ts) and the bands on the Squarespace pages
 * (../../organization/bands.ts), so all meet their bands on the same curve.
 */
export const WAVE_PATHS = {
  above: "M0,0 H1 V0.24 C0.6667,1 0.3333,0.04 0,0.72 Z",
  below: "M0,0.72 C0.3333,0.04 0.6667,1 1,0.24 V1 H0 Z",
} as const;

/** How tall the wave is: a share of the window's width, within bounds. */
export const WAVE_HEIGHT = "clamp(2rem, 6vw, 5rem)";

/** The <svg> holding both clip paths, as `#wave-above` and `#wave-below`. */
export const WAVE_SHAPES_SVG = `<svg class="wave-shapes" aria-hidden="true" focusable="false"><clipPath id="wave-above" clipPathUnits="objectBoundingBox"><path d="${WAVE_PATHS.above}"></path></clipPath><clipPath id="wave-below" clipPathUnits="objectBoundingBox"><path d="${WAVE_PATHS.below}"></path></clipPath></svg>`;
