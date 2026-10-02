-- A chapter's events now live on a Google Calendar rather than in the
-- `events` table: this column names which one. See
-- src/lib/events/googleCalendar.ts for the link formats accepted and the
-- reachability check run before a value is ever stored here.
--
-- Nullable with no default, unlike state_code/goal's "" for absent: an empty
-- string would be a calendar id the parser has to special-case rather than
-- "not configured yet", and every write path already treats the column as
-- optional (ChapterDesignUpdate's `googleCalendarId?: string | null`).
--
-- No CHECK: the id's shape is validated at the application layer, where the
-- reachability fetch already has to happen and a constraint here could only
-- ever repeat that validation less completely.

ALTER TABLE chapters ADD COLUMN google_calendar_id TEXT;
