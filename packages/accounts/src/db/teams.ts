import type { TeamRow } from "./types";

/** Every volunteer team, by name. */
export async function listTeams(db: D1Database): Promise<TeamRow[]> {
  const { results } = await db
    .prepare("SELECT id, name, description FROM teams ORDER BY name")
    .all<TeamRow>();
  return results;
}

/** How many members have volunteered for each team, by team id; a team nobody has is absent. */
export async function countTeamVolunteers(db: D1Database): Promise<Map<string, number>> {
  const { results } = await db
    .prepare(
      `SELECT user_teams.team_id AS team_id, COUNT(*) AS volunteers
       FROM user_teams
       JOIN user_roles national ON national.user_id = user_teams.user_id
         AND national.chapter_id IS NULL AND national.role = 'member'
       GROUP BY user_teams.team_id`,
    )
    .all<{ team_id: string; volunteers: number }>();
  return new Map(results.map((row) => [row.team_id, row.volunteers]));
}

/** The ids of the teams the user has volunteered for. */
export async function listUserTeamIds(db: D1Database, userId: string): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT team_id FROM user_teams WHERE user_id = ?")
    .bind(userId)
    .all<{ team_id: string }>();
  return results.map((row) => row.team_id);
}

/**
 * Replaces the teams the user has volunteered for with `teamIds`, in one batch, which D1 runs as a
 * transaction. An id naming no team is skipped by the INSERT ... SELECT rather than refused, so a
 * form loaded before a team was removed still saves the rest. Scoped to one user id from the
 * session, as every write to an account is.
 */
export async function setUserTeams(db: D1Database, userId: string, teamIds: string[]): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM user_teams WHERE user_id = ?").bind(userId),
    ...[...new Set(teamIds)].map((teamId) =>
      db
        .prepare("INSERT INTO user_teams (user_id, team_id) SELECT ?, id FROM teams WHERE id = ?")
        .bind(userId, teamId),
    ),
  ]);
}

/** The longest team description accepted. */
export const MAX_TEAM_DESCRIPTION_LENGTH = 400;

/** Sets a team's description, from the global admin's /admin/teams. False if no team has the id. */
export async function setTeamDescription(
  db: D1Database,
  teamId: string,
  description: string,
): Promise<boolean> {
  const result = await db
    .prepare("UPDATE teams SET description = ? WHERE id = ?")
    .bind(description, teamId)
    .run();
  return result.meta.changes > 0;
}
