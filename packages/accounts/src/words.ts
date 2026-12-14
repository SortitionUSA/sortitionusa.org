/** Numbers as copy spells them: see docs/writing.md for the rest of the voice. */

const ONES = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

/**
 * A count in words, up to ninety-nine; from a hundred on, digits, which read
 * better than "one hundred and forty-two" in the middle of a sentence.
 */
export function numberInWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n >= 100) return String(n);
  if (n < 20) return ONES[n]!;
  const tens = TENS[Math.floor(n / 10)]!;
  return n % 10 === 0 ? tens : `${tens}-${ONES[n % 10]}`;
}

/** "one new member", "12 new members", "1,204 new members": a count and its noun, as copy says them. */
export function counted(n: number, one: string, many: string): string {
  return `${n < 100 ? numberInWords(n) : n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}
