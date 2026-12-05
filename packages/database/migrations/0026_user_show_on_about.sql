-- Whether a member is shown among their chapter's members — by photo and
-- public name in the list on About, by photo in the stack on the home page —
-- "Show my chapter membership publicly" on /account. Both pages are public on
-- a public chapter, so this is whether anyone may see that they belong. A
-- member who says no is counted ("and three more", "+3"), not shown.
--
-- Opt-out: every account, existing ones included, starts shown. NOT NULL with
-- a default, so rows already in flight read as shown.
--
-- It is about those two alone. The co-chair picker still lists every member,
-- and a member named as a co-chair is still named as one.

ALTER TABLE users ADD COLUMN show_on_about INTEGER NOT NULL DEFAULT 1 CHECK (show_on_about IN (0, 1));
