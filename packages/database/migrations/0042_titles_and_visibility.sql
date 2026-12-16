-- The leadership page is made from accounts: who leads Sortition USA is said by
-- the titles and roles their accounts hold, and what the page says of them is
-- their own photo, handle and bio. Three things an account didn't have:
--
-- `titles` are the organization's offices, which grant no authority — that is
-- user_roles' — and are named on the leadership page in `position` order.
-- `user_titles` is who holds them, given by a global admin on the main
-- website's /admin/people. Someone may hold several, and several people may
-- hold one (Board Member).
--
-- `users.photo_visibility`, `handle_visibility` and `bio_visibility` are who
-- may see each of those: everyone, national members, or only the admins who
-- administer the person. They replace `show_on_about`, one switch for all of
-- it, which nothing reads after this; it stays until the code before this is
-- gone. Someone who had switched it off chose to be shown to nobody but
-- admins, so each of the three starts there for them. Any other chair of a
-- public chapter is named on its page already, so their handle starts public.
--
-- `users.show_on_leadership` is the person's own consent to appear on the
-- leadership page, 0 until they give it on /account — except for the three
-- staff given titles below, who are on the page now and start opted in.
--
-- The staff the page had as `people` rows become their accounts': the row is
-- linked to the account (0016) where it wasn't, and gives it the photo, bio
-- and handle the account lacks, and the title. An unlinked row is matched by
-- name, and only to the one account of that name holding an admin's or
-- chair's role, since anyone can call themselves anything.

CREATE TABLE titles (
  id TEXT PRIMARY KEY CHECK (id <> ''),
  name TEXT NOT NULL UNIQUE CHECK (name <> ''),
  position INTEGER NOT NULL UNIQUE CHECK (position > 0)
);

INSERT INTO titles (id, name, position) VALUES
  ('executive-director', 'Executive Director', 1),
  ('secretary', 'Secretary', 2),
  ('treasurer', 'Treasurer', 3),
  ('board-chair', 'Board Chair', 4),
  ('board-member', 'Board Member', 5);

CREATE TABLE user_titles (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title_id TEXT NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
  assigned_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, title_id)
);

CREATE INDEX idx_user_titles_title ON user_titles(title_id);

ALTER TABLE users ADD COLUMN photo_visibility TEXT NOT NULL DEFAULT 'public'
  CHECK (photo_visibility IN ('public', 'members', 'admins'));
ALTER TABLE users ADD COLUMN handle_visibility TEXT NOT NULL DEFAULT 'members'
  CHECK (handle_visibility IN ('public', 'members', 'admins'));
ALTER TABLE users ADD COLUMN bio_visibility TEXT NOT NULL DEFAULT 'members'
  CHECK (bio_visibility IN ('public', 'members', 'admins'));
ALTER TABLE users ADD COLUMN show_on_leadership INTEGER NOT NULL DEFAULT 0
  CHECK (show_on_leadership IN (0, 1));

UPDATE users
SET photo_visibility = 'admins', handle_visibility = 'admins', bio_visibility = 'admins'
WHERE show_on_about = 0;

UPDATE users SET handle_visibility = 'public'
WHERE show_on_about = 1
  AND id IN (SELECT user_roles.user_id
             FROM user_roles JOIN chapters ON chapters.id = user_roles.chapter_id
             WHERE user_roles.role = 'chair' AND chapters.status = 'active' AND chapters.visibility = 'public');

CREATE TABLE named_staff AS
SELECT people.id AS person_id, users.id AS user_id
FROM people
JOIN users ON lower(trim(users.display_name)) = lower(people.name)
           OR lower(trim(users.first_name) || ' ' || trim(users.last_name)) = lower(people.name)
WHERE people.section = 'staff' AND people.user_id IS NULL
  AND EXISTS (SELECT 1 FROM user_roles
              WHERE user_roles.user_id = users.id AND user_roles.role IN ('admin', 'chair'));

-- IGNORE leaves the row unlinked if its account is another person's already.
UPDATE OR IGNORE people
SET user_id = (SELECT user_id FROM named_staff WHERE person_id = people.id)
WHERE (SELECT COUNT(*) FROM named_staff WHERE person_id = people.id) = 1;

DROP TABLE named_staff;

UPDATE users
SET bio = CASE WHEN trim(users.bio) = '' THEN staff.bio ELSE users.bio END,
    display_name = CASE WHEN trim(users.display_name) = '' THEN staff.name ELSE users.display_name END,
    -- A name with `..` is one photo_key's CHECK refuses (0025).
    photo_key = COALESCE(users.photo_key, CASE WHEN staff.photo NOT GLOB '*..*' THEN 'people/' || staff.photo END)
FROM people AS staff
WHERE staff.user_id = users.id AND staff.section = 'staff';

INSERT INTO user_titles (user_id, title_id)
SELECT people.user_id, held.title_id
FROM (SELECT 'leonora-camner' AS person_id, 'executive-director' AS title_id
      UNION ALL SELECT 'ian-troesoyer', 'secretary'
      UNION ALL SELECT 'ethan-mccutchen', 'treasurer') AS held
JOIN people ON people.id = held.person_id
WHERE people.user_id IS NOT NULL;

-- Only those three hold a title yet.
UPDATE users SET show_on_leadership = 1 WHERE id IN (SELECT user_id FROM user_titles);
