/**
 * The initials an avatar shows for a name: the first letter of its first
 * word and of its last, or one letter for a one-word name. A word that
 * doesn't start with a letter or digit — "(she/her)", "—" — is skipped
 * rather than lending its punctuation, and a letter is a whole grapheme, so an accented or
 * combined character isn't cut in half. "" when nothing is left: the avatar
 * then shows its icon.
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
