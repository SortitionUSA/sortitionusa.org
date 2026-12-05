import { personOf } from "../accounts/photos";
import { listChapterMembers } from "../db/roles";
import { can } from "../rbac/authorize";
import type { UserRoleRow, UserRow } from "../db/types";

/**
 * A chapter's members as its pages show them — a grid on About, a stack of
 * portraits on the home page — to whoever reads them (anyone, on a public
 * chapter): the portrait and public name of everyone who hasn't opted out on
 * /account (`users.show_on_about`), and how many have. Those are counted,
 * never named — "and three more", "+3" — so the roster stays honest about the chapter's
 * size without saying who chose not to be listed.
 *
 * Only what personOf gives is kept, never the row: the rows carry addresses.
 */
export interface Roster {
  shown: ReturnType<typeof personOf>[];
  hidden: number;
}

const NO_ROSTER: Roster = { shown: [], hidden: 0 };

/**
 * The roster for a reader with these roles: chapter.roster.view, which the
 * anonymous role holds, so everyone who may read the page — or nothing, for
 * a reader the table ever says otherwise about, without the query.
 */
export async function readRoster(db: D1Database, roles: UserRoleRow[], chapterId: string): Promise<Roster> {
  if (!can(roles, "chapter.roster.view", { chapterId })) return NO_ROSTER;
  return describeRoster(await listChapterMembers(db, chapterId));
}

export function describeRoster(members: UserRow[]): Roster {
  const listed = members.filter((member) => member.show_on_about === 1);
  return { shown: listed.map(personOf), hidden: members.length - listed.length };
}

/**
 * What follows the portraits for the members not shown, in the form's own
 * voice: a stack of them (the home page) is followed by "+3", terse
 * as the stack is; a list (About) ends in words, "and three more". With
 * nobody shown to follow, it is the count alone: "3 members", "Three
 * members".
 */
export function hiddenMembersPhrase({ shown, hidden }: Roster, form: "stack" | "list"): string {
  if (hidden === 0) return "";
  const noun = hidden === 1 ? "member" : "members";
  if (form === "stack") return shown.length > 0 ? `+${hidden}` : `${hidden} ${noun}`;
  const count = numberInWords(hidden);
  return shown.length > 0 ? `and ${count} more` : `${count[0]!.toUpperCase()}${count.slice(1)} ${noun}`;
}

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
