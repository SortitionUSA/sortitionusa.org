// Renders a skin's data (packages/skins) into the files the site links to. Pure, so
// tests can render a skin without a build.

export const SHADES = ["dark", "base", "light", "lightest"] as const;
export const GRAYS = [
  "ink",
  "jet",
  "charcoal",
  "iron",
  "graphite",
  "pewter",
  "stone",
  "ash",
  "silver",
  "cloud",
  "mist",
  "pearl",
  "fog",
  "snow",
  "white",
] as const;

export interface Font {
  family: string;
  // Empty for a family that comes in one weight, which Google Fonts is asked for without one.
  weights: number[];
}

export interface Skin {
  name: string;
  styleGuide: { letter: string; note?: string };
  fonts: { head: Font; body: Font };
  headingWeight: number;
  buttonRadius: string;
  colors: ({ name: string } & Record<(typeof SHADES)[number], string>)[];
  grays: Record<(typeof GRAYS)[number], string>;
}

interface Word {
  // The two grays logo.schema.json allows a word.
  gray: "ink" | "graphite";
  d: string;
}

export interface Logo {
  large: { words: Word[] };
  horizontal: { width: number; markScale: number; words: Word[] };
}

export interface Mark {
  radius: number;
  // Innermost first. `color` is a color group, 1 to 5, drawn in its dark shade, or its base
  // shade in a dark logo.
  rings: { x: number; y: number; color: number }[][];
}

export function fontsUrl({ head, body }: Skin["fonts"]): string {
  const weights = new Map<string, Set<number>>();
  for (const { family, weights: own } of [head, body]) {
    weights.set(family, new Set([...(weights.get(family) ?? []), ...own]));
  }
  const families = [...weights].map(([family, set]) => {
    const name = family.replaceAll(" ", "+");
    return set.size ? `${name}:wght@${[...set].sort((a, b) => a - b).join(";")}` : name;
  });
  return `https://fonts.googleapis.com/css2?${families.map((f) => `family=${f}`).join("&")}&display=swap`;
}

// The hue of a #rrggbb color in degrees, and its chroma: how far its strongest channel is from
// its weakest, 0 (gray) to 1.
function hueOf(color: string): { hue: number; chroma: number } {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const chroma = max - Math.min(r, g, b);
  let hue = 0;
  if (chroma) {
    if (max === r) hue = ((g - b) / chroma) % 6;
    else if (max === g) hue = (b - r) / chroma + 2;
    else hue = (r - g) / chroma + 4;
  }
  return { hue: (hue * 60 + 360) % 360, chroma };
}

// The color group that most reads as a hue, judged by its dark shade (the logo's dot color): of the
// groups within 30 degrees of it, the most colorful, so a skin's vivid blue beats its gray-blue;
// with none that close, the nearest. 1-based, as the --color-N variables are.
export function nearestGroup(skin: Skin, targetHue: number): number {
  const groups = skin.colors.map((group, i) => {
    const { hue, chroma } = hueOf(group.dark);
    const away = Math.abs(hue - targetHue);
    return { i: i + 1, chroma, distance: chroma ? Math.min(away, 360 - away) : 180 };
  });
  const close = groups.filter(({ distance }) => distance <= 30);
  const best = close.length
    ? close.reduce((a, b) => (b.chroma > a.chroma ? b : a))
    : groups.reduce((a, b) => (b.distance < a.distance ? b : a));
  return best.i;
}

// Heading sizes in rem, h1 to h3. The skin's heading look also applies to class="heading", for
// text that should look like a heading without being one in the page's outline.
export const HEADING_SIZES = [2.5, 1.75, 1.25];

// The hues the vision and mission icons are drawn in: the skin's bluest and reddest dot colors.
export const ICON_HUES = { vision: 215, mission: 5 };

export function skinCss(skin: Skin): string {
  const shadeSuffix = { dark: "-dark", base: "", light: "-light", lightest: "-lightest" };
  const groups = skin.colors.map((group, i) =>
    [
      `  /* Color ${i + 1}: ${group.name} */`,
      ...SHADES.map((shade) => `  --color-${i + 1}${shadeSuffix[shade]}: ${group[shade]};`),
    ].join("\n"),
  );
  const font = (family: string) => `"${family}", system-ui, sans-serif`;

  return `/* ${skin.name} (style guide ${skin.styleGuide.letter}) */

@import url("${fontsUrl(skin.fonts)}");

:root {
${groups.join("\n\n")}

  /* Grayscale */
${GRAYS.map((gray) => `  --${gray}: ${skin.grays[gray]};`).join("\n")}

  /* Icons: the skin's bluest and reddest dot colors, for the vision and mission icons */
  --vision-color: var(--color-${nearestGroup(skin, ICON_HUES.vision)}-dark);
  --mission-color: var(--color-${nearestGroup(skin, ICON_HUES.mission)}-dark);

  /* Type */
  --font-head: ${font(skin.fonts.head.family)};
  --font-body: ${font(skin.fonts.body.family)};

  /* Shape */
  --button-radius: ${skin.buttonRadius};
}

body {
  background: var(--white);
  color: var(--charcoal);
  font: 1.125rem/1.5 var(--font-body);
}

h1,
h2,
h3,
.heading {
  color: var(--ink);
  font-family: var(--font-head);
  font-weight: ${skin.headingWeight};
  letter-spacing: -0.02em;
  line-height: 1.1;
}

${HEADING_SIZES.map((rem, i) => `h${i + 1} {\n  font-size: ${rem}rem;\n}`).join("\n")}

a {
  color: var(--color-1-dark);
}

/* Buttons */
.button {
  display: inline-block;
  padding: 0.6em 1.2em;
  border: 2px solid var(--color-1-dark);
  border-radius: var(--button-radius);
  background: var(--color-1-dark);
  color: var(--white);
  font: 700 1rem/1.2 var(--font-body);
  text-decoration: none;
  cursor: pointer;
}

.button:hover {
  border-color: var(--ink);
  background: var(--ink);
}

.button.secondary {
  background: var(--white);
  color: var(--color-1-dark);
}

.button.secondary:hover {
  background: var(--color-1-lightest);
  border-color: var(--color-1-dark);
}

/* Site header: dark, with the dark logo. Dropdowns keep a white panel and dark text. */
.site-header {
  border-bottom: 1px solid var(--jet);
  background: var(--charcoal);
}
.menu summary,
.menu > ul > li > a {
  color: var(--white);
}
.menu ul ul a {
  color: var(--ink);
}
.menu > ul > li > a,
.menu summary {
  font-weight: 700;
}
.menu summary:hover,
.menu > ul > li > a:hover {
  color: var(--color-1-light);
}
.menu ul ul a:hover {
  color: var(--color-1-dark);
}
.menu ul ul {
  border: 1px solid var(--mist);
  background: var(--white);
}

/* Site footer: dark, like the header. */
.site-footer {
  border-top: 1px solid var(--jet);
  background: var(--charcoal);
  color: var(--white);
}
.site-footer a:not(.button) {
  color: var(--white);
}
.site-footer a:not(.button):hover {
  color: var(--color-1-light);
}
`;
}

export const LOGO_FILES = [
  "logo-large.svg",
  "logo-horizontal.svg",
  "favicon.svg",
  "logo-large-dark.svg",
  "logo-horizontal-dark.svg",
] as const;
export type LogoFile = (typeof LOGO_FILES)[number];

// SVG fills are written in uppercase hex, as the files these replaced were.
export const hex = (color: string) => color.toUpperCase();

// A dark logo sits on the skin's charcoal, so its dots take each group's lighter base shade and
// its words light grays: white for ink, and silver for graphite.
const DARK_BACKGROUND = "charcoal";
const DARK_WORD_GRAY = { ink: "white", graphite: "silver" } as const;
const DARK_PADDING = { large: 12, horizontal: 8 };

function dots(skin: Skin, mark: Mark, rings: Mark["rings"], shade: "dark" | "base" = "dark"): string[] {
  return rings.flat().map(({ x, y, color }) => {
    const group = skin.colors[color - 1];
    if (!group) throw new Error(`The mark names color group ${color}, which ${skin.name} doesn't have`);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${mark.radius}" fill="${hex(group[shade])}"/>`;
  });
}

export function logoSvg(file: LogoFile, skin: Skin, logo: Logo, mark: Mark): string {
  const open = (viewBox: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="Sortition USA">\n<title>Sortition USA</title>\n`;

  // The favicon is the innermost ring alone, at the scale the mark is drawn in.
  if (file === "favicon.svg") {
    return `${open("-44 -44 88 88")}\n${dots(skin, mark, mark.rings.slice(0, 1)).join("\n")}\n</svg>\n`;
  }

  const dark = file.endsWith("-dark.svg");
  const { width, height, transform, words, pad } = file.startsWith("logo-large")
    ? {
        width: 170,
        height: 202,
        transform: "translate(85 85) scale(0.5944)",
        words: logo.large.words,
        pad: DARK_PADDING.large,
      }
    : {
        width: logo.horizontal.width,
        height: 64,
        transform: `translate(32 32) scale(${logo.horizontal.markScale})`,
        words: logo.horizontal.words,
        pad: DARK_PADDING.horizontal,
      };
  const box = dark ? [-pad, -pad, width + 2 * pad, height + 2 * pad] : [0, 0, width, height];
  const background = dark
    ? `<rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" fill="${hex(skin.grays[DARK_BACKGROUND])}"/>\n`
    : "";
  const paths = words.map(
    ({ gray, d }) => `<path fill="${hex(skin.grays[dark ? DARK_WORD_GRAY[gray] : gray])}" d="${d}"/>`,
  );
  const circles = dots(skin, mark, mark.rings, dark ? "base" : "dark");
  return `${open(box.join(" "))}${background}<g transform="${transform}">\n${circles.join("\n")}</g>\n${paths.join("\n")}\n</svg>\n`;
}
