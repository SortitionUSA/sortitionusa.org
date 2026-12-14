-- Whether an admin is emailed when a chapter they administer changes its
-- people — someone joins it, asks to join it, or is given a role beyond
-- membership (packages/accounts/src/accounts/chapterNotice.ts). A chapter's
-- admins and every global admin are told; "Email me when someone joins, asks
-- to join, or is given a role in a chapter I administer" on /account turns it
-- off.
--
-- Opt-out: every account, existing ones included, starts on. NOT NULL with a
-- default, so rows already in flight read as on. It is kept on every account
-- rather than only admins', so someone made an admin later starts with it on
-- unless they turned it off before.

ALTER TABLE users ADD COLUMN notify_chapter_changes INTEGER NOT NULL DEFAULT 1
  CHECK (notify_chapter_changes IN (0, 1));
