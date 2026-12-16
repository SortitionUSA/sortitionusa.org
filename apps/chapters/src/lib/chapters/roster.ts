import { personOf } from "@sortitionusa/accounts/accounts/photos";
import { UNNAMED_MEMBER_LABEL } from "@sortitionusa/accounts/accounts/profile";
import { shownToSelf, type Viewer } from "@sortitionusa/accounts/accounts/visibility";
import { listChapterChairs, listChapterMembers, type ShownPerson } from "@sortitionusa/accounts/db/roles";
import type { UserRow } from "@sortitionusa/accounts/db/types";

/**
 * A chapter's members as its page shows them: its chairs, in the order they became chairs, then
 * everyone else. Everyone is there, each as much as they let the reader see
 * (packages/accounts' accounts/visibility.ts): a Lotty Dot for a photo they don't show them, and
 * no name for a handle. `label` is what a screen reader says for each — their name, or that they
 * have none — since the portrait itself is hidden from it. `me`, the reader, sees their own
 * whatever they show others.
 *
 * The full list, with its roles, is the Members page's, for whoever holds chapter.roster.view.
 */
export type RosterPerson = ReturnType<typeof personOf> & { label: string };

export interface Roster {
  chairs: RosterPerson[];
  others: RosterPerson[];
}

export async function readRoster(
  db: D1Database,
  chapterId: string,
  viewer: Viewer,
  me: UserRow | null = null,
): Promise<Roster> {
  const [chairs, members] = await Promise.all([
    listChapterChairs(db, chapterId, viewer),
    listChapterMembers(db, chapterId, viewer),
  ]);
  return describeRoster(chairs, members, me);
}

export function describeRoster(
  chairs: readonly ShownPerson[],
  members: readonly ShownPerson[],
  me: UserRow | null = null,
): Roster {
  const chairIds = new Set(chairs.map((chair) => chair.id));
  const shown = (person: ShownPerson): RosterPerson => {
    const drawn = personOf(me?.id === person.id ? shownToSelf(person, me) : person);
    return { ...drawn, label: drawn.name ?? UNNAMED_MEMBER_LABEL };
  };
  return {
    chairs: chairs.map(shown),
    others: members.filter((member) => !chairIds.has(member.id)).map(shown),
  };
}
