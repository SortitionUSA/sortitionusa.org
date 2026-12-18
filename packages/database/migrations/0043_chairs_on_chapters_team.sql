-- A chapter's chairs are on the Chapters team for as long as they chair it.
-- `team_volunteers` is who is on each team: whoever volunteered (`user_teams`)
-- and, on `chapters`, every active chapter's chairs. `volunteered` is 1 for a
-- row that is their own choice and 0 for one that comes with a chair, so
-- someone with both has two rows.
--
-- It is a view, not rows copied into `user_teams`, so a chair made or unmade
-- by any path is on or off the team at once, and stepping down never takes
-- away volunteering someone chose for themselves.
--
-- The team's other roles are held by the people on it, so a chair who leaves
-- the team by stepping down gives up any role or offer on it, as someone who
-- stops volunteering does (packages/accounts' db/teams.ts).
--
-- A later migration that rebuilds `user_roles`, as 0041 did, must drop this
-- view first and make both again after.

CREATE VIEW team_volunteers AS
SELECT user_id, team_id, created_at, 1 AS volunteered FROM user_teams
UNION ALL
SELECT user_roles.user_id, 'chapters', user_roles.created_at, 0
FROM user_roles JOIN chapters ON chapters.id = user_roles.chapter_id
WHERE user_roles.role = 'chair' AND chapters.status = 'active';

CREATE TRIGGER chairs_leave_the_chapters_team AFTER DELETE ON user_roles
WHEN OLD.role = 'chair'
BEGIN
  DELETE FROM user_team_roles
  WHERE user_id = OLD.user_id
    AND role_id IN (SELECT id FROM team_roles WHERE team_id = 'chapters')
    AND NOT EXISTS (SELECT 1 FROM team_volunteers
                    WHERE team_volunteers.user_id = OLD.user_id AND team_volunteers.team_id = 'chapters');
END;
