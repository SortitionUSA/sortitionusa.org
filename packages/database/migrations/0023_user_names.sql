-- A person's first and last name, asked for when they become a member (chapters'
-- /join) and editable on /account. The name shown publicly — on the wiki, as a
-- co-chair — stays display_name, which the same form fills from them unless the
-- person writes their own. Empty for everyone who joined before this, and for
-- an account made by a grant, until they set them.

ALTER TABLE users ADD COLUMN first_name TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN last_name TEXT NOT NULL DEFAULT '';
