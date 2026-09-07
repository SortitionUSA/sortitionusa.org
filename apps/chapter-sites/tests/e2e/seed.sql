DELETE FROM dev_magic_link_debug;
DELETE FROM sso_handoff_tokens;
DELETE FROM sessions;
DELETE FROM magic_link_tokens;
DELETE FROM membership_requests;
DELETE FROM events;
DELETE FROM user_roles;
DELETE FROM users;
DELETE FROM chapters;

INSERT INTO chapters (id, slug, display_name, description, accepting_members, requires_approval, visibility)
VALUES ('chapter-dc', 'dc', 'DC Chapter', 'The Washington DC chapter of Sortition USA.', 1, 0, 'public');

INSERT INTO chapters (id, slug, display_name, description, accepting_members, requires_approval, visibility)
VALUES ('chapter-nyc', 'nyc', 'NYC Chapter', 'The New York City chapter.', 0, 0, 'members_only');

INSERT INTO chapters (id, slug, display_name, description, accepting_members, requires_approval, visibility)
VALUES ('chapter-sf', 'sf', 'SF Chapter', 'The San Francisco chapter.', 1, 1, 'public');

INSERT INTO users (id, email) VALUES ('user-admin', 'admin@example.com');
INSERT INTO user_roles (id, user_id, chapter_id, role) VALUES ('role-admin-dc', 'user-admin', 'chapter-dc', 'admin');

INSERT INTO users (id, email) VALUES ('user-global', 'global@example.com');
INSERT INTO user_roles (id, user_id, chapter_id, role) VALUES ('role-global', 'user-global', NULL, 'admin');

INSERT INTO users (id, email) VALUES ('user-coordinator', 'coordinator@example.com');
INSERT INTO user_roles (id, user_id, chapter_id, role)
VALUES ('role-coordinator-dc', 'user-coordinator', 'chapter-dc', 'coordinator');

INSERT INTO users (id, email) VALUES ('user-member-nyc', 'member-nyc@example.com');
INSERT INTO user_roles (id, user_id, chapter_id, role) VALUES ('role-member-nyc', 'user-member-nyc', 'chapter-nyc', 'member');
