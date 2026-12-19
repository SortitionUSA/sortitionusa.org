import { describe, expect, it } from "vitest";
import { fitWithin } from "@sortitionusa/astro/components/photoResize.client";

describe("fitWithin", () => {
  it.each([
    [4032, 3024, { width: 512, height: 384 }],
    [3024, 4032, { width: 384, height: 512 }],
    [1000, 1000, { width: 512, height: 512 }],
    [512, 300, { width: 512, height: 300 }],
    [200, 100, { width: 200, height: 100 }],
    [10000, 3, { width: 512, height: 1 }],
  ])("fits %i×%i within 512 as %j, never enlarging", (width, height, fitted) => {
    expect(fitWithin(width, height, 512)).toEqual(fitted);
  });
});
