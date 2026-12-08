import { describe, expect, it } from "vitest";
import { SQUARESPACE } from "@sortitionusa/astro/organization/squarespace";
import { WEBSITE } from "@sortitionusa/astro/organization/bands";
import { toSquarespace } from "../../src/lib/squarespaceRedirect";
import { squarespaceCss, squarespaceJs } from "../../src/lib/squarespaceShop";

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
});

describe("the Squarespace page's bands", () => {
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
    expect(squarespaceJs).toContain(`${SQUARESPACE}/shop`);
  });

  it("start the stylesheet with the skin's fonts, as @import must come first", () => {
    expect(squarespaceCss.split("\n").find((line) => !line.startsWith("/*"))).toMatch(
      /^@import url\("https:\/\/fonts\.googleapis\.com\//,
    );
  });
});
