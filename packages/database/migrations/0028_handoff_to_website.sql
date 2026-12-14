-- A handoff can carry a sign-in to the main website (apps/website) as well as
-- to a chapter: the website now serves the global admin pages and /join, and
-- signs people in the way a chapter does, by redeeming a handoff minted on the
-- accounts host (apps/chapters' docs/auth.md).
--
-- `target_site` names a destination that isn't a chapter. A token has exactly
-- one destination: a chapter's id, or `website`. Each side redeems only a
-- token naming itself, so one minted for the website can't sign anyone in on
-- a chapter, nor the reverse. Rows from before this column name a chapter, as
-- every handoff did; the CHECK holds them to it.
--
-- SQLite can't add a table CHECK with ALTER TABLE, so the column's own CHECK
-- admits only `website`, and the code always writes exactly one of the two.

ALTER TABLE sso_handoff_tokens ADD COLUMN target_site TEXT CHECK (target_site = 'website');
