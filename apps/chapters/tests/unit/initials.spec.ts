import { describe, expect, it } from "vitest";
import { initialsOf } from "@sortitionusa/astro/components/portrait";

describe("initialsOf", () => {
  it.each([
    ["Dana Ruiz", "DR"],
    ["dana", "D"],
    ["Mary Ann de la Cruz", "MC"],
    ["  Dana   Ruiz  ", "DR"],
    ["Dana Ruiz (she/her)", "DR"],
    ["Émile Zola", "ÉZ"],
    ["李 小龙", "李小"],
    ["Room 101", "R1"],
  ])("gives %j as %j", (name, expected) => {
    expect(initialsOf(name)).toBe(expected);
  });

  it("keeps a combined character whole", () => {
    // "E" followed by a combining acute accent: one grapheme, two code points.
    expect(initialsOf("Émile")).toBe("É");
  });

  it.each(["", "   ", "—", "(?)"])("gives nothing for %j, so the portrait shows its figure", (name) => {
    expect(initialsOf(name)).toBe("");
  });
});
