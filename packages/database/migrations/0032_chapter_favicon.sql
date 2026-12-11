-- A chapter's favicon, beside its logo (0031): the object's key in the chapter-media bucket,
-- under the chapter's public/ prefix, so its site serves it to anyone and the main website's
-- chapter map can show it. Null is no favicon, the skin's standing in.
--
-- Its own migration, not a line in 0031, because 0031 had already run on preview when the
-- column was wanted, and a migration is recorded by name: an edit never reaches a database
-- that has applied it.

ALTER TABLE chapters ADD COLUMN favicon_key TEXT;
