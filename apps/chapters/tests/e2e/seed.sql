DELETE FROM dev_magic_link_debug;
DELETE FROM sso_handoff_tokens;
DELETE FROM sessions;
DELETE FROM magic_link_tokens;
DELETE FROM membership_requests;
DELETE FROM events;
DELETE FROM user_roles;
DELETE FROM users;
DELETE FROM chapters;

-- DC carries a google_calendar_id and SF deliberately doesn't, so the two
-- halves of the events page — an embedded calendar with its subscribe links,
-- and the "nothing set up yet" state — are both reachable without a test
-- having to write one first. The id is never fetched by a render, so it needs
-- to be well-formed rather than real.
INSERT INTO chapters (id, slug, display_name, description, accepting_members, requires_approval, visibility, state_code, chapter_level, google_calendar_id)
VALUES ('chapter-dc', 'dc', 'DC Chapter', 'The Washington DC chapter of Sortition USA.', 1, 0, 'public', 'DC', 'leading', 'dc-seed@group.calendar.google.com');

-- NYC's calendar is the one a test may disconnect: setting one back requires
-- reaching Google to re-verify it, which a browser test must not depend on,
-- so the destructive case needs a calendar nothing else reads. Only the
-- gating of NYC's events page is asserted elsewhere, never its contents.
INSERT INTO chapters (id, slug, display_name, description, accepting_members, requires_approval, visibility, state_code, chapter_level, google_calendar_id)
VALUES ('chapter-nyc', 'nyc', 'NYC Chapter', 'The New York City chapter.', 0, 0, 'members_only', 'NY', 'established', 'nyc-seed@group.calendar.google.com');

INSERT INTO chapters (id, slug, display_name, description, accepting_members, requires_approval, visibility, state_code, chapter_level)
VALUES ('chapter-sf', 'sf', 'SF Chapter', 'The San Francisco chapter.', 1, 1, 'public', 'CA', 'starting');

INSERT INTO users (id, email) VALUES ('user-admin', 'admin@example.com');
INSERT INTO user_roles (id, user_id, chapter_id, role) VALUES ('role-admin-dc', 'user-admin', 'chapter-dc', 'admin');

INSERT INTO users (id, email) VALUES ('user-global', 'global@example.com');
INSERT INTO user_roles (id, user_id, chapter_id, role) VALUES ('role-global', 'user-global', NULL, 'admin');

INSERT INTO users (id, email) VALUES ('user-coordinator', 'coordinator@example.com');
INSERT INTO user_roles (id, user_id, chapter_id, role)
VALUES ('role-coordinator-dc', 'user-coordinator', 'chapter-dc', 'coordinator');

INSERT INTO users (id, email) VALUES ('user-member-nyc', 'member-nyc@example.com');
INSERT INTO user_roles (id, user_id, chapter_id, role) VALUES ('role-member-nyc', 'user-member-nyc', 'chapter-nyc', 'member');

-- Every chapter member and global admin is a national member (grantRole adds
-- the grant), so a seed writing those grants directly writes these too.
INSERT INTO user_roles (id, user_id, chapter_id, role) VALUES
  ('role-national-admin', 'user-admin', NULL, 'member'),
  ('role-national-global', 'user-global', NULL, 'member'),
  ('role-national-coordinator', 'user-coordinator', NULL, 'member'),
  ('role-national-member-nyc', 'user-member-nyc', NULL, 'member');
