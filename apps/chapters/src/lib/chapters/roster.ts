import { personOf } from "../accounts/photos";
import type { UserRow } from "../db/types";

/**
 * A chapter's members as About shows them to whoever reads it (anyone, on a
 * public chapter): the portrait and public name of everyone who hasn't opted
 * out on /account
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
 * them, or "3 members" when nobody is shown to be beside. One is spelled out,
 * as the co-chairs' "and one other" is on the same page.
 */
export function hiddenMembersPhrase({ shown, hidden }: Roster): string {
  if (hidden === 0) return "";
  const count = hidden === 1 ? "one" : String(hidden);
  if (shown.length > 0) return `and ${count} more`;
  return hidden === 1 ? "one member" : `${count} members`;
}
