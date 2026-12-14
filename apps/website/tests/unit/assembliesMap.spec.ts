import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assemblyHref, distinctMapGroups, type Rgb } from "../../src/lib/assembliesMap";

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;
const SKINS = new URL("../../../../packages/skins/", import.meta.url);
const skinGroups = (slug: string) => {
  const { colors } = JSON.parse(readFileSync(new URL(`${slug}/skin.json`, SKINS), "utf8")) as {
    colors: { dark: string; base: string }[];
  };
  return Object.fromEntries(colors.map((c, i) => [i + 1, { dark: rgb(c.dark), base: rgb(c.base) }]));
};

describe("assemblyHref", () => {
  it("links to the event on the assemblies page", () => {
    expect(assemblyHref("new51-bf8f4a10017f")).toBe("/assemblies#dwp=1&event=new51-bf8f4a10017f");
  });
});

describe("distinctMapGroups", () => {
  const slugs = readdirSync(SKINS, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== "node_modules" && entry.name !== "tests")
    .map((entry) => entry.name);

  it.each(slugs)("gives %s three different groups, none of them the primary", (slug) => {
    const groups = distinctMapGroups(skinGroups(slug));
    const picked = [groups.local, groups.standing, groups.wider];
    expect(new Set(picked).size).toBe(3);
    expect(picked).not.toContain(1);
  });

  it("keeps Mushroom forest's coral and amber apart", () => {
    // Coral (group 3) and amber (group 2) dots were hard to tell apart.
    const { local, standing, wider } = distinctMapGroups(skinGroups("mushroom-forest"));
    const dots = [local, wider];
    expect(dots.includes(2) && dots.includes(3)).toBe(false);
    expect(standing).toBeGreaterThan(1);
  });
});
