-- A chapter may list its events on Luma as well as, or instead of, a Google
-- Calendar (0011): this column names its Luma calendar, whose events its page
-- embeds. apps/chapters' src/lib/events/luma.ts says what a chapter may paste
-- for it, and stores only the calendar's id.
--
-- Nullable with no default, as google_calendar_id is: NULL is none.

ALTER TABLE chapters ADD COLUMN luma_calendar_id TEXT;
