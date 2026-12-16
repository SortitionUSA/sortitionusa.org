import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SQUARESPACE } from "@sortitionusa/astro/organization/squarespace";
import { oldPages } from "../../old-pages.mjs";

const pages = fileURLToPath(new URL("../../src/pages", import.meta.url));
const isPage = (path: string) =>
  [`${path}.astro`, `${path}/index.astro`].some((file) => existsSync(`${pages}${file}`));

const destinations = Object.entries(oldPages).map(([from, to]) => ({
  from,
  to: typeof to === "string" ? to : to.destination,
}));

describe("the old site's addresses", () => {
  it.each(destinations)("$from goes to a page that exists", ({ from, to }) => {
    if (to.startsWith("/")) expect(isPage(to.split("#")[0]!)).toBe(true);
    else expect(to).toBe(`${SQUARESPACE}${from}`);
  });

  it("are none of this site's own", () => {
    expect(Object.keys(oldPages).filter(isPage)).toEqual([]);
  });
});
