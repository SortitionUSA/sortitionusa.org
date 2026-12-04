-- Whether a member is shown among their chapter's members on its About page,
-- by their photo and public name — "Show my chapter membership publicly" on
-- /account. About is public on a public chapter, so this is whether anyone may
-- see that they belong. A member who says no is counted ("and 3 more"), not
-- shown.
--
-- Opt-out: every account, existing ones included, starts shown. NOT NULL with
-- a default, so rows already in flight read as shown.
--
-- It is about the About page's list alone. The co-chair picker still lists
-- every member, and a member named as a co-chair is still named as one.

ALTER TABLE users ADD COLUMN show_on_about INTEGER NOT NULL DEFAULT 1 CHECK (show_on_about IN (0, 1));
