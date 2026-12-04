-- Dates national grants for the member list on the global host (chapters'
-- /admin/members), which shows when each member joined.
--
-- 0019 dated every backfilled national grant by when it ran, so a member
-- since 2024 would read as joining the day it deployed. A chapter member has
-- been a national member since their first grant on an active chapter (the
-- same grants 0019 backfilled from), so any national grant later than that is
-- moved back to it. Only ever earlier: a date this can't improve on is left.
-- Only dates change, which no deployed code reads.
UPDATE user_roles AS national
SET created_at = (
  SELECT MIN(chapter_grant.created_at)
  FROM user_roles AS chapter_grant
  JOIN chapters ON chapters.id = chapter_grant.chapter_id
  WHERE chapter_grant.user_id = national.user_id AND chapters.status = 'active'
)
WHERE national.chapter_id IS NULL
  AND national.role = 'member'
  AND EXISTS (
    SELECT 1
    FROM user_roles AS chapter_grant
    JOIN chapters ON chapters.id = chapter_grant.chapter_id
    WHERE chapter_grant.user_id = national.user_id
      AND chapters.status = 'active'
      AND chapter_grant.created_at < national.created_at
  );

