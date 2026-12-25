import { seenBy, visiblePerson, type Viewer, type VisiblePerson } from "../accounts/visibility";
import type { UserRow } from "./types";
import { LINKED_PERSON } from "./users";

/**
 * The main website's leadership page, made from accounts. Someone is on it when they
 *
 *  - hold a title (./titles.ts), lead a team, or chair an active chapter: leadershipOf;
 *  - have a photo, a handle and a bio to show there: missingForLeadership; and
 *  - chose to be, on /account (users.show_on_leadership), which shows all three there to
 *    anyone, whoever they let see each elsewhere (../accounts/visibility.ts), and so is offered
 *    only to someone who shows each publicly already: offeredLeadership.
 */

/**
 * Everything someone leads, each with where it falls on the page: titles, then teams, then
 * chapters. One of two leads is a co-lead, whether or not the other is on the page.
 */
const LED = `
  SELECT user_titles.user_id AS user_id, titles.name AS name, titles.position AS place
  FROM user_titles JOIN titles ON titles.id = user_titles.title_id
  UNION ALL
  SELECT user_team_roles.user_id,
         teams.name || CASE WHEN (SELECT COUNT(*) FROM user_team_roles held
                                  WHERE held.role_id = team_roles.id AND held.assigned_at IS NOT NULL) > 1
                            THEN ' Team Co-Lead' ELSE ' Team Lead' END, 1000
  FROM user_team_roles
  JOIN team_roles ON team_roles.id = user_team_roles.role_id AND team_roles.is_lead = 1
  JOIN teams ON teams.id = team_roles.team_id
  WHERE user_team_roles.assigned_at IS NOT NULL
  UNION ALL
  SELECT user_roles.user_id, chapters.display_name || ' Chair', 2000
  FROM user_roles
  JOIN chapters ON chapters.id = user_roles.chapter_id
    AND chapters.status = 'active' AND chapters.published = 1
  WHERE user_roles.role = 'chair'`;

/** What someone leads, as the leadership page says it; empty for someone with no place there. */
export async function leadershipOf(db: D1Database, userId: string): Promise<string[]> {
  const { results } = await db
    .prepare(`SELECT name FROM (${LED}) WHERE user_id = ? ORDER BY place, name`)
    .bind(userId)
    .all<{ name: string }>();
  return results.map((row) => row.name);
}

/** What an account still needs before the leadership page can show it. */
export function missingForLeadership(
  user: Pick<UserRow, "photo_key" | "display_name" | "bio">,
): ("photo" | "handle" | "bio")[] {
  return [
    ...(user.photo_key ? [] : (["photo"] as const)),
    ...(user.display_name.trim() ? [] : (["handle"] as const)),
    ...(user.bio.trim() ? [] : (["bio"] as const)),
  ];
}

/**
 * Whether /account offers the leadership page to someone who shows their photo, handle and bio
 * as these say, in any order: only when all three are public. Plain strings, for a form's.
 */
export function offeredLeadership(shown: readonly string[]): boolean {
  return shown.every((each) => each === "public");
}

/** Someone on the leadership page. */
export interface Leader {
  name: string;
  photo_key: string;
  bio: string;
  /** What they lead, in the page's order. */
  leads: string[];
}

/**
 * The leadership page's people, by the first thing each leads and then by name. CROSS JOIN keeps
 * SQLite to the order written, from the few who lead something; left to itself it starts from
 * every national member.
 */
export async function listLeadership(db: D1Database): Promise<Leader[]> {
  const { results } = await db
    .prepare(
      `SELECT trim(users.display_name) AS name, users.photo_key AS photo_key, users.bio AS bio,
              json_group_array(led.name ORDER BY led.place, led.name) AS leads
       FROM (${LED}) AS led
       CROSS JOIN users ON users.id = led.user_id
       CROSS JOIN user_roles national ON national.user_id = users.id
         AND national.chapter_id IS NULL AND national.role = 'member'
       WHERE users.show_on_leadership = 1 AND users.photo_key IS NOT NULL
         AND trim(users.display_name) <> '' AND trim(users.bio) <> ''
       GROUP BY users.id
       ORDER BY MIN(led.place), trim(users.display_name), users.id`,
    )
    .all<Omit<Leader, "leads"> & { leads: string }>();
  return results.map((row) => ({ ...row, leads: JSON.parse(row.leads) as string[] }));
}

/** Someone on the board, as they show themselves to the reader. */
export interface BoardMember extends VisiblePerson {
  /** Empty for none, or one the reader may not see. */
  bio: string;
  /** Everything they lead, in the leadership page's order. */
  leads: string[];
}

/**
 * Everyone on the board, its chair first and then by handle, with anyone whose handle the reader
 * may not see last. Unlike the leadership page, nobody opts in: each is listed, and what they
 * keep from the reader is left out.
 */
export async function listBoard(db: D1Database, viewer: Viewer): Promise<BoardMember[]> {
  const handle = `CASE WHEN ${seenBy(viewer, "handle_visibility")} THEN trim(users.display_name) ELSE '' END`;
  const { results } = await db
    .prepare(
      `SELECT ${visiblePerson(viewer)},
              CASE WHEN ${seenBy(viewer, "bio_visibility")} THEN users.bio ELSE '' END AS bio,
              json_group_array(led.name ORDER BY led.place, led.name) AS leads
       FROM (SELECT user_id, MAX(title_id = 'board-chair') AS chairs FROM user_titles
             WHERE title_id IN ('board-chair', 'board-member') GROUP BY user_id) AS board
       CROSS JOIN users ON users.id = board.user_id
       CROSS JOIN (${LED}) AS led ON led.user_id = users.id
       ${LINKED_PERSON}
       GROUP BY users.id
       ORDER BY board.chairs DESC, ${handle} = '', ${handle}, users.id`,
    )
    .all<Omit<BoardMember, "leads"> & { leads: string }>();
  return results.map((row) => ({ ...row, leads: JSON.parse(row.leads) as string[] }));
}
