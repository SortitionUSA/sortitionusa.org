import { describe, expect, it } from "vitest";
import { STORE } from "@sortitionusa/astro/organization/store";
import { WEBSITE } from "@sortitionusa/astro/organization/bands";
import { toStore } from "../../src/lib/storeRedirect";
import { fourthwallCss, fourthwallJs, rgbChannels } from "../../src/lib/fourthwall";

describe("the store's old addresses", () => {
  const redirect = async (path: string) => {
    const url = new URL(path, "https://sortitionusa.dev");
    const response = await toStore({ url } as Parameters<typeof toStore>[0]);
    return { status: response.status, location: response.headers.get("location") };
  };

  it.each([
    "/shop",
    "/store",
    "/store/p/white-glossy-mug",
    "/store?category=mugs",
    "/store//elsewhere.example/x",
  ])("%s goes to the Fourthwall shop's front page", async (path) => {
    expect(await redirect(path)).toEqual({ status: 301, location: `${STORE}/` });
  });
});

describe("rgbChannels", () => {
  it("gives a hex color's channels as Fourthwall's -rgb properties take them", () => {
    expect(rgbChannels("#4a1d96")).toBe("74, 29, 150");
  });

  it("refuses any other color, rather than setting a property Fourthwall can't read", () => {
    expect(() => rgbChannels("rgb(0 0 0)")).toThrow();
    expect(() => rgbChannels("#fff")).toThrow();
  });
});

describe("the Fourthwall shop's bands and skin", () => {
  it("leave the website's origin for the page to fill in", () => {
    expect(fourthwallJs).toContain(JSON.stringify(WEBSITE));
    expect(fourthwallJs).toContain(`${WEBSITE}/about`);
  });

  it("offer no sign-in, which only the website's origin can tell", () => {
    expect(fourthwallJs).not.toMatch(/>Login</);
    expect(fourthwallJs).not.toMatch(/>Members</);
  });

  it("link to the shop's own cart and to the shop", () => {
    expect(fourthwallJs).toContain('href=\\"/cart\\"');
    expect(fourthwallJs).toContain(STORE);
  });

  it("set Fourthwall's theme properties above its own, on :root and each section", () => {
    expect(fourthwallCss).toMatch(
      /html:root,\nhtml \.fw-section:not\(#susa\) \{[^}]*--color-primary: #[0-9a-f]{6};/,
    );
    expect(fourthwallCss).toMatch(/--color-primary-rgb: \d+, \d+, \d+;/);
  });

  it("touch only Fourthwall's header, footer and page, its properties, and the bands", () => {
    const rules = fourthwallCss
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .split("}")
      .map((rule) => rule.split("{")[0]!.trim())
      .filter((selectors) => selectors && !selectors.startsWith("@") && !/^(from|to)$/.test(selectors));
    for (const selectors of rules) {
      for (const selector of selectors.split(/,(?![^(]*\))/).map((one) => one.trim())) {
        expect(selector).toMatch(
          /^(html:root$|html \.fw-section:not\(#susa\)$|#fw-section-(header|footer)$|body > \.page$|\.susa-)/,
        );
      }
    }
  });
});
