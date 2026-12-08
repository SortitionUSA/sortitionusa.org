import { personOf } from "@sortitionusa/accounts/accounts/photos";
import { listChapterMembers } from "@sortitionusa/accounts/db/roles";
import { can } from "@sortitionusa/accounts/rbac/authorize";
import { UNNAMED_MEMBER_LABEL } from "@sortitionusa/accounts/accounts/profile";
import { numberInWords } from "@sortitionusa/accounts/words";
import type { UserRoleRow, UserRow } from "@sortitionusa/accounts/db/types";

/**
 * A chapter's members as its pages show them — a grid on About, a stack of
 * portraits on the home page — to whoever reads them (anyone, on a public
 * chapter): the portrait and public name of everyone who hasn't opted out on
 * /account (`users.show_on_about`), and how many have. Those are counted,
 * never named — "and three more", "+3" — so the roster stays honest about
 * the chapter's size without saying who chose not to be listed.
 *
 * Only what personOf gives is kept, never the row: the rows carry addresses.
 * `label` is what a screen reader says for each — their name, or that they
 * have none — since the portrait itself is hidden from it.
 */
export interface Roster {
  shown: (ReturnType<typeof personOf> & { label: string })[];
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
  const shown = listed.map((member) => {
    const person = personOf(member);
    return { ...person, label: person.name ?? UNNAMED_MEMBER_LABEL };
  });
  return { shown, hidden: members.length - listed.length };
}

/** Whether there is anyone to show or count — whether a page has a members section at all. */
export function hasMembers({ shown, hidden }: Roster): boolean {
  return shown.length > 0 || hidden > 0;
}

/**
 * What follows the portraits for the members not shown, in the form's own
 * voice: a stack of them (the home page) ends in a portrait reading "+3",
 * terse as the stack is; a list (About) ends in words, "and three more". With
 * nobody shown to follow, it is the count alone: "3" beside the home page's
 * "Members:" label, "Three members" under About's heading.
 */
export function hiddenMembersPhrase({ shown, hidden }: Roster, form: "stack" | "list"): string {
  if (hidden === 0) return "";
  const noun = hidden === 1 ? "member" : "members";
  // Beside its "Members:" label, a stack with nobody in it is the number alone.
  if (form === "stack") return shown.length > 0 ? `+${hidden}` : String(hidden);
  const count = numberInWords(hidden);
  return shown.length > 0 ? `and ${count} more` : `${count[0]!.toUpperCase()}${count.slice(1)} ${noun}`;
}
