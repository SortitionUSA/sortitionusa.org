import { newId } from "../ids";
import { Refusal } from "../refusal";
import { visiblePerson, type Viewer, type VisiblePerson } from "../accounts/visibility";
import { LINKED_PERSON } from "./users";
import type { TeamRoleRow, TeamRow } from "./types";

/** Every volunteer team, by name. */
export async function listTeams(db: D1Database): Promise<TeamRow[]> {
  const { results } = await db
    .prepare("SELECT id, name, description FROM teams ORDER BY name")
    .all<TeamRow>();
  return results;
}

/** How many members are on each team, by team id; a team nobody is on is absent. */
export async function countTeamVolunteers(db: D1Database): Promise<Map<string, number>> {
  const { results } = await db
    .prepare(
      `SELECT team_volunteers.team_id AS team_id, COUNT(DISTINCT team_volunteers.user_id) AS volunteers
       FROM team_volunteers
       ${NATIONAL_MEMBER("team_volunteers.user_id")}
       GROUP BY team_volunteers.team_id`,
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
    ...[...new Set(teamIds)].map((teamId) => volunteerStatement(db, userId, teamId)),
  ]);
}

/**
 * Volunteers someone for one team, or stops: the team's volunteer role, which anyone may hold.
 * Every other role on a team belongs to someone on it, so stopping gives up the team's roles too,
 * held or offered, unless a chapter they chair keeps them on it (migration 0043's team_volunteers).
 */
export async function setVolunteering(
  db: D1Database,
  userId: string,
  teamId: string,
  volunteering: boolean,
): Promise<void> {
  if (volunteering) {
    await volunteerStatement(db, userId, teamId).run();
    return;
  }
  await db.batch([
    db.prepare("DELETE FROM user_teams WHERE user_id = ? AND team_id = ?").bind(userId, teamId),
    db
      .prepare(
        `DELETE FROM user_team_roles WHERE user_id = ?1
           AND role_id IN (SELECT id FROM team_roles WHERE team_id = ?2)
           AND NOT EXISTS (SELECT 1 FROM team_volunteers WHERE user_id = ?1 AND team_id = ?2)`,
      )
      .bind(userId, teamId),
  ]);
}

function volunteerStatement(db: D1Database, userId: string, teamId: string): D1PreparedStatement {
  return db
    .prepare(
      "INSERT INTO user_teams (user_id, team_id) SELECT ?, id FROM teams WHERE id = ? ON CONFLICT DO NOTHING",
    )
    .bind(userId, teamId);
}

/** The longest team name accepted. */
export const MAX_TEAM_NAME_LENGTH = 60;

/** The longest team description accepted. */
export const MAX_TEAM_DESCRIPTION_LENGTH = 400;

/** The longest team role name accepted. */
export const MAX_TEAM_ROLE_NAME_LENGTH = 60;

/** The most people a team role's limit may name; past it, leave it unlimited. */
export const MAX_TEAM_ROLE_HOLDERS = 100;

/**
 * A team's id, from its name: lowercase words joined by hyphens, as the teams migration 0032 made
 * are. It names the team in the short form a person's roles are listed in (teamRoleTag) and in the
 * people page's filter, so it is kept when the team is renamed.
 */
export function teamIdFor(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** A team role named as a person's roles are listed: `tech:lead`, `fundraising:grant-writer`. */
export function teamRoleTag(teamId: string, roleName: string): string {
  return `${teamId}:${teamIdFor(roleName)}`;
}

/** Adds a team, with the lead every team has (migration 0040's trigger). Its id is teamIdFor its name. */
export async function createTeam(
  db: D1Database,
  team: { name: string; description: string },
): Promise<string> {
  const id = teamIdFor(team.name);
  if (!id) throw new Refusal("A team's name needs a letter or a number in it.");
  const result = await db
    .prepare(
      `INSERT INTO teams (id, name, description) SELECT ?1, ?2, ?3
       WHERE NOT EXISTS (SELECT 1 FROM teams WHERE id = ?1 OR name = ?2)`,
    )
    .bind(id, team.name, team.description)
    .run();
  if (result.meta.changes === 0) {
    throw new Refusal("There's a team by that name already, or one too close to it to tell apart.");
  }
  return id;
}

/** Renames and describes a team. False if no team has the id. */
export async function updateTeam(
  db: D1Database,
  teamId: string,
  team: { name: string; description: string },
): Promise<boolean> {
  const [taken, result] = await db.batch([
    db.prepare("SELECT 1 FROM teams WHERE name = ? AND id <> ?").bind(team.name, teamId),
    db
      .prepare(
        `UPDATE teams SET name = ?1, description = ?2
         WHERE id = ?3 AND NOT EXISTS (SELECT 1 FROM teams WHERE name = ?1 AND id <> ?3)`,
      )
      .bind(team.name, team.description, teamId),
  ]);
  if (taken!.results.length > 0) throw new Refusal("There's a team by that name already.");
  return result!.meta.changes > 0;
}

/** Every team's roles, each team's lead first and then its own by name. */
export async function listTeamRoles(db: D1Database): Promise<TeamRoleRow[]> {
  const { results } = await db
    .prepare(
      "SELECT id, team_id, name, max_holders, is_lead FROM team_roles ORDER BY team_id, is_lead DESC, name",
    )
    .all<TeamRoleRow>();
  return results;
}

/**
 * What to call someone holding a team role, given how many `others` do: a team's lead is its
 * "Lead" alone, and a "Co-lead" beside another.
 */
export function shownRoleName(role: Pick<TeamRoleRow, "name" | "is_lead">, others: number): string {
  return role.is_lead && others > 0 ? "Co-lead" : role.name;
}

/** Adds a role of the team's own. */
export async function addTeamRole(
  db: D1Database,
  teamId: string,
  role: { name: string; maxHolders: number | null },
): Promise<void> {
  if (isBuiltInRoleName(role.name)) throw new Refusal(`Every team has a ${role.name.trim()} already.`);
  const [taken, team] = await db.batch([
    db.prepare("SELECT 1 FROM team_roles WHERE team_id = ? AND name = ?").bind(teamId, role.name),
    db.prepare("SELECT 1 FROM teams WHERE id = ?").bind(teamId),
  ]);
  if (team!.results.length === 0) throw new Refusal("That team no longer exists.");
  if (taken!.results.length > 0) throw new Refusal("The team has a role by that name already.");
  await db
    .prepare(
      `INSERT INTO team_roles (id, team_id, name, max_holders) VALUES (?, ?, ?, ?)
       ON CONFLICT DO NOTHING`,
    )
    .bind(newId(), teamId, role.name, role.maxHolders)
    .run();
}

/** "Lead", shown as "Co-lead" beside another, and "Volunteer" are every team's, so no team names a role of its own either. */
function isBuiltInRoleName(name: string): boolean {
  return ["lead", "co-lead", "volunteer"].includes(name.trim().toLowerCase());
}

/**
 * Renames a team role and sets its limit. A lead keeps its name, whatever `name` says. A limit
 * below how many hold the role now is refused rather than taken from anyone: who steps down is
 * the global admin's choice, made by unassigning them first.
 */
export async function updateTeamRole(
  db: D1Database,
  roleId: string,
  role: { name: string; maxHolders: number | null },
): Promise<void> {
  const current = await db
    .prepare(
      `SELECT team_roles.is_lead AS is_lead,
              (SELECT COUNT(*) FROM user_team_roles
               WHERE role_id = team_roles.id AND assigned_at IS NOT NULL) AS holders,
              EXISTS (SELECT 1 FROM team_roles others
                      WHERE others.team_id = team_roles.team_id AND others.name = ?2
                        AND others.id <> team_roles.id) AS taken
       FROM team_roles WHERE id = ?1`,
    )
    .bind(roleId, role.name)
    .first<{ is_lead: 0 | 1; holders: number; taken: 0 | 1 }>();
  if (!current) throw new Refusal("That role no longer exists.");
  if (!current.is_lead) {
    if (!role.name.trim()) throw new Refusal("A role needs a name.");
    if (isBuiltInRoleName(role.name)) throw new Refusal(`Every team has a ${role.name.trim()} already.`);
    if (current.taken) throw new Refusal("The team has a role by that name already.");
  }
  // The count is asked again by the update itself, so an assignment landing between the two can't
  // leave more holders than the limit.
  const result = await db
    .prepare(
      `UPDATE team_roles SET name = CASE WHEN is_lead = 1 THEN name ELSE ?2 END, max_holders = ?3
       WHERE id = ?1 AND (?3 IS NULL OR ?3 >= (SELECT COUNT(*) FROM user_team_roles
                                              WHERE role_id = ?1 AND assigned_at IS NOT NULL))`,
    )
    .bind(roleId, role.name, role.maxHolders)
    .run();
  if (result.meta.changes === 0) {
    throw new Refusal("More people hold that role than the new limit. Unassign some first.");
  }
}

/** Removes a role of a team's own, and with it everyone's holding of it. A lead can't be removed. */
export async function removeTeamRole(db: D1Database, roleId: string): Promise<boolean> {
  const result = await db.prepare("DELETE FROM team_roles WHERE id = ? AND is_lead = 0").bind(roleId).run();
  return result.meta.changes > 0;
}

/** One of a team's people: what they let the reader see, and their address, null unless asked for. */
export type TeamPerson = VisiblePerson & { user_id: string; email: string | null };

/** Someone's holding of a team role, or their offer to take it (`assigned_at` null). */
export interface TeamRoleHolding extends TeamPerson {
  role_id: string;
  team_id: string;
  assigned_at: string | null;
}

/** Someone on a team: its volunteer, or on the Chapters team, a chapter's chair. */
export interface TeamVolunteer extends TeamPerson {
  team_id: string;
  /** Whether they volunteered themselves; 0 for someone on the team only as a chair. */
  volunteered: 0 | 1;
}

/**
 * Team roles held and offered, and who is on each team (migration 0043's team_volunteers), by
 * national members: everyone's, or only `userIds`'s. Someone whose membership ended keeps no team (revoke.ts deletes their roles; a
 * volunteering left behind is not listed). Each carries what they let `viewer` see of them, and
 * their address only `withEmails`.
 */
export async function listTeamPeople(
  db: D1Database,
  opts: { viewer: Viewer; withEmails?: boolean; userIds?: readonly string[] },
): Promise<{ holdings: TeamRoleHolding[]; volunteers: TeamVolunteer[] }> {
  if (opts.userIds?.length === 0) return { holdings: [], volunteers: [] };
  const only = (column: string) =>
    opts.userIds ? `AND ${column} IN (${opts.userIds.map(() => "?").join(", ")})` : "";
  const binds = opts.userIds ?? [];
  const person = `${opts.withEmails ? "users.email" : "NULL"} AS email, ${visiblePerson(opts.viewer)}`;
  const [holdings, volunteers] = await db.batch([
    db
      .prepare(
        `SELECT user_team_roles.user_id AS user_id, user_team_roles.role_id AS role_id,
                team_roles.team_id AS team_id, user_team_roles.assigned_at AS assigned_at, ${person}
         FROM user_team_roles
         JOIN team_roles ON team_roles.id = user_team_roles.role_id
         JOIN users ON users.id = user_team_roles.user_id
         ${NATIONAL_MEMBER("users.id")}
         ${LINKED_PERSON}
         WHERE 1 ${only("users.id")}
         ORDER BY user_team_roles.assigned_at IS NULL, user_team_roles.assigned_at, user_team_roles.offered_at`,
      )
      .bind(...binds),
    db
      .prepare(
        `SELECT team_volunteers.user_id AS user_id, team_volunteers.team_id AS team_id,
                MAX(team_volunteers.volunteered) AS volunteered, ${person}
         FROM team_volunteers
         JOIN users ON users.id = team_volunteers.user_id
         ${NATIONAL_MEMBER("users.id")}
         ${LINKED_PERSON}
         WHERE 1 ${only("users.id")}
         GROUP BY team_volunteers.user_id, team_volunteers.team_id
         ORDER BY MIN(team_volunteers.created_at)`,
      )
      .bind(...binds),
  ]);
  return {
    holdings: holdings!.results as unknown as TeamRoleHolding[],
    volunteers: volunteers!.results as unknown as TeamVolunteer[],
  };
}

/** Joined onto a query, keeps only rows whose `column` is a national member's user id. */
function NATIONAL_MEMBER(column: string): string {
  return `JOIN user_roles national ON national.user_id = ${column}
            AND national.chapter_id IS NULL AND national.role = 'member'`;
}

/**
 * A member offers to take a team role, from /members/volunteer: an offer a global admin assigns or
 * declines on /admin/teams. Only someone on the team may, and for one of its roles at a time, held
 * or offered: false when that refuses it. Both are conditions of the insert, so two offers at once
 * can't both land.
 */
export async function offerTeamRole(db: D1Database, userId: string, roleId: string): Promise<boolean> {
  const result = await db
    .prepare(
      `INSERT INTO user_team_roles (user_id, role_id)
       SELECT ?1, role.id FROM team_roles role
       WHERE role.id = ?2
         AND EXISTS (SELECT 1 FROM team_volunteers WHERE user_id = ?1 AND team_id = role.team_id)
         AND NOT EXISTS (SELECT 1 FROM user_team_roles mine JOIN team_roles other ON other.id = mine.role_id
                         WHERE mine.user_id = ?1 AND other.team_id = role.team_id)
       ON CONFLICT DO NOTHING`,
    )
    .bind(userId, roleId)
    .run();
  return result.meta.changes > 0;
}

/** An offer still waiting to be decided: the role, its team, and how many hold it already. */
export async function getTeamRoleOffer(
  db: D1Database,
  userId: string,
  roleId: string,
): Promise<
  (Pick<TeamRoleRow, "team_id" | "name" | "is_lead"> & { team_name: string; holders: number }) | null
> {
  return db
    .prepare(
      `SELECT role.team_id AS team_id, role.name AS name, role.is_lead AS is_lead, teams.name AS team_name,
              (SELECT COUNT(*) FROM user_team_roles held
               WHERE held.role_id = role.id AND held.assigned_at IS NOT NULL) AS holders
       FROM user_team_roles offer
       JOIN team_roles role ON role.id = offer.role_id
       JOIN teams ON teams.id = role.team_id
       WHERE offer.user_id = ? AND offer.role_id = ? AND offer.assigned_at IS NULL`,
    )
    .bind(userId, roleId)
    .first();
}

/**
 * Takes away a team role, or declines an offer for it: a member's own, withdrawn or stepped down
 * from, or anyone's, by a global admin.
 */
export async function removeTeamRoleHolding(db: D1Database, userId: string, roleId: string): Promise<void> {
  await db
    .prepare("DELETE FROM user_team_roles WHERE user_id = ? AND role_id = ?")
    .bind(userId, roleId)
    .run();
}

/**
 * Gives a national member a team role, theirs offered or not, unless as many hold it as its limit
 * allows.
 * The limit is a condition of the write itself, so two assignments at once can't both fit. True
 * when they hold it after, whether this gave it or they did already.
 */
export async function assignTeamRole(
  db: D1Database,
  assignment: { userId: string; roleId: string; assignedBy: string },
): Promise<boolean> {
  const { userId, roleId, assignedBy } = assignment;
  const [, held] = await db.batch([
    db
      .prepare(
        `INSERT INTO user_team_roles (user_id, role_id, assigned_at, assigned_by)
         SELECT ?1, id, datetime('now'), ?3 FROM team_roles
         WHERE id = ?2
           AND EXISTS (SELECT 1 FROM user_roles WHERE user_id = ?1 AND chapter_id IS NULL AND role = 'member')
           AND (max_holders IS NULL OR max_holders > (SELECT COUNT(*) FROM user_team_roles
                                                     WHERE role_id = ?2 AND assigned_at IS NOT NULL
                                                       AND user_id <> ?1))
         ON CONFLICT (user_id, role_id) DO UPDATE
           SET assigned_at = excluded.assigned_at, assigned_by = excluded.assigned_by
           WHERE user_team_roles.assigned_at IS NULL`,
      )
      .bind(userId, roleId, assignedBy),
    db
      .prepare("SELECT 1 FROM user_team_roles WHERE user_id = ? AND role_id = ? AND assigned_at IS NOT NULL")
      .bind(userId, roleId),
  ]);
  return held!.results.length > 0;
}

/** Takes someone off every team, roles, offers and volunteering: part of revoking their membership. */
export function leaveTeamsStatements(db: D1Database, userId: string): D1PreparedStatement[] {
  return [
    db.prepare("DELETE FROM user_team_roles WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM user_teams WHERE user_id = ?").bind(userId),
  ];
}
