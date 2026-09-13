DELETE FROM dev_magic_link_debug;
DELETE FROM sso_handoff_tokens;
DELETE FROM sessions;
DELETE FROM magic_link_tokens;
DELETE FROM membership_requests;
DELETE FROM events;
DELETE FROM user_roles;
DELETE FROM users;
DELETE FROM chapters;

-- The three chapters carry state codes so the chapter map has something to
-- draw: D.C. exercises the callout (it is too small to click), and NYC being
-- members-only exercises the map listing a chapter it will then make the
-- visitor log in to read.
INSERT INTO chapters (id, slug, display_name, description, accepting_members, requires_approval, visibility, state_code, chapter_level)
VALUES ('chapter-dc', 'dc', 'DC Chapter', 'The Washington DC chapter of Sortition USA.', 1, 0, 'public', 'DC', 'leading');

INSERT INTO chapters (id, slug, display_name, description, accepting_members, requires_approval, visibility, state_code, chapter_level)
VALUES ('chapter-nyc', 'nyc', 'NYC Chapter', 'The New York City chapter.', 0, 0, 'members_only', 'NY', 'established');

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
