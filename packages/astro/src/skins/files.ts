// Renders a skin's data (packages/skins) into the files a site links to. Pure, so
// tests can render a skin without a build.

// Every skin has five color groups, numbered from 1 as the --color-N variables are.
export const COLOR_GROUPS = [1, 2, 3, 4, 5] as const;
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

type Shade = (typeof SHADES)[number];
type Gray = (typeof GRAYS)[number];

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
  colors: ({ name: string } & Record<Shade, string>)[];
  grays: Record<Gray, string>;
}

// packages/skins/tokens.json: groups of values, nested at most one level further.
export type Tokens = Record<string, Record<string, string | Record<string, string>>>;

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

/*
 * What each part of a page is drawn in, the same for every skin. Components read these names
 * wherever one fits, so a skin restyles a page through its palette alone. The page is tinted
 * and its cards white, so a card separates from the ground on a 1px border. Hovering the
 * accent goes to ink, because a skin's lighter shades are too light to carry white text. The
 * chrome is the dark band a site's header and footer sit on. The alternate background is
 * the page's second ground, a step darker.
 */
export type Ref = Gray | [group: number, shade: Shade];
export const ROLES: Record<string, Ref> = {
  "--color-background": "snow",
  "--color-background-alt": "pearl",
  "--color-surface": "white",
  "--color-text": "charcoal",
  "--color-heading": "ink",
  "--color-text-muted": "graphite",
  "--color-border": "mist",
  "--color-border-strong": "silver",
  "--color-accent": [1, "dark"],
  "--color-accent-hover": "ink",
  "--color-accent-light": [1, "light"],
  "--color-accent-soft": [1, "lightest"],
  "--color-accent-contrast": "white",
  "--color-chrome": "charcoal",
  "--color-chrome-border": "jet",
  "--color-chrome-text": "white",
};

export const groupVariable = (group: number, shade: Shade) =>
  `--color-${group}${shade === "base" ? "" : `-${shade}`}`;

// A group's dark shade at the `opacity.faded` token, for a large fill of it that would
// otherwise be heavy: a state on the chapter map, say.
export const darkFadedVariable = (group: number) => `--color-${group}-dark-faded`;

const refVariable = (ref: Ref) => (typeof ref === "string" ? `--${ref}` : groupVariable(...ref));

export function refValue(skin: Skin, ref: Ref): string {
  if (typeof ref === "string") return skin.grays[ref];
  const [group, shade] = ref;
  const colors = skin.colors[group - 1];
  if (!colors) throw new Error(`${skin.name} has no color group ${group}`);
  return colors[shade];
}

// The roles drawn from color group 1, the accent, redrawn from another group: what a site
// overrides to give one page a different accent. Every such role moves together, so a page
// can't keep the default's wash under its own accent.
export function accentRoles(group: number): [name: string, ref: Ref][] {
  return Object.entries(ROLES).flatMap(([name, ref]) =>
    typeof ref === "string" || ref[0] !== 1 ? [] : [[name, [group, ref[1]]] as [string, Ref]],
  );
}

// accentRoles() as declarations for a `style` attribute, pointing at the skin's own
// variables so the accent follows whichever skin is showing.
export const accentStyle = (group: number): string =>
  accentRoles(group)
    .map(([name, ref]) => `${name}: var(${refVariable(ref)})`)
    .join("; ");

const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

// Each token's custom property is its path in kebab case, with a key of `default` dropped:
// fontSize.h1 is --font-size-h1, radius.default is --radius.
const tokenName = (path: string[]) =>
  `--${path
    .filter((key) => key !== "default")
    .map(kebab)
    .join("-")}`;

// tokens.json names its schema beside its groups.
export const tokensFrom = (data: Record<string, unknown>): Tokens =>
  Object.fromEntries(Object.entries(data).filter(([key]) => key !== "$schema")) as Tokens;

export function tokenVariables(tokens: Tokens): [name: string, value: string][] {
  return Object.entries(tokens).flatMap(([group, values]) =>
    Object.entries(values).flatMap(([key, value]) =>
      typeof value === "string"
        ? [[tokenName([group, key]), value] as [string, string]]
        : Object.entries(value).map(
            ([inner, leaf]) => [tokenName([group, key, inner]), leaf] as [string, string],
          ),
    ),
  );
}

const fontStack = (family: string) => `"${family}", system-ui, sans-serif`;

// What a skin sets besides its palette and roles.
const skinVariables = (skin: Skin): [name: string, value: string][] => [
  ["--font-head", fontStack(skin.fonts.head.family)],
  ["--font-body", fontStack(skin.fonts.body.family)],
  ["--heading-weight", String(skin.headingWeight)],
  ["--button-radius", skin.buttonRadius],
];

// Every custom property a skin defines besides its palette, as literal values, for HTML
// built as a string where a var() can't resolve: email, and pages outside Astro's pipeline.
// `accentGroup` gives the accent roles another color group, as accentStyle() does on a page.
export function literalTheme(skin: Skin, tokens: Tokens, accentGroup = 1): Record<string, string> {
  const roles = { ...ROLES, ...Object.fromEntries(accentRoles(accentGroup)) };
  const theme: Record<string, string> = Object.fromEntries([
    ...Object.entries(roles).map(([name, ref]): [string, string] => [name, refValue(skin, ref)]),
    ...tokenVariables(tokens),
    ...skinVariables(skin),
  ]);
  // A token may be written over a role, like the focus ring over the accent's wash.
  return Object.fromEntries(
    Object.entries(theme).map(([name, value]) => [
      name,
      value.replace(/var\((--[a-z0-9-]+)\)/g, (written, inner: string) => theme[inner] ?? written),
    ]),
  );
}

/** A lookup into literalTheme()'s values, which refuses a name the skin doesn't define. */
export const themeValue =
  (theme: Record<string, string>) =>
  (name: string): string => {
    const value = theme[name];
    if (value === undefined) throw new Error(`The skin defines no ${name}`);
    return value;
  };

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

// The hues the vision and mission icons are drawn in: the skin's bluest and reddest dot colors.
export const ICON_HUES = { vision: 215, mission: 5 };

const groupValues = (group: Skin["colors"][number], i: number): [name: string, value: string][] =>
  SHADES.map((shade) => [groupVariable(i + 1, shade), group[shade]]);

const grayValues = (skin: Skin): [name: string, value: string][] =>
  GRAYS.map((gray) => [`--${gray}`, skin.grays[gray]]);

const declarations = (entries: [string, string][]) =>
  entries.map(([name, value]) => `  ${name}: ${value};`).join("\n");

const iconVariables = (skin: Skin): [name: string, value: string][] => [
  ["--vision-color", `var(${groupVariable(nearestGroup(skin, ICON_HUES.vision), "dark")})`],
  ["--mission-color", `var(${groupVariable(nearestGroup(skin, ICON_HUES.mission), "dark")})`],
];

// Every custom property whose value differs between skins. The rest of a skin's stylesheet —
// the faded shades, roles and tokens — is written over these names, so setting these on <html>
// over another skin's stylesheet shows this skin: how the skin tester previews an edited one.
export const skinValues = (skin: Skin): [name: string, value: string][] => [
  ...skin.colors.flatMap(groupValues),
  ...grayValues(skin),
  ...iconVariables(skin),
  ...skinVariables(skin),
];

// Only custom properties: what an element looks like is written once, over these names,
// in ../styles/base.css and the components.
export function skinCss(skin: Skin, tokens: Tokens): string {
  const groups = skin.colors.map((group, i) =>
    [
      `  /* Color ${i + 1}: ${group.name} */`,
      declarations(groupValues(group, i)),
      `  ${darkFadedVariable(i + 1)}: color-mix(in srgb, var(${groupVariable(i + 1, "dark")}) var(--opacity-faded), transparent);`,
    ].join("\n"),
  );
  return `/* ${skin.name} (style guide ${skin.styleGuide.letter}) */

@import url("${fontsUrl(skin.fonts)}");

:root {
${groups.join("\n\n")}

  /* Grayscale */
${declarations(grayValues(skin))}

  /* Icons: the skin's bluest and reddest dot colors, for the vision and mission icons */
${declarations(iconVariables(skin))}

  /* Type and shape */
${declarations(skinVariables(skin))}

  /* Roles */
${declarations(Object.entries(ROLES).map(([name, ref]) => [name, `var(${refVariable(ref)})`]))}

  /* Tokens */
${declarations(tokenVariables(tokens))}
}
`;
}

export const LOGO_FILES = [
  "logo-large.svg",
  "logo-horizontal.svg",
  "favicon.svg",
  "logo-mark.svg",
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

const openSvg = (viewBox: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="Sortition USA">\n<title>Sortition USA</title>\n`;

// The favicon is the innermost ring alone, at the scale the mark is drawn in. It needs no words,
// so it is drawn without a skin's logo.json.
export const faviconSvg = (skin: Skin, mark: Mark): string =>
  `${openSvg("-44 -44 88 88")}\n${dots(skin, mark, mark.rings.slice(0, 1)).join("\n")}\n</svg>\n`;

export function logoSvg(file: LogoFile, skin: Skin, logo: Logo, mark: Mark): string {
  if (file === "favicon.svg") return faviconSvg(skin, mark);

  // The mark alone, every ring, framed to the outermost dots.
  if (file === "logo-mark.svg") {
    const reach = Math.ceil(Math.max(...mark.rings.flat().map(({ x, y }) => Math.hypot(x, y))) + mark.radius);
    return `${openSvg(`${-reach} ${-reach} ${2 * reach} ${2 * reach}`)}\n${dots(skin, mark, mark.rings).join("\n")}\n</svg>\n`;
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
  return `${openSvg(box.join(" "))}${background}<g transform="${transform}">\n${circles.join("\n")}</g>\n${paths.join("\n")}\n</svg>\n`;
}
