-- Sortition USA's own channels elsewhere and its members' resources, as data
-- the global admin edits (the main website's /admin/socials and
-- /admin/resources), where they were files in the repository.
--
-- `organization_socials` is one row per channel that has an address: the
-- footer of every site (the main website's and the wiki's, each read when it
-- is deployed) and the subscribe page (read on request) list them. `kind`
-- names one of the channels packages/astro's organization/socials.ts knows,
-- which holds each one's name and icon and the order they're shown in; a row
-- of a kind it doesn't know is left out, as is one whose `href` isn't https,
-- checked again on read because each is rendered as a link. `action` is what
-- the subscribe page's button asks ("Follow"), `about` what it says the
-- channel is.
--
-- `organization_resources` is the members' resources page's links, in
-- `position` order, grouped under each `section` in the order the sections
-- first appear. The admin saves the whole list at once, numbering it afresh,
-- so a resource is its position and has no id of its own.

CREATE TABLE organization_socials (
  kind TEXT PRIMARY KEY CHECK (kind <> ''),
  href TEXT NOT NULL CHECK (href <> ''),
  action TEXT NOT NULL CHECK (action <> ''),
  about TEXT NOT NULL DEFAULT ''
);

CREATE TABLE organization_resources (
  position INTEGER PRIMARY KEY,
  section TEXT NOT NULL CHECK (section <> ''),
  title TEXT NOT NULL CHECK (title <> ''),
  url TEXT NOT NULL CHECK (url <> '')
);

INSERT INTO organization_socials (kind, href, action, about) VALUES
  ('tiktok', 'https://www.tiktok.com/@sortitionusa', 'Follow', 'Short videos explaining sortition and civic assemblies.'),
  ('instagram', 'https://www.instagram.com/sortitionusa', 'Follow', 'Short videos and updates about sortition.'),
  ('youtube', 'https://www.youtube.com/@sortitionusa', 'Subscribe', 'Videos about sortition and civic assemblies.'),
  ('substack', 'https://sortitionusa.substack.com', 'Subscribe', 'Essays, videos, and short notes about sortition and strategies for democratic reform.'),
  ('bluesky', 'https://bsky.app/profile/sortitionusa.bsky.social', 'Follow', 'News and commentary on sortition and civic assemblies from around the world.'),
  ('facebook_group', 'https://www.facebook.com/groups/983726481703882/', 'Join', 'A group for members and supporters to talk about sortition and share news.');

INSERT INTO organization_resources (position, section, title, url) VALUES
  (1, 'Persuasion', 'Talking points and guides', 'https://drive.google.com/drive/folders/15bSegHzgfRJdhWXCquqNxjMHDUjXcChB'),
  (2, 'Persuasion', 'Tabling materials', 'https://drive.google.com/drive/folders/1nLWINwYJyTn8cK85Eq15GrHI-G-Clgs3'),
  (3, 'Persuasion', 'Presentations', 'https://drive.google.com/drive/folders/1arqtbWmpkLMcqvkPlkdDCSHGiAs6_Ig4'),
  (4, 'Persuasion', 'Logos/Branding', 'https://drive.google.com/drive/folders/1Kv6CdpcHDuW1MRoEwijID5DtSXEVdyxK'),
  (5, 'Organizing', 'How to start a chapter', 'https://docs.google.com/document/d/1w-bS7ntuQZw7kjF0Dh5By70570YMMeZiY5Dq5tp7eew/edit'),
  (6, 'Organizing', 'Student lottery materials', 'https://drive.google.com/drive/folders/1Tqvzp8g79QpX7TUPaCTATQm6sUFm4zuE'),
  (7, 'Organizing', 'Mock Assembly in a Box', 'https://drive.google.com/drive/folders/1oMtapsDPRktrhm4dp7t31Cwd7--kIEXC'),
  (8, 'Learning', 'Papers and additional resources', 'https://drive.google.com/drive/folders/1lQcKzpjnkPl3wDIed406pdhT8J8bJhdH'),
  (9, 'Learning', 'Jump Jury Book', 'https://drive.google.com/file/d/1hpZ6I9jbXeraDK8KZY3uQ_eZiKT2F-HA/view'),
  (10, 'Learning', 'US Civic Assembly Data Hub', 'https://airtable.com/app0c3kLPwF4B7WQB/shrqZXoelnP34swY7');
