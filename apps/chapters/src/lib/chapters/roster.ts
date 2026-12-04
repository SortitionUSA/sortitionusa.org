import { personOf } from "../accounts/photos";
import type { UserRow } from "../db/types";

/**
 * A chapter's members as About shows them to other members: the portrait and
 * public name of everyone who hasn't opted out on /account
 * (`users.show_on_about`), and how many have. Those are counted, never named
 * — "and 3 more" — so the roster stays honest about the chapter's size
 * without saying who chose not to be listed.
 *
 * Only what personOf gives is kept, never the row: the rows carry addresses.
 */
export interface Roster {
  shown: ReturnType<typeof personOf>[];
  hidden: number;
}

export function describeRoster(members: UserRow[]): Roster {
  const listed = members.filter((member) => member.show_on_about === 1);
  return { shown: listed.map(personOf), hidden: members.length - listed.length };
}

/**
 * The line after the portraits for the members not shown: "and 3 more" beside
 * them, or "3 members" when nobody is shown to be beside.
 */
export function hiddenMembersPhrase({ shown, hidden }: Roster): string {
  if (hidden === 0) return "";
  if (shown.length > 0) return `and ${hidden} more`;
  return hidden === 1 ? "1 member" : `${hidden} members`;
}
