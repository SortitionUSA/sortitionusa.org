import { describe, expect, it } from "vitest";
import { SQUARESPACE } from "@sortitionusa/astro/organization/squarespace";
import { STORE } from "@sortitionusa/astro/organization/store";
import { WEBSITE } from "@sortitionusa/astro/organization/bands";
import { toShop, toSquarespace } from "../../src/lib/squarespaceRedirect";
import { squarespaceCss, squarespaceJs } from "../../src/lib/squarespacePages";

describe("the store's old addresses", () => {
  const redirect = async (path: string) => {
    const url = new URL(path, "https://sortitionusa.dev");
    const response = await toSquarespace({ url } as Parameters<typeof toSquarespace>[0]);
    return { status: response.status, location: response.headers.get("location") };
  };

  it.each(["/shop", "/store", "/store/p/white-glossy-mug", "/store?category=mugs"])(
    "%s goes to the same place on Squarespace",
    async (path) => {
      expect(await redirect(path)).toEqual({ status: 301, location: `${SQUARESPACE}${path}` });
    },
  );

  it("never leaves Squarespace's host", async () => {
    const { location } = await redirect("/store//elsewhere.example/x");
    expect(new URL(location!).origin).toBe(SQUARESPACE);
  });

  it.each(["/store-1", "/store-1/p/white-glossy-mug?x=1"])("%s goes to the shop", async (path) => {
    const url = new URL(path, "https://sortitionusa.dev");
    const response = await toShop({ url } as Parameters<typeof toShop>[0]);
    expect({ status: response.status, location: response.headers.get("location") }).toEqual({
      status: 302,
      location: STORE,
    });
  });
});

describe("the Squarespace pages' bands", () => {
  it("leave the website's origin for the page to fill in", () => {
    expect(squarespaceJs).toContain(JSON.stringify(WEBSITE));
    expect(squarespaceJs).toContain(`${WEBSITE}/about`);
  });

  it("offer no sign-in, which only the website's origin can tell", () => {
    expect(squarespaceJs).not.toMatch(/>Login</);
    expect(squarespaceJs).not.toMatch(/>Members</);
  });

  it("link to Squarespace's own cart and to the shop", () => {
    expect(squarespaceJs).toContain('href=\\"/cart\\"');
    expect(squarespaceJs).toContain(STORE);
  });

  it("restyle none of Squarespace's own parts until the script has run", () => {
    const rules = squarespaceCss
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .split("}")
      .map((rule) => rule.split("{")[0].trim())
      .filter(Boolean);
    for (const selectors of rules) {
      for (const selector of selectors.split(/,(?![^(]*\))/).map((one) => one.trim())) {
        expect(selector).toMatch(/^\.susa-/);
      }
    }
  });
});
