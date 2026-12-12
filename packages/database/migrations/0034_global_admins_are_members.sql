-- Every global admin is a national member, as every chapter member is (0019).
-- grantRole adds the national grant in the same batch as a global admin grant
-- from now on; this backfills the global admins there already are, each dated
-- by their admin grant, as 0020 dated 0019's by their chapter grants. Revoking
-- global admin leaves it: stepping down isn't leaving Sortition USA.
--
-- No revoked address is asked about, as grantRole asks: revoking refuses a
-- global admin (packages/accounts' accounts/revoke.ts), grantRole refuses to
-- make a revoked address one, and the bootstrap workflow seeds one only into
-- an environment that has none.
--
-- The database deploys before the Workers, so a global admin granted in the
-- minutes between gets no national grant. Running this again picks them up:
-- it only ever adds the rows that are missing.

INSERT INTO user_roles (id, user_id, chapter_id, role, granted_by, created_at)
SELECT lower(hex(randomblob(16))), user_id, NULL, 'member', NULL, created_at
FROM user_roles
WHERE chapter_id IS NULL AND role = 'admin'
-- One already a national member yields a row they hold, which the global
-- partial unique index turns into nothing.
ON CONFLICT DO NOTHING;
