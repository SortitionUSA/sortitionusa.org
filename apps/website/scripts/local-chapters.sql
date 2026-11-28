-- Sample chapters for the website's local database, from the published Google Sheet the
-- chapters page used to read. Not real data to deploy: run it into the local database only,
-- with `npm run db:seed:local`, to give the chapters page something to draw.
--
-- Names, states, levels, goals and co-chairs are the Sheet's, co-chairs trimmed to the
-- database's two slots. The Sheet's links are left out: they include group invite links and a
-- personal email address, which don't belong in the repository. Rerunnable: it replaces only
-- its own rows.

DELETE FROM chapters WHERE id LIKE 'sheet-%';

INSERT INTO chapters (id, slug, display_name, visibility, state_code, chapter_level, goal, cochair_1_name, cochair_2_name) VALUES
  ('sheet-ca', 'ca', 'California Chapter', 'public', 'CA', 'leading', 'Charter Review Assembly (completed), Culver City Assembly, Support more asemblies', 'Wayne L', 'Alex L'),
  ('sheet-mi', 'mi', 'Michigan Chapter', 'public', 'MI', 'starting', 'Local Meet Ups and Table at Ann Arbor Arts Fair', 'Dave T', ''),
  ('sheet-nc', 'nc', 'North Carolina Chapter', 'public', 'NC', 'starting', 'Local Meet Ups', 'Michael R', ''),
  ('sheet-ny', 'ny', 'New York Chapter', 'public', 'NY', 'established', 'Launch citizens assembly proposal', 'Erik C', 'Ethan M'),
  ('sheet-wa', 'wa', 'Washington State Chapter', 'public', 'WA', 'starting', 'Local Meet Ups', 'Matthew M', 'Travis C'),
  ('sheet-id', 'id', 'Idaho Chapter', 'public', 'ID', 'starting', 'Local Meet Ups', 'Ian T', ''),
  ('sheet-pa', 'pa', 'Pennsylvania Chapter', 'public', 'PA', 'starting', 'Recruiting chapter leaders', 'Ethan M', ''),
  ('sheet-dc', 'dc', 'Washington DC Chapter', 'public', 'DC', 'established', 'Local Meet Ups', 'Scott W', 'Avram'),
  ('sheet-ma', 'ma', 'Massachusetts Chapter', 'public', 'MA', 'starting', 'Local Meet Ups', 'Jerome G', ''),
  ('sheet-or', 'or', 'Oregon Chapter', 'public', 'OR', 'starting', 'Local Meet Ups', 'Caroline F', ''),
  ('sheet-il', 'il', 'Illinois Chapter', 'public', 'IL', 'established', 'Chicago Charter Creation Assembly - see substack link at: https://civicreimagination.substack.com/', 'Griffin T', 'Nathan H'),
  ('sheet-wi', 'wi', 'Wisconsin Chapter', 'public', 'WI', 'starting', 'Academic group - recruiting for new leaders', 'Chris F', ''),
  ('sheet-az', 'az', 'Arizona Chapter', 'public', 'AZ', 'starting', 'Local Meet Ups', 'Michael M', ''),
  ('sheet-co', 'co', 'Colorado Chapter', 'public', 'CO', 'local_partner', 'Non-advisory institutionalization of assemblies', 'Brian B', '');
