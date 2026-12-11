import type { TeamRow } from "./types";

/** Every volunteer team, by name. */
export async function listTeams(db: D1Database): Promise<TeamRow[]> {
  const { results } = await db
    .prepare("SELECT id, name, description FROM teams ORDER BY name")
    .all<TeamRow>();
  return results;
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
