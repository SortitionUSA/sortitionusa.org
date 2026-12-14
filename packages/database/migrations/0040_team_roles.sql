-- Teams become the global admin's to add and rename (the main website's
-- /admin/teams), each with roles people hold on it.
--
-- Every team has two roles that aren't data. Volunteering is what `user_teams`
-- already records: anyone may hold it, and members take it themselves, from
-- /account or the main website's /members/volunteer. Leading is a row here,
-- `is_lead`, which the trigger below gives every team as it is made, so no
-- team is ever without one; it can't be renamed or removed, only its limit
-- changed. Every other role is a team's own, named by the global admin.
--
-- `max_holders` is how many people may hold a role at once, NULL for no
-- limit. It counts only those assigned: a member may offer to take a role
-- (`user_team_roles.assigned_at` NULL) whether it is full or not, and the
-- offer waits for a global admin to assign or decline it. The limit is held
-- by the statement that assigns (packages/accounts' db/teams.ts), as a
-- condition of the insert, so two assignments at once can't both fit.
--
-- Revoking a membership takes the person off every team, roles, offers and
-- volunteering, with their other grants (packages/accounts' accounts/revoke.ts).
--
-- The Fundraising team is new, and three teams get the descriptions members
-- will read, where no one has written one yet.

CREATE TABLE team_roles (
  id TEXT PRIMARY KEY CHECK (id <> ''),
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (name <> ''),
  max_holders INTEGER CHECK (max_holders IS NULL OR max_holders >= 1),
  is_lead INTEGER NOT NULL DEFAULT 0 CHECK (is_lead IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (team_id, name)
);

CREATE UNIQUE INDEX team_roles_one_lead ON team_roles (team_id) WHERE is_lead = 1;

CREATE TRIGGER teams_have_a_lead AFTER INSERT ON teams
BEGIN
  INSERT INTO team_roles (id, team_id, name, max_holders, is_lead)
  VALUES (lower(hex(randomblob(16))), NEW.id, 'Lead', 1, 1);
END;

INSERT INTO team_roles (id, team_id, name, max_holders, is_lead)
SELECT lower(hex(randomblob(16))), id, 'Lead', 1, 1 FROM teams;

CREATE TABLE user_team_roles (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id TEXT NOT NULL REFERENCES team_roles(id) ON DELETE CASCADE,
  offered_at TEXT NOT NULL DEFAULT (datetime('now')),
  assigned_at TEXT,
  assigned_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  PRIMARY KEY (user_id, role_id)
);

CREATE INDEX user_team_roles_role ON user_team_roles (role_id);

INSERT INTO teams (id, name) VALUES ('fundraising', 'Fundraising');

UPDATE teams SET description = 'The Chapters Team helps the leaders of Sortition USA''s chapters support each other and fosters the development of new chapters.'
WHERE id = 'chapters' AND description = '';

UPDATE teams SET description = 'The (new) Community Development Team helps new folks find their place in the community and cultivates community among members.'
WHERE id = 'community-development' AND description = '';

UPDATE teams SET description = 'Sortition USA is planning its first national conference in 2027. The Event Planning Team is leading the effort.'
WHERE id = 'event-planning' AND description = '';
