-- Every team may have two leads, where 0040 allowed one. Leading is still one
-- role a team, held by up to two people, and a global admin may still change a
-- team's limit on /admin/teams. A limit someone has already raised, or taken
-- off, is left as it is.

UPDATE team_roles SET max_holders = 2 WHERE is_lead = 1 AND max_holders = 1;

DROP TRIGGER teams_have_a_lead;

CREATE TRIGGER teams_have_a_lead AFTER INSERT ON teams
BEGIN
  INSERT INTO team_roles (id, team_id, name, max_holders, is_lead)
  VALUES (lower(hex(randomblob(16))), NEW.id, 'Lead', 2, 1);
END;
