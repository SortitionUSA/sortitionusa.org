import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { skinCss, skins, tokens } from "@sortitionusa/astro/skins/index";

const sources = (dir: URL): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? sources(new URL(`${entry.name}/`, dir))
      : /\.(css|astro|ts|svg)$/.test(entry.name)
        ? [readFileSync(new URL(entry.name, dir), "utf8")]
        : [],
  );

const names = (text: string, pattern: RegExp) =>
  new Set([...text.matchAll(pattern)].map(([, name]) => name!));

/**
 * A variable the app reads and the skin doesn't define renders as nothing at
 * all, with no error anywhere — a renamed role would quietly uncolor every
 * component still using the old name. So every var() read here, and in the
 * shared base stylesheet, has to be defined by every skin or by the app itself —
 * a Lotty Dot's drawing sets its own color, so the SVGs are read too.
 */
describe("every skin defines every variable the chapter sites read", () => {
  const code = [
    ...sources(new URL("../../src/", import.meta.url)),
    ...sources(new URL("../../../../packages/astro/src/", import.meta.url)),
    ...sources(new URL("../../../../packages/accounts/src/", import.meta.url)),
  ].join("\n");
  // A read with a fallback, var(--x, …), is an optional hook and needs no definition.
  const read = names(code, /var\((--[a-z0-9-]+)\)/g);
  const ownVariables = names(code, /(--[a-z0-9-]+):/g);

  it("reads a plausible number of them", () => {
    // A broken pattern would pass by reading nothing.
    expect(read.size).toBeGreaterThan(30);
  });

  it.each(skins)("$slug", ({ skin }) => {
    const defined = names(skinCss(skin, tokens), /(--[a-z0-9-]+):/g);
    expect([...read].filter((name) => !defined.has(name) && !ownVariables.has(name))).toEqual([]);
  });
});
