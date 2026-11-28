-- Which account, if any, a person on the website's leadership page is. A
-- person and an account were unconnected: the same human could be a `people`
-- row and a `users` row with nothing saying so.
--
-- Optional, since an advisor who never signs in to a chapter site has no
-- account to point at. Unique, since one account is at most one person. Set
-- by hand: `people` holds no email, so there is nothing to match on safely.
--
-- ON DELETE SET NULL, as for chapters' co-chair slots (0006): an account
-- going away unlinks the person rather than removing them from the page.
-- The link lets a page show a linked account's photo wherever that account
-- appears, such as beside a chapter's co-chairs; the email it also reaches
-- stays out of any page.

ALTER TABLE people ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX idx_people_user ON people (user_id) WHERE user_id IS NOT NULL;
