-- Whether the account's owner has followed a magic link mailed to its
-- address. Every sign-in is one, so markUserLoggedIn sets it with
-- last_login_at (apps/chapters/docs/data-model.md, `users`).
--
-- NOT NULL with a default of 0, so rows already in flight read as unverified,
-- and the UPDATE below marks verified every account that has ever signed in,
-- which is exactly the ones whose address was proven. Code deployed before
-- this migration doesn't set it, so an account first signing in between the
-- migration and its project's deploy stays 0 until its next sign-in.

ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0
  CHECK (email_verified IN (0, 1));

UPDATE users SET email_verified = 1 WHERE last_login_at IS NOT NULL;
