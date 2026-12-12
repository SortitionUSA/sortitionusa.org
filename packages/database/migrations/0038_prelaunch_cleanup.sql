-- Removes what nothing uses any more, before production holds any of it.
--
-- chapters.goal and chapters.group_photo_key: nothing reads or writes them.
--
-- member_surveys.token_hash and token_expires_at: a questionnaire is answered
-- signed in, so no token is made for one. SQLite can't drop a UNIQUE column or
-- one a CHECK names, so the table is rebuilt.
--
-- The `coordinator` role: nobody has been able to give it, and each grant of
-- it becomes a member grant in the same chapter, which it already carried
-- (BELONGING). Its holders lose the calendar, which an editor has. A global
-- coordinator grant, which held nothing, is dropped rather than made a
-- national membership. user_roles is rebuilt so that its CHECK names only
-- the roles there are.
--
-- Nothing references either rebuilt table, and each is recreated with the
-- references and indexes it had.

ALTER TABLE chapters DROP COLUMN goal;
ALTER TABLE chapters DROP COLUMN group_photo_key;

CREATE TABLE member_surveys_new (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  location TEXT CHECK (location <> ''),
  political_orientation TEXT CHECK (political_orientation <> ''),
  gender TEXT CHECK (gender <> ''),
  race_ethnicity TEXT CHECK (race_ethnicity <> ''),
  phone TEXT CHECK (phone <> ''),
  heard_from TEXT CHECK (heard_from <> ''),
  referrer_first_name TEXT CHECK (referrer_first_name <> ''),
  referrer_last_name TEXT CHECK (referrer_last_name <> ''),
  submitted_at TEXT
);

INSERT INTO member_surveys_new
SELECT user_id, location, political_orientation, gender, race_ethnicity, phone,
  heard_from, referrer_first_name, referrer_last_name, submitted_at
FROM member_surveys;

DROP TABLE member_surveys;
ALTER TABLE member_surveys_new RENAME TO member_surveys;

INSERT OR IGNORE INTO user_roles (id, user_id, chapter_id, role, granted_by, created_at)
SELECT lower(hex(randomblob(16))), user_id, chapter_id, 'member', granted_by, created_at
FROM user_roles
WHERE role = 'coordinator' AND chapter_id IS NOT NULL;

CREATE TABLE user_roles_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id TEXT REFERENCES chapters(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'editor', 'member')),
  granted_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO user_roles_new
SELECT id, user_id, chapter_id, role, granted_by, created_at
FROM user_roles
WHERE role <> 'coordinator';

DROP TABLE user_roles;
ALTER TABLE user_roles_new RENAME TO user_roles;

CREATE UNIQUE INDEX idx_user_roles_global ON user_roles(user_id, role) WHERE chapter_id IS NULL;
CREATE UNIQUE INDEX idx_user_roles_chapter ON user_roles(user_id, chapter_id, role) WHERE chapter_id IS NOT NULL;
CREATE INDEX idx_user_roles_chapter_lookup ON user_roles(chapter_id);
CREATE INDEX idx_user_roles_user_lookup ON user_roles(user_id);
