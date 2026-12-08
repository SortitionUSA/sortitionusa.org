/*
 * The one curve every wave on a website-style page follows (Page.astro), as clip paths in
 * the clipped layer's own proportions: WAVE_ABOVE keeps the side above the curve,
 * WAVE_BELOW the side below, each WAVE_HEIGHT high. Data, so the bands drawn outside Astro
 * (../../organization/bands.ts) draw the same waves.
 */
export const WAVE_ABOVE = "M0,0 H1 V0.24 C0.6667,1 0.3333,0.04 0,0.72 Z";
export const WAVE_BELOW = "M0,0.72 C0.3333,0.04 0.6667,1 1,0.24 V1 H0 Z";
export const WAVE_HEIGHT = "clamp(2rem, 6vw, 5rem)";
