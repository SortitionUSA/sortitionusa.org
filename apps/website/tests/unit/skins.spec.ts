import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ICON_HUES,
  LOGO_FILES,
  fontsUrl,
  literalTheme,
  logoSvg,
  nearestGroup,
  skinCss,
  skins as skinValues,
  tokenVariables,
  tokens,
  type Skin,
} from "../../../../packages/astro/src/skins/index";
import { logoOf, mark } from "../../../../packages/astro/src/skins/logos";

// Every skin with its logo, which logoOf() refuses to leave out.
const skins = skinValues.map(({ slug, skin }) => ({ slug, skin, logo: logoOf(slug) }));

const packageDir = new URL("../../../../packages/skins/", import.meta.url);

const sources = (dir: URL): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? sources(new URL(`${entry.name}/`, dir))
      : /\.(css|astro|ts|svg)$/.test(entry.name)
        ? [readFileSync(new URL(entry.name, dir), "utf8")]
        : [],
  );

describe("the skins in packages/skins", () => {
  it("are every skin.json there", () => {
    const folders = readdirSync(packageDir).filter((name) =>
      existsSync(new URL(`${name}/skin.json`, packageDir)),
    );
    expect(skins.map(({ slug }) => slug).sort()).toEqual(folders.sort());
  });

  it("are listed in style guide order, one skin per letter", () => {
    const letters = skins.map(({ skin }) => skin.styleGuide.letter);
    expect(letters).toEqual([...new Set(letters)].sort());
  });

  // A variable the site reads and a skin doesn't define renders as nothing at
  // all, with no error anywhere, so this is what keeps every skin complete.
  it.each(skins)("$slug defines every variable the site reads", ({ skin }) => {
    const code = [
      ...sources(new URL("../../src/", import.meta.url)),
      ...sources(new URL("../../../../packages/astro/src/", import.meta.url)),
    ].join("\n");
    const ownVariables = new Set([...code.matchAll(/(--[a-z0-9-]+):/g)].map(([, name]) => name));
    const read = new Set([...code.matchAll(/var\((--[a-z0-9-]+)\)/g)].map(([, name]) => name));
    // Portrait.astro (packages/astro) and the chapter map pick a group by number.
    for (const n of [1, 2, 3, 4, 5]) read.add(`--color-${n}-dark`).add(`--color-${n}-dark-faded`);

    const defined = new Set([...skinCss(skin, tokens).matchAll(/(--[a-z0-9-]+):/g)].map(([, name]) => name));
    const missing = [...read].filter((name) => !defined.has(name) && !ownVariables.has(name));
    expect(missing).toEqual([]);
  });
});

describe("the tokens", () => {
  const defined = (css: string) => new Set([...css.matchAll(/(--[a-z0-9-]+):/g)].map(([, name]) => name));

  it("are named by their path, with default dropped", () => {
    const names = tokenVariables(tokens).map(([name]) => name);
    expect(names).toEqual(
      expect.arrayContaining(["--space-1", "--font-size-h1", "--radius", "--color-error-text"]),
    );
  });

  it.each(skins)("are in $slug's stylesheet, and as literals for string-built HTML", ({ skin }) => {
    const theme = literalTheme(skin, tokens);
    expect([...defined(skinCss(skin, tokens))]).toEqual(expect.arrayContaining(Object.keys(theme)));
    // A var() in a literal would reach an email as the text "var(--…)".
    expect(Object.values(theme).filter((value) => value.includes("var("))).toEqual([]);
  });
});

describe("rendering a skin", () => {
  const [first] = skins;
  const { skin, logo } = first!;

  it("asks Google Fonts once for a family used for both headings and text", () => {
    const fonts: Skin["fonts"] = {
      head: { family: "Roboto", weights: [700] },
      body: { family: "Roboto", weights: [400, 700] },
    };
    expect(fontsUrl(fonts)).toBe("https://fonts.googleapis.com/css2?family=Roboto:wght@400;700&display=swap");
  });

  it("asks for no weight of a family that comes in one", () => {
    const fonts: Skin["fonts"] = {
      head: { family: "Bricolage Grotesque", weights: [] },
      body: { family: "Inter", weights: [400] },
    };
    expect(fontsUrl(fonts)).toBe(
      "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque&family=Inter:wght@400&display=swap",
    );
  });

  it.each(skins)("draws $slug's logos in its own colors and no others", ({ skin, logo }) => {
    const upper = (colors: string[]) => new Set(colors.map((c) => c.toUpperCase()));
    const light = upper([...skin.colors.map(({ dark }) => dark), skin.grays.ink, skin.grays.graphite]);
    const dark = upper([
      ...skin.colors.map(({ base }) => base),
      skin.grays.white,
      skin.grays.silver,
      skin.grays.charcoal,
    ]);
    for (const file of LOGO_FILES) {
      const palette = file.endsWith("-dark.svg") ? dark : light;
      const fills = [...logoSvg(file, skin, logo, mark).matchAll(/fill="([^"]+)"/g)].map(([, fill]) => fill);
      expect(fills.length).toBeGreaterThan(0);
      expect(fills.filter((fill) => !palette.has(fill!))).toEqual([]);
    }
  });

  it("puts a dark logo on charcoal, with base-shade dots and light words", () => {
    const svg = logoSvg("logo-large-dark.svg", skin, logo, mark);
    expect(svg).toContain(
      `<rect x="-12" y="-12" width="194" height="226" fill="${skin.grays.charcoal.toUpperCase()}"/>`,
    );
    expect(svg).toContain(`fill="${skin.colors[0]!.base.toUpperCase()}"`);
    expect(svg).not.toContain(`fill="${skin.colors[0]!.dark.toUpperCase()}"`);
    expect(svg).toContain(`fill="${skin.grays.white.toUpperCase()}"`);
    expect(svg).toContain(`fill="${skin.grays.silver.toUpperCase()}"`);
    expect(svg).not.toContain(`fill="${skin.grays.ink.toUpperCase()}"`);
  });

  it("makes the favicon of the innermost ring alone", () => {
    const circles = logoSvg("favicon.svg", skin, logo, mark).match(/<circle /g) ?? [];
    expect(circles).toHaveLength(mark.rings[0]!.length);
    expect(logoSvg("logo-large.svg", skin, logo, mark).match(/<circle /g)).toHaveLength(
      mark.rings.flat().length,
    );
  });

  it("refuses a mark that names a color group the skin doesn't have", () => {
    const broken = { ...mark, rings: [[{ x: 0, y: 0, color: 6 }]] };
    expect(() => logoSvg("favicon.svg", skin, logo, broken)).toThrow(/color group 6/);
  });
});

describe("the vision and mission icon colors", () => {
  const picked = (hue: number) =>
    Object.fromEntries(skins.map(({ slug, skin }) => [slug, skin.colors[nearestGroup(skin, hue) - 1]!.name]));

  it("are each skin's bluest dot color for vision", () => {
    expect(picked(ICON_HUES.vision)).toEqual({
      "canva-mousse": "Blue",
      "homebound-word": "Blue",
      "leggo-my-logo": "Blue",
      "mushroom-forest": "Blue",
      "prince-and-friends": "Teal",
      "sortition-green": "Teal",
    });
  });

  it("are each skin's reddest dot color for mission", () => {
    expect(picked(ICON_HUES.mission)).toEqual({
      "canva-mousse": "Orange",
      "homebound-word": "Orange",
      "leggo-my-logo": "Red",
      "mushroom-forest": "Coral",
      "prince-and-friends": "Coral",
      "sortition-green": "Clay",
    });
  });
});
