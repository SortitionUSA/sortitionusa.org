-- A chair is one of the chapter's people: an admin holding a co-chair slot
-- (packages/accounts/src/db/roles.ts, CHAPTER_POSITIONS), shown by the public
-- name on their own account. The plain-text form of a slot, a name typed in
-- for someone with no account here, is retired with this: a name stored on
-- the chapter is a second copy of a person that nothing keeps true, and the
-- import that wrote most of them now makes chairs from email addresses.
--
-- Whatever names a slot still holds go with the columns; a chapter whose
-- chairs were named that way shows none until they are made chairs by
-- account. Each column's CHECK is its own, so SQLite drops it with the column
-- and the table needs no rebuild.

ALTER TABLE chapters DROP COLUMN cochair_1_name;
ALTER TABLE chapters DROP COLUMN cochair_2_name;
