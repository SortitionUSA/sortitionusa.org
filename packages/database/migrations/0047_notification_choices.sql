-- Each thing an admin is emailed of is a choice of its own on /account, where
-- `notify_chapter_changes` (0030) was one for all of them. That column stays,
-- for someone joining or asking to join a chapter they administer, so code
-- deployed before this goes on reading and writing it. These are the others:
--
-- `notify_chapter_roles` is someone being given a role in such a chapter.
-- `notify_team_offers` is someone offering to take a role on a team, which
-- only global admins are told of.
--
-- Opt-out, as 0030 is. Whoever turned that one off starts with these off too,
-- since it covered them.

ALTER TABLE users ADD COLUMN notify_chapter_roles INTEGER NOT NULL DEFAULT 1
  CHECK (notify_chapter_roles IN (0, 1));
ALTER TABLE users ADD COLUMN notify_team_offers INTEGER NOT NULL DEFAULT 1
  CHECK (notify_team_offers IN (0, 1));

UPDATE users SET notify_chapter_roles = 0, notify_team_offers = 0 WHERE notify_chapter_changes = 0;
