-- Sample chapters for the website's local database, from the published Google Sheet the
-- chapters page used to read. Not real data to deploy: run it into the local database only,
-- with `npm run db:seed:local`, to give the chapters page something to draw.
--
-- Names, states, levels and co-chairs are the Sheet's, co-chairs trimmed to the
-- database's two slots. The Sheet's links are left out: they include group invite links and a
-- personal email address, which don't belong in the repository. Every chapter the Sheet
-- names is a state chapter; the two local ones at the end are made up, to show a state with
-- local chapters too. Two sample accounts, linked to Ethan's and Ian's people rows, take the
-- co-chair slots the Sheet gives them, with their people rows' photos, so the chapters page shows them. Rerunnable: it
-- replaces only its own rows. All Sorts NYC also has a logo and favicon, from local-media/,
-- and Ethan's sample account as its chair: log in as sample-ethan@example.org to see its
-- members' and admin pages.

UPDATE people SET user_id = NULL WHERE user_id LIKE 'sample-user-%';
DELETE FROM chapters WHERE id LIKE 'sheet-%' OR id LIKE 'sample-%';
DELETE FROM users WHERE id LIKE 'sample-user-%';

INSERT INTO users (id, email, display_name) VALUES
  ('sample-user-ethan', 'sample-ethan@example.org', 'Ethan McCutchen'),
  ('sample-user-ian', 'sample-ian@example.org', 'Ian Troesoyer');

UPDATE people SET user_id = 'sample-user-ethan' WHERE id = 'ethan-mccutchen';
UPDATE people SET user_id = 'sample-user-ian' WHERE id = 'ian-troesoyer';
-- Their photos, as migration 0025 gave every account linked before it ran.
UPDATE users SET photo_key = (SELECT 'people/' || photo FROM people WHERE people.user_id = users.id)
WHERE id LIKE 'sample-user-%';

INSERT INTO chapters (id, slug, display_name, visibility, state_code, scope, locality, chapter_level, cochair_1_name, cochair_2_name) VALUES
  ('sheet-ca', 'ca', 'California Chapter', 'public', 'CA', 'state', '', 'leading', 'Wayne L', 'Alex L'),
  ('sheet-mi', 'mi', 'Michigan Chapter', 'public', 'MI', 'state', '', 'starting', 'Dave T', ''),
  ('sheet-nc', 'nc', 'North Carolina Chapter', 'public', 'NC', 'state', '', 'starting', 'Michael R', ''),
  ('sheet-ny', 'ny', 'New York Chapter', 'public', 'NY', 'state', '', 'established', 'Erik C', 'Ethan M'),
  ('sheet-wa', 'wa', 'Washington State Chapter', 'public', 'WA', 'state', '', 'starting', 'Matthew M', 'Travis C'),
  ('sheet-id', 'id', 'Idaho Chapter', 'public', 'ID', 'state', '', 'starting', 'Ian T', ''),
  ('sheet-pa', 'pa', 'Pennsylvania Chapter', 'public', 'PA', 'state', '', 'starting', 'Ethan M', ''),
  ('sheet-dc', 'dc', 'Washington DC Chapter', 'public', 'DC', 'state', '', 'established', 'Scott W', 'Avram'),
  ('sheet-ma', 'ma', 'Massachusetts Chapter', 'public', 'MA', 'state', '', 'starting', 'Jerome G', ''),
  ('sheet-or', 'or', 'Oregon Chapter', 'public', 'OR', 'state', '', 'starting', 'Caroline F', ''),
  ('sheet-il', 'il', 'Illinois Chapter', 'public', 'IL', 'state', '', 'established', 'Griffin T', 'Nathan H'),
  ('sheet-wi', 'wi', 'Wisconsin Chapter', 'public', 'WI', 'state', '', 'starting', 'Chris F', ''),
  ('sheet-az', 'az', 'Arizona Chapter', 'public', 'AZ', 'state', '', 'starting', 'Michael M', ''),
  ('sheet-co', 'co', 'Colorado Chapter', 'public', 'CO', 'state', '', 'local_partner', 'Brian B', ''),
  ('sample-local-la', 'la', 'Los Angeles Chapter', 'public', 'CA', 'local', 'Los Angeles', 'starting', '', ''),
  ('sample-local-nyc', 'nyc', 'All Sorts NYC', 'public', 'NY', 'local', 'New York City', 'starting', '', '');

UPDATE chapters SET cochair_2_user_id = 'sample-user-ethan', cochair_2_name = '' WHERE id = 'sheet-ny';
UPDATE chapters SET
  accepting_members = 1,
  cochair_1_user_id = 'sample-user-ethan',
  description = 'A sample chapter, to see one with a logo and a favicon of its own.',
  logo_key = 'chapters/nyc/public/logos/all-sorts-nyc.png',
  favicon_key = 'chapters/nyc/public/favicons/all-sorts-nyc.png',
  links = '[{"kind":"custom","url":"https://example.org/","label":"Sample newsletter","membersOnly":false}]',
  resources = '[{"url":"https://example.org/","description":"Sample resource"}]'
WHERE id = 'sample-local-nyc';
INSERT INTO user_roles (id, user_id, chapter_id, role) VALUES
  ('sample-role-member', 'sample-user-ethan', NULL, 'member'),
  ('sample-role-nyc', 'sample-user-ethan', 'sample-local-nyc', 'admin'),
  ('sample-role-nyc-member', 'sample-user-ian', 'sample-local-nyc', 'member');
UPDATE chapters SET cochair_1_user_id = 'sample-user-ethan', cochair_1_name = '' WHERE id = 'sheet-pa';
UPDATE chapters SET cochair_1_user_id = 'sample-user-ian', cochair_1_name = '' WHERE id = 'sheet-id';
