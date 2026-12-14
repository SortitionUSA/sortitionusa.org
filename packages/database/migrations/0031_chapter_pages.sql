-- What a chapter's three pages — its public one, its members' one and its admin
-- one — show that nothing held yet.
--
-- `membership` is why to join, on the public page and on the website's join page;
-- blank shows the default (packages/accounts' chapters/membershipText.ts), so a
-- chapter that never wrote one follows it. `resources` is a JSON list for the
-- members' page, checked in the app on write and again on read, as `links` is
-- (0012), and for the same reason: each holds an href.

ALTER TABLE chapters ADD COLUMN logo_key TEXT;
ALTER TABLE chapters ADD COLUMN favicon_key TEXT;
ALTER TABLE chapters ADD COLUMN website TEXT NOT NULL DEFAULT '';
ALTER TABLE chapters ADD COLUMN membership TEXT NOT NULL DEFAULT '';
ALTER TABLE chapters ADD COLUMN resources TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(resources));

-- The members' gallery. `key` is the object's in the chapter-media bucket. A photo
-- outlives the account that added it, as the chapter's.
CREATE TABLE chapter_photos (
  id TEXT PRIMARY KEY,
  chapter_id TEXT NOT NULL REFERENCES chapters (id) ON DELETE CASCADE,
  key TEXT NOT NULL UNIQUE,
  uploaded_by TEXT REFERENCES users (id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX chapter_photos_by_chapter ON chapter_photos (chapter_id, created_at);

-- A chapter's one group photo has no place of its own any more: it becomes the
-- gallery's first, so no chapter loses it.
INSERT INTO chapter_photos (id, chapter_id, key)
SELECT lower(hex(randomblob(16))), id, group_photo_key FROM chapters WHERE group_photo_key IS NOT NULL;
