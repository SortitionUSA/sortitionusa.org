-- Chapter goal, plus two co-chair slots that name either a member of the
-- chapter or someone who has no account here.
--
-- A slot is deliberately two columns rather than one polymorphic value. The
-- member form has to be a real foreign key: co-chairs are shown on the public
-- home page, and a copied-in name would keep naming someone after their
-- account is gone, while `ON DELETE SET NULL` retires the slot with them.
--
-- The CHECK is what keeps the two halves from both being set. Without it a
-- slot edited from "a member" to "someone else" could leave the old user id
-- behind, and every reader would then have to invent its own precedence rule
-- for which half wins. Here there is nothing to decide: at most one half is
-- ever populated.
--
-- `users.display_name` is what a member-linked slot renders as. It is set by
-- the person themselves on /account and starts empty, so a linked co-chair
-- with no name yet renders as nothing at all rather than falling back to
-- their email — publishing a member's address to anonymous visitors is not a
-- side effect a chapter admin should be able to cause by picking a name from
-- a dropdown.

ALTER TABLE users ADD COLUMN display_name TEXT NOT NULL DEFAULT '';

ALTER TABLE chapters ADD COLUMN goal TEXT NOT NULL DEFAULT '';

ALTER TABLE chapters ADD COLUMN cochair_1_user_id TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE chapters ADD COLUMN cochair_1_name TEXT NOT NULL DEFAULT ''
  CHECK (cochair_1_user_id IS NULL OR cochair_1_name = '');

ALTER TABLE chapters ADD COLUMN cochair_2_user_id TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE chapters ADD COLUMN cochair_2_name TEXT NOT NULL DEFAULT ''
  CHECK (cochair_2_user_id IS NULL OR cochair_2_name = '');
