/*
 * Regenerates src/lib/map/statePaths.ts — the projected outline of every US
 * state, as SVG path data.
 *
 *   node scripts/generate-state-paths.mjs
 *
 * Why generated and committed rather than computed at request time: the map
 * page is server-rendered on a Worker, and projecting 51 TopoJSON features on
 * every request would mean shipping d3-geo and a 115 kB topology into the
 * Worker bundle to produce the same bytes each time. Why not computed in the
 * browser either: `script-src 'self'` (src/middleware.ts) refuses the CDN
 * <script> tags the reference page uses, and self-hosting d3 to redraw a
 * static outline would trade a CSP we can keep for a page that needs
 * JavaScript to show anything at all.
 *
 * So the geometry is a build input, not a runtime one. `us-atlas` and
 * `topojson-client` are devDependencies for that reason: nothing under src/
 * imports them.
 *
 * The source is us-atlas's *albers* topology, which is already projected with
 * d3.geoAlbersUsa().scale(1300).translate([487.5, 305]) — hence the 975x610
 * viewBox, and hence Alaska and Hawaii sitting inset at the bottom left the
 * way every US choropleth draws them. Taking the pre-projected file is what
 * lets this script skip d3-geo entirely.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { format } from "prettier";
import { feature } from "topojson-client";

const require = createRequire(import.meta.url);
const destination = fileURLToPath(new URL("../src/lib/map/statePaths.ts", import.meta.url));

/**
 * How much room to leave around the outermost coastline, in viewBox units.
 *
 * The paths are stroked, and a stroke straddles the line it follows — half of
 * Maine's outer edge would be shaved off by a viewBox that ended exactly at
 * its coordinates.
 */
const PADDING = 1;

/**
 * Douglas-Peucker tolerance, in viewBox units.
 *
 * The 10m outlines carry far more detail than a 975px-wide map can show — the
 * unsimplified paths are ~220 kB of coordinates, which would be the largest
 * thing on the page by an order of magnitude and would be re-sent on every
 * render. At 0.4 units (well under a rendered pixel on any display the map is
 * read at) the silhouette is unchanged to the eye and the data is a fraction
 * of the size. Raise it and Chesapeake Bay starts to close up; lower it and
 * you are paying for detail nobody can see.
 */
const TOLERANCE = 0.4;

/** One decimal is ~0.1 units, comfortably finer than TOLERANCE. */
const PRECISION = 1;

/**
 * The smallest island worth drawing, in viewBox units.
 *
 * The 10m coastline resolves individual rocks. Alaska alone contributes a few
 * hundred of them along the Aleutian chain, and at the widths this map is read
 * at a unit is well under a pixel — so they cost real bytes and render as
 * nothing, or as dirt. Anything whose bounding box is smaller than this in
 * both directions is dropped. No state is anywhere near this small, and the
 * empty-path guard below would catch it if one were.
 */
const MIN_ISLAND_EXTENT = 1.5;

// FIPS codes are what the topology identifies a state by. The 50 states plus
// DC; the territories aren't in the albers topology and have no chapter.
const FIPS_TO_STATE = {
  "01": ["AL", "Alabama"],
  "02": ["AK", "Alaska"],
  "04": ["AZ", "Arizona"],
  "05": ["AR", "Arkansas"],
  "06": ["CA", "California"],
  "08": ["CO", "Colorado"],
  "09": ["CT", "Connecticut"],
  10: ["DE", "Delaware"],
  11: ["DC", "Washington, D.C."],
  12: ["FL", "Florida"],
  13: ["GA", "Georgia"],
  15: ["HI", "Hawaii"],
  16: ["ID", "Idaho"],
  17: ["IL", "Illinois"],
  18: ["IN", "Indiana"],
  19: ["IA", "Iowa"],
  20: ["KS", "Kansas"],
  21: ["KY", "Kentucky"],
  22: ["LA", "Louisiana"],
  23: ["ME", "Maine"],
  24: ["MD", "Maryland"],
  25: ["MA", "Massachusetts"],
  26: ["MI", "Michigan"],
  27: ["MN", "Minnesota"],
  28: ["MS", "Mississippi"],
  29: ["MO", "Missouri"],
  30: ["MT", "Montana"],
  31: ["NE", "Nebraska"],
  32: ["NV", "Nevada"],
  33: ["NH", "New Hampshire"],
  34: ["NJ", "New Jersey"],
  35: ["NM", "New Mexico"],
  36: ["NY", "New York"],
  37: ["NC", "North Carolina"],
  38: ["ND", "North Dakota"],
  39: ["OH", "Ohio"],
  40: ["OK", "Oklahoma"],
  41: ["OR", "Oregon"],
  42: ["PA", "Pennsylvania"],
  44: ["RI", "Rhode Island"],
  45: ["SC", "South Carolina"],
  46: ["SD", "South Dakota"],
  47: ["TN", "Tennessee"],
  48: ["TX", "Texas"],
  49: ["UT", "Utah"],
  50: ["VT", "Vermont"],
  51: ["VA", "Virginia"],
  53: ["WA", "Washington"],
  54: ["WV", "West Virginia"],
  55: ["WI", "Wisconsin"],
  56: ["WY", "Wyoming"],
};

/** Perpendicular distance from `p` to the segment `a`-`b`. */
function distanceToSegment(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Douglas-Peucker, iterative so a 4000-point ring can't blow the stack. */
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const keep = new Array(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;

  const stack = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop();
    let farthest = -1;
    let maxDistance = tolerance;
    for (let i = first + 1; i < last; i++) {
      const distance = distanceToSegment(points[i], points[first], points[last]);
      if (distance > maxDistance) {
        maxDistance = distance;
        farthest = i;
      }
    }
    if (farthest === -1) continue;
    keep[farthest] = true;
    stack.push([first, farthest], [farthest, last]);
  }

  return points.filter((_, i) => keep[i]);
}

function round(value) {
  // `+` drops a trailing ".0", which is a tenth of the file over 51 states.
  return +value.toFixed(PRECISION);
}

/**
 * One ring as an absolute-coordinate subpath, closed.
 *
 * Two things are dropped rather than emitted: a ring too small to see (see
 * MIN_ISLAND_EXTENT), and one that simplification has flattened to fewer than
 * three distinct points, which encloses no area and would render as nothing.
 */
function ringToPath(ring) {
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  if (
    Math.max(...xs) - Math.min(...xs) < MIN_ISLAND_EXTENT &&
    Math.max(...ys) - Math.min(...ys) < MIN_ISLAND_EXTENT
  ) {
    return "";
  }

  // GeoJSON repeats the first point as the last; the `Z` puts it back.
  const simplified = simplify(ring.slice(0, -1), TOLERANCE);
  if (simplified.length < 3) return "";
  return simplified.map(([x, y], i) => `${i === 0 ? "M" : "L"}${round(x)},${round(y)}`).join("") + "Z";
}

function geometryToPath(geometry) {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polygons.flat().map(ringToPath).join("");
}

/**
 * Where to hang D.C.'s callout: the centre of its bounding box.
 *
 * D.C. is about four viewBox units across — smaller than the stroke that
 * outlines it — so on the map itself it is a dot that can't be hovered, let
 * alone read. The page draws a labelled bubble on a leader line from this
 * point instead, which is what the reference does and the only way a D.C.
 * chapter is reachable from the map at all.
 */
/**
 * Widens `extent` to contain a finished path.
 *
 * The viewBox is measured from the simplified geometry rather than assumed to
 * be the topology's nominal 975x610. d3.geoAlbersUsa puts Alaska's inset in a
 * clip window that starts ~65 units left of the origin, so a viewBox pinned at
 * x=0 quietly slices the Aleutians off. Measuring means the map is exactly as
 * wide as what it draws, whatever the projection's own idea of the frame is.
 */
function growExtent(extent, d) {
  for (const [, x, y] of d.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)) {
    extent.minX = Math.min(extent.minX, +x);
    extent.maxX = Math.max(extent.maxX, +x);
    extent.minY = Math.min(extent.minY, +y);
    extent.maxY = Math.max(extent.maxY, +y);
  }
}

function boundingBoxCentre(geometry) {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  const points = polygons.flat(2);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return {
    x: round((Math.min(...xs) + Math.max(...xs)) / 2),
    y: round((Math.min(...ys) + Math.max(...ys)) / 2),
  };
}

const topology = JSON.parse(readFileSync(require.resolve("us-atlas/states-albers-10m.json"), "utf8"));
const collection = feature(topology, topology.objects.states);

const states = [];
let dcCentre = null;
const extent = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };

for (const [fips, [code, name]] of Object.entries(FIPS_TO_STATE)) {
  const match = collection.features.find((f) => String(f.id).padStart(2, "0") === fips);
  if (!match) throw new Error(`us-atlas has no feature for FIPS ${fips} (${code})`);
  const d = geometryToPath(match.geometry);
  if (!d) throw new Error(`${code} simplified away to nothing — TOLERANCE is too high`);
  states.push({ code, name, d });
  growExtent(extent, d);
  if (code === "DC") dcCentre = boundingBoxCentre(match.geometry);
}

if (!dcCentre) throw new Error("no D.C. feature");

states.sort((a, b) => a.name.localeCompare(b.name, "en"));

const viewBox = {
  minX: round(extent.minX - PADDING),
  minY: round(extent.minY - PADDING),
  width: round(extent.maxX - extent.minX + PADDING * 2),
  height: round(extent.maxY - extent.minY + PADDING * 2),
};

const banner = `/*
 * Generated by scripts/generate-state-paths.mjs — do not edit by hand.
 *
 * The outline of every US state, projected by d3.geoAlbersUsa (via us-atlas's
 * pre-projected topology) and simplified to ${TOLERANCE} units. Regenerate with:
 *
 *   node scripts/generate-state-paths.mjs
 *
 * Consumers should import from ./states, which pairs this geometry with the
 * codes the database stores.
 */`;

const unformatted = [
  banner,
  "",
  "export interface StateOutline {",
  "  /** USPS two-letter code — what chapters.state_code holds. */",
  "  code: string;",
  "  /** The name to show in a tooltip and in the chapter list. */",
  "  name: string;",
  "  /** SVG path data, absolute coordinates in the viewBox below. */",
  "  d: string;",
  "}",
  "",
  "/** The `viewBox` the paths below are drawn in — measured, not assumed. */",
  `export const MAP_VIEWBOX = "${viewBox.minX} ${viewBox.minY} ${viewBox.width} ${viewBox.height}";`,
  "",
  "/** The centre of D.C.'s bounding box — where its callout's leader line starts. */",
  `export const DC_POINT = { x: ${dcCentre.x}, y: ${dcCentre.y} };`,
  "",
  "export const STATE_OUTLINES: readonly StateOutline[] = [",
  ...states.map(
    (s) =>
      `  { code: ${JSON.stringify(s.code)}, name: ${JSON.stringify(s.name)}, d: ${JSON.stringify(s.d)} },`,
  ),
  "];",
  "",
].join("\n");

/*
 * Run the output through Prettier before writing it.
 *
 * Not cosmetic: `npm run lint` checks this file like any other, so if what is
 * emitted here isn't already what Prettier wants, `lint:fix` rewrites it into
 * something this script no longer reproduces — and the drift check in
 * tests/unit/states.spec.ts then fails on a file nobody meaningfully changed.
 * Formatting it here is the only way the two stay the same string. (Matching
 * Prettier by hand doesn't work: it collapses a short entry like Colorado's
 * onto one line and breaks the rest, so the shape varies per state.)
 */
const source = await format(unformatted, { filepath: destination });

writeFileSync(destination, source);

const bytes = Buffer.byteLength(source);
console.log(
  `wrote src/lib/map/statePaths.ts — ${states.length} states, ${(bytes / 1024).toFixed(1)} kB, ` +
    `viewBox "${viewBox.minX} ${viewBox.minY} ${viewBox.width} ${viewBox.height}"`,
);
