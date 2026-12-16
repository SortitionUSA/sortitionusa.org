import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_CROP,
  PHOTO_EDGE,
  gravityOf,
  portraitSrc,
  stackOf,
} from "@sortitionusa/astro/components/portrait";

describe("gravityOf", () => {
  it.each([
    ["center top", "0.5x0"],
    ["top center", "0.5x0"],
    ["top", "0.5x0"],
    ["left", "0x0.5"],
    ["center", "0.5x0.5"],
    ["right bottom", "1x1"],
    ["bottom left", "0x1"],
    ["center 20%", "0.5x0.2"],
    ["30% 75%", "0.3x0.75"],
    ["  25%  ", "0.25x0.5"],
  ])("reads %j as %j", (position, gravity) => {
    expect(gravityOf(position)).toBe(gravity);
  });

  it.each(["", "10px 20px", "left right", "top bottom", "left top center", "middle"])(
    "gives null for %j",
    (position) => {
      expect(gravityOf(position)).toBeNull();
    },
  );
});

describe("portraitSrc", () => {
  it("crops a photo square at its crop, at its size", () => {
    expect(portraitSrc("/photos/users/a.jpg", "small", "center top")).toBe(
      `/cdn-cgi/image/width=${PHOTO_EDGE.small},height=${PHOTO_EDGE.small},fit=cover,gravity=0.5x0,format=auto,onerror=redirect/photos/users/a.jpg`,
    );
  });

  it("crops to the default without a crop, or with one it can't read", () => {
    const fallback = portraitSrc("/people/a.jpg", "large");
    expect(fallback).toContain(`gravity=${gravityOf(DEFAULT_CROP)},`);
    expect(portraitSrc("/people/a.jpg", "large", "10px 5px")).toBe(fallback);
  });

  it("crops by default as Portrait's styles do", () => {
    const portrait = readFileSync(
      new URL("../../../../packages/astro/src/components/Portrait.astro", import.meta.url),
      "utf8",
    );
    expect(portrait).toContain(`object-position: ${DEFAULT_CROP};`);
  });
});

describe("stackOf", () => {
  const dot = { name: null, photo: null };
  const hidden = { name: "Hana Hidden", photo: null, silhouette: true };
  const initials = { name: "Ina Initials", photo: null };
  const photo = { name: "Pat Photo", photo: "/photos/users/pat.jpg" };
  const unnamedPhoto = { name: null, photo: "/photos/users/someone.jpg" };

  it("puts photos first, then initials, then Lotty Dots, each in the order given", () => {
    expect(stackOf([dot, hidden, initials, unnamedPhoto, photo])).toEqual({
      drawn: [unnamedPhoto, photo, initials, dot, hidden],
      more: 0,
    });
  });

  it("draws ten and counts the rest", () => {
    expect(stackOf(Array(10).fill(dot)).more).toBe(0);
    const { drawn, more } = stackOf([...Array(11).fill(dot), photo]);
    expect([drawn.length, drawn[0], more]).toEqual([10, photo, 2]);
  });
});
