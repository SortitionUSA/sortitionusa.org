import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isExternalHref, newTab, OWN_APEXES } from "@sortitionusa/astro/links";

describe("a link leaves our sites only for another apex", () => {
  it.each([
    "https://www.ietf.org/about/groups/nomcom/",
    "http://example.com",
    "HTTPS://EXAMPLE.COM/",
    // A lookalike that merely starts with one of our names is someone else's.
    "https://sortitionusa.org.example.com/",
    "https://notsortitionusa.org/",
  ])("opens %s in a new tab", (href) => {
    expect(isExternalHref(href)).toBe(true);
  });

  it.each([
    "/code-of-conduct",
    "#resources",
    "?page=2",
    "mailto:board@sortitionusa.org",
    "webcal://example.com/calendar.ics",
    "https://sortitionusa.org/about",
    "https://www.sortitionusa.org/",
    "https://ny.sortitionusa.org/events",
    "https://accounts.sortition.us/login",
    "https://wiki.sortitionusa.dev/",
    "https://branch.sortitionusa-previews.dev/",
    "http://localhost:4321/",
    "http://ny.localhost:4321/",
    "https://",
  ])("keeps %s in the same tab", (href) => {
    expect(isExternalHref(href)).toBe(false);
  });
});

describe("a link opening in a new tab", () => {
  it("severs the opener", () => {
    expect(newTab()).toEqual({ target: "_blank", rel: "noreferrer" });
  });

  it("keeps a rel of its own beside it", () => {
    expect(newTab("me")).toEqual({ target: "_blank", rel: "me noreferrer" });
  });
});

describe("our sites", () => {
  it.each(["chapters", "website"])("include every root domain %s is deployed on", (app) => {
    const config = readFileSync(new URL(`../../../${app}/wrangler.jsonc`, import.meta.url), "utf8");
    const roots = [...config.matchAll(/"ROOT_DOMAIN":\s*"([^"]+)"/g)].map(([, root]) => root!);
    expect(roots.length).toBeGreaterThan(0);
    for (const root of roots) expect(isExternalHref(`https://${root}/`), root).toBe(false);
  });
});

describe("the external-link arrow", () => {
  it("is left off the sites a link stays within", () => {
    // base.css matches our sites as selectors, which can't import the list.
    const css = readFileSync(
      new URL("../../../../packages/astro/src/styles/base.css", import.meta.url),
      "utf8",
    );
    const rule = css.match(/a\[href\^="http"\]:not\(([^)]*)\)::after/);
    expect(rule).not.toBeNull();
    const exempt = [...rule![1]!.matchAll(/\[href(\^|\*)="([^"]+)"\]/g)].map(
      ([, op, value]) => `${op}${value}`,
    );
    const expected = OWN_APEXES.flatMap((apex) => [
      apex === "localhost" ? `^http://${apex}` : `^https://${apex}`,
      `*.${apex}`,
    ]);
    expect(exempt.sort()).toEqual(expected.sort());
  });
});
