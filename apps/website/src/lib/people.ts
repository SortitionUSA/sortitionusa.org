import { seenBy, type Viewer } from "@sortitionusa/accounts/accounts/visibility";
import { listBoard, listLeadership } from "@sortitionusa/accounts/db/leadership";
import { accountPhotoUrl, personOf } from "./peopleMedia";
import { paragraphsOf } from "./paragraphs";

// The about page's people, read on request, so a title given, or a bio saved or no longer shown to
// everyone, shows at once: its advisors, from the `people` table, and its leaders, who are accounts
// (packages/accounts' db/leadership.ts). The governance page's board are accounts too.

export interface Person {
  /** Null for someone who shows the reader no name. */
  name: string | null;
  /** What they are to Sortition USA, each as it is shown. */
  roles: string[];
  photo: string | null;
  /** Whether a Lotty Dot stands in for a photo the reader may not see. */
  silhouette?: boolean;
  crop: string | null;
  bio: string[];
}

export interface PersonRow {
  name: string;
  role: string | null;
  photo: string | null;
  photo_position: string | null;
  bio: string;
}

export function personFromRow(row: PersonRow): Person {
  return {
    name: row.name,
    roles: row.role ? [row.role] : [],
    photo: row.photo && `/people/${row.photo}`,
    crop: row.photo_position,
    bio: paragraphsOf(row.bio),
  };
}

// A linked account's own bio, written on /account, takes the place of the one stored here, if they
// show it to everyone.
const QUERY = `SELECT people.name, people.role, people.photo, people.photo_position,
  COALESCE(CASE WHEN ${seenBy("visitor", "bio_visibility")} THEN NULLIF(TRIM(users.bio), '') END, people.bio) AS bio
  FROM people LEFT JOIN users ON users.id = people.user_id
  WHERE people.section = 'advisor'
  ORDER BY people.position`;

export async function getAdvisors(read: (sql: string) => Promise<PersonRow[]>): Promise<Person[]> {
  return (await read(QUERY)).map(personFromRow);
}

export async function getLeaders(db: D1Database): Promise<Person[]> {
  return (await listLeadership(db)).map((leader) => ({
    name: leader.name,
    roles: leader.leads,
    photo: accountPhotoUrl(leader.photo_key),
    crop: null,
    bio: paragraphsOf(leader.bio),
  }));
}

export async function getBoard(db: D1Database, viewer: Viewer): Promise<Person[]> {
  return (await listBoard(db, viewer)).map((member) => ({
    ...personOf(member),
    roles: member.leads,
    crop: null,
    bio: paragraphsOf(member.bio),
  }));
}
