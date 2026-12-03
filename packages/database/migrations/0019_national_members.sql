-- National membership: belonging to Sortition USA as a whole, with or without
-- a chapter. It is a global `member` grant in user_roles (chapter_id NULL),
-- which the role CHECK and the global partial unique index already allow, so
-- this adds no schema. It is a role and not a column because what it lets
-- someone do (edit the wiki's general pages) is a capability, and capabilities
-- come from roles.
--
-- Every chapter member is a national member, always. Chapters' grantRole adds
-- the national grant in the same batch as any chapter grant from now on; this
-- backfills everyone who already holds a role on an active chapter. A removed
-- chapter's grants are left out: national membership edits the wiki, and a
-- membership of a chapter since closed vouches for no one. The reverse
-- doesn't follow: leaving a chapter doesn't end national membership.
--
-- Only rows are added. Deployed code reads a global grant through its role
-- table, where `member` has had no global capabilities, and isGlobalAdmin
-- checks for `admin` by name, so these rows change nothing until the code
-- that reads them deploys.

INSERT INTO user_roles (id, user_id, chapter_id, role, granted_by)
SELECT
  lower(hex(randomblob(16))),
  user_roles.user_id,
  NULL,
  'member',
  NULL
FROM user_roles
JOIN chapters ON chapters.id = user_roles.chapter_id
WHERE chapters.status = 'active'
-- A user with several chapter grants yields several rows, and one already a
-- national member yields one they hold: the global partial unique index turns
-- every row after the first into nothing.
ON CONFLICT DO NOTHING;
