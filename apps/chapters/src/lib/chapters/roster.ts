import { personOf } from "@sortitionusa/accounts/accounts/photos";
import { countChapterMembers, listChapterMembers } from "@sortitionusa/accounts/db/roles";
import { can } from "@sortitionusa/accounts/rbac/authorize";
import { UNNAMED_MEMBER_LABEL } from "@sortitionusa/accounts/accounts/profile";
import { numberInWords } from "@sortitionusa/accounts/words";
import type { UserRoleRow, UserRow } from "@sortitionusa/accounts/db/types";

/**
 * A chapter's members as its page shows them, a stack of portraits, to
 * whoever may see its roster: the portrait and public name of everyone who hasn't opted out on
 * /account (`users.show_on_about`), and how many have. Those are counted,
 * never named — "and three more", "+3" — so the roster stays honest about
 * the chapter's size without saying who chose not to be listed.
 *
 * Only what personOf gives is kept, and the account's id, never the row: the
 * rows carry addresses. `label` is what a screen reader says for each — their
 * name, or that they have none — since the portrait itself is hidden from it.
 */
export interface Roster {
  shown: (ReturnType<typeof personOf> & { id: string; label: string })[];
  hidden: number;
}

/**
 * The roster for a reader with these roles. One who may see it
 * (chapter.roster.view: the chapter's own people) gets the faces; anyone else
 * only how many there are, all of them counted and none shown, without
 * reading a row.
 */
export async function readRoster(db: D1Database, roles: UserRoleRow[], chapterId: string): Promise<Roster> {
  if (!can(roles, "chapter.roster.view", { chapterId })) {
    return { shown: [], hidden: await countChapterMembers(db, chapterId) };
  }
  return describeRoster(await listChapterMembers(db, chapterId));
}

/**
 * The roster less the members a page has already named — its co-chairs, named
 * before "and 2 more" — whether it showed them or only counted them.
 */
export function rosterBeyond(roster: Roster, named: ReadonlySet<string>): Roster {
  const shown = roster.shown.filter((member) => !named.has(member.id));
  const left = Math.max(0, rosterSize(roster) - named.size);
  return { shown, hidden: Math.max(0, left - shown.length) };
}

/** How many members a roster stands for, shown or not. */
export function rosterSize({ shown, hidden }: Roster): number {
  return shown.length + hidden;
}

export function describeRoster(members: UserRow[]): Roster {
  const listed = members.filter((member) => member.show_on_about === 1);
  const shown = listed.map((member) => {
    const person = personOf(member);
    return { ...person, id: member.id, label: person.name ?? UNNAMED_MEMBER_LABEL };
  });
  return { shown, hidden: members.length - listed.length };
}

/** Whether there is anyone to show or count — whether a page has a members section at all. */
export function hasMembers({ shown, hidden }: Roster): boolean {
  return shown.length > 0 || hidden > 0;
}

/**
 * What follows the portraits for the members not shown, in the form's own
 * voice: the stack on the chapter's page ends in a portrait reading "+3",
 * terse as the stack is; what a screen reader hears of it (`list`) ends in
 * words, "and three more". With nobody shown to follow, it is the count alone:
 * "3", or "Three members".
 */
export function hiddenMembersPhrase({ shown, hidden }: Roster, form: "stack" | "list"): string {
  if (hidden === 0) return "";
  const noun = hidden === 1 ? "member" : "members";
  // Beside its "Members:" label, a stack with nobody in it is the number alone.
  if (form === "stack") return shown.length > 0 ? `+${hidden}` : String(hidden);
  const count = numberInWords(hidden);
  return shown.length > 0 ? `and ${count} more` : `${count[0]!.toUpperCase()}${count.slice(1)} ${noun}`;
}
