-- Sample chapters for the website's local database, from the published Google Sheet the
-- chapters page used to read. Not real data to deploy: run it into the local database only,
-- with `npm run db:seed:local`, to give the chapters page something to draw.
--
-- Names, states and levels are the Sheet's. Its co-chairs and links are left out: a chair is
-- an account, not a name, and the links include group invite links and a personal email
-- address, which don't belong in the repository. Every chapter the Sheet names is a state
-- chapter; the two local ones at the end are made up, to show a state with local chapters too.
-- Two sample accounts, linked to Ethan's and Ian's people rows, hold the chair roles the
-- Sheet gives them, with their people rows' photos, so the chapters page shows them. Rerunnable: it
-- replaces only its own rows. All Sorts NYC also has a logo and favicon, from local-media/,
-- and Ethan's sample account as its chair: log in as sample-ethan@example.org to see its
-- members' and admin pages. That account is a global admin too, for the website's /admin.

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
-- And what else the leadership page needs of them, where Ethan's handle is public and Ian's is
-- members' alone, to see a chair of each.
UPDATE users SET bio = (SELECT bio FROM people WHERE people.user_id = users.id), show_on_leadership = 1
WHERE id LIKE 'sample-user-%';
UPDATE users SET handle_visibility = 'public' WHERE id = 'sample-user-ethan';

INSERT INTO chapters (id, slug, display_name, visibility, state_code, scope, locality, chapter_level) VALUES
  ('sheet-ca', 'ca', 'California Chapter', 'public', 'CA', 'state', '', 'leading'),
  ('sheet-mi', 'mi', 'Michigan Chapter', 'public', 'MI', 'state', '', 'starting'),
  ('sheet-nc', 'nc', 'North Carolina Chapter', 'public', 'NC', 'state', '', 'starting'),
  ('sheet-ny', 'ny', 'New York Chapter', 'public', 'NY', 'state', '', 'established'),
  ('sheet-wa', 'wa', 'Washington State Chapter', 'public', 'WA', 'state', '', 'starting'),
  ('sheet-id', 'id', 'Idaho Chapter', 'public', 'ID', 'state', '', 'starting'),
  ('sheet-pa', 'pa', 'Pennsylvania Chapter', 'public', 'PA', 'state', '', 'starting'),
  ('sheet-dc', 'dc', 'Washington DC Chapter', 'public', 'DC', 'state', '', 'established'),
  ('sheet-ma', 'ma', 'Massachusetts Chapter', 'public', 'MA', 'state', '', 'starting'),
  ('sheet-or', 'or', 'Oregon Chapter', 'public', 'OR', 'state', '', 'starting'),
  ('sheet-il', 'il', 'Illinois Chapter', 'public', 'IL', 'state', '', 'established'),
  ('sheet-wi', 'wi', 'Wisconsin Chapter', 'public', 'WI', 'state', '', 'starting'),
  ('sheet-az', 'az', 'Arizona Chapter', 'public', 'AZ', 'state', '', 'starting'),
  ('sheet-co', 'co', 'Colorado Chapter', 'public', 'CO', 'state', '', 'local_partner'),
  ('sample-local-la', 'losangeles', 'Los Angeles Chapter', 'public', 'CA', 'local', 'Los Angeles', 'starting'),
  ('sample-local-nyc', 'nyc', 'All Sorts NYC', 'public', 'NY', 'local', 'New York City', 'starting');

UPDATE chapters SET
  accepting_members = 1,
  description = 'A sample chapter, to see one with a logo and a favicon of its own.',
  logo_key = 'chapters/nyc/public/logos/all-sorts-nyc.png',
  favicon_key = 'chapters/nyc/public/favicons/all-sorts-nyc.png',
  links = '[{"kind":"custom","url":"https://example.org/","label":"Sample newsletter","membersOnly":false}]',
  resources = '[{"url":"https://example.org/","description":"Sample resource"}]'
WHERE id = 'sample-local-nyc';
INSERT INTO user_roles (id, user_id, chapter_id, role) VALUES
  ('sample-role-member', 'sample-user-ethan', NULL, 'member'),
  ('sample-role-ian-national', 'sample-user-ian', NULL, 'member'),
  ('sample-role-nyc', 'sample-user-ethan', 'sample-local-nyc', 'chair'),
  ('sample-role-ny', 'sample-user-ethan', 'sheet-ny', 'chair'),
  ('sample-role-pa', 'sample-user-ethan', 'sheet-pa', 'chair'),
  ('sample-role-id', 'sample-user-ian', 'sheet-id', 'chair'),
  ('sample-role-global-admin', 'sample-user-ethan', NULL, 'admin'),
  ('sample-role-nyc-member', 'sample-user-ian', 'sample-local-nyc', 'member');
INSERT INTO user_titles (user_id, title_id) VALUES
  ('sample-user-ethan', 'treasurer'),
  ('sample-user-ian', 'secretary');
