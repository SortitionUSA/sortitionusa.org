import { groupVariable } from "../skins/files.ts";

/**
 * The color of the index-th of a series of dots, cycling through the skin's
 * five color groups, as the logo's dots do. By default in the dark shades,
 * which white sits on: chapters' palette test holds each group's dark shade to
 * 4.5:1 under white text, since a chapter's accent is one. `main` gives the
 * main shades instead, as the Lotty Dot drawings fill their dots. As data, for
 * the wiki (apps/wiki, scripts/site-skin.mjs), which takes the value from the
 * skin; a page uses dotColor().
 */
export const dotRef = (index: number, shade: "dark" | "main" = "dark"): [number, "dark" | "base"] => [
  (index % 5) + 1,
  shade === "dark" ? "dark" : "base",
];

/** dotRef() as a --dot style, pointing at the skin's variable. */
export const dotColor = (index: number, shade: "dark" | "main" = "dark") =>
  `--dot: var(${groupVariable(...dotRef(index, shade))})`;

/**
 * Which dot a name gets when nothing says which, so a person's dot is the same
 * color everywhere they're named: the sum of its code points, cycled through
 * the five groups.
 */
export function dotIndexOf(name: string): number {
  let sum = 0;
  for (const char of name) sum += char.codePointAt(0)!;
  return sum % 5;
}

/**
 * The initials a portrait shows for a name: the first letter of its first
 * word and of its last, or one letter for a one-word name. A word that
 * doesn't start with a letter or digit — "(she/her)", "—" — is skipped
 * rather than lending its punctuation, and a letter is a whole grapheme, so an accented or
 * combined character isn't cut in half. "" when nothing is left: the portrait
 * then shows its figure.
 */
export function initialsOf(name: string): string {
  const firsts = name
    .trim()
    .split(/\s+/)
    .map(firstLetter)
    .filter((letter) => letter !== "");
  if (firsts.length === 0) return "";
  const letters = firsts.length === 1 ? firsts : [firsts[0], firsts[firsts.length - 1]];
  return letters.join("").toLocaleUpperCase();
}

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function firstLetter(word: string): string {
  const first = segmenter.segment(word)[Symbol.iterator]().next().value?.segment ?? "";
  return /^[\p{L}\p{N}]/u.test(first) ? first : "";
}
