-- A chapter's chairs become a role, `chair`, held in user_roles like every
-- other, in place of the two co-chair slots on `chapters`. Who chairs a
-- chapter is then said in one place, by the same grants that say who
-- administers it, and nothing has to keep a slot and a grant in step.
--
-- A chair can do all an admin can (packages/accounts' rbac/capabilities.ts),
-- and holds `chair` instead of `admin`: someone is one position in a chapter,
-- one role. A chapter has two chairs at most, held by the statement that
-- makes one (packages/accounts' db/roles.ts, setPositionStatements), as a
-- condition of its insert. Only a chapter has chairs, so the CHECK refuses a
-- global one.
--
-- user_roles is rebuilt for its CHECK. Each slot's holder becomes a chair if
-- they hold a role in the chapter, as the slot's writer required; their
-- other roles there go, as a change of position takes them.

CREATE TABLE user_roles_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id TEXT REFERENCES chapters(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('chair', 'admin', 'editor', 'member')),
  granted_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (role <> 'chair' OR chapter_id IS NOT NULL)
);

INSERT INTO user_roles_new SELECT id, user_id, chapter_id, role, granted_by, created_at FROM user_roles;

DROP TABLE user_roles;
ALTER TABLE user_roles_new RENAME TO user_roles;

CREATE UNIQUE INDEX idx_user_roles_global ON user_roles(user_id, role) WHERE chapter_id IS NULL;
CREATE UNIQUE INDEX idx_user_roles_chapter ON user_roles(user_id, chapter_id, role) WHERE chapter_id IS NOT NULL;
-- On the role too, as a chapter's chairs and admins are looked up by it.
CREATE INDEX idx_user_roles_chapter_lookup ON user_roles(chapter_id, role);
CREATE INDEX idx_user_roles_user_lookup ON user_roles(user_id);

CREATE TABLE seated AS
SELECT chapter_id, user_id
FROM (SELECT id AS chapter_id, cochair_1_user_id AS user_id FROM chapters
      UNION SELECT id, cochair_2_user_id FROM chapters) AS slot
WHERE user_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = slot.user_id
                                         AND user_roles.chapter_id = slot.chapter_id);

INSERT INTO user_roles (id, user_id, chapter_id, role, granted_by, created_at)
SELECT lower(hex(randomblob(16))), seated.user_id, seated.chapter_id, 'chair',
       (SELECT granted_by FROM user_roles held
        WHERE held.user_id = seated.user_id AND held.chapter_id = seated.chapter_id
        ORDER BY held.created_at LIMIT 1),
       (SELECT MIN(created_at) FROM user_roles held
        WHERE held.user_id = seated.user_id AND held.chapter_id = seated.chapter_id)
FROM seated;

DELETE FROM user_roles
WHERE role <> 'chair'
  AND EXISTS (SELECT 1 FROM seated WHERE seated.user_id = user_roles.user_id
                                     AND seated.chapter_id = user_roles.chapter_id);

DROP TABLE seated;

ALTER TABLE chapters DROP COLUMN cochair_1_user_id;
ALTER TABLE chapters DROP COLUMN cochair_2_user_id;
