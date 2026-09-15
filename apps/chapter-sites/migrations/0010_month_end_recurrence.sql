-- Adds 'month_end' to recurrence_anchor, and moves the events that need it.
--
-- The calendar feed now publishes an RRULE instead of a list of dates it
-- expanded itself, so every pattern this table can hold has to have an RRULE
-- that means the same thing. One didn't. A date-anchored series starting on
-- the 29th, 30th or 31st was clamped to the last day of a short month by
-- expandOccurrences, while the RRULE that says the same thing --
-- BYMONTHDAY=31 -- skips that month entirely. The site would have shown a
-- February meeting that nobody's subscribed calendar did.
--
-- 'month_end' is BYMONTHDAY=-1: the last day of every month, whatever its
-- length. For a series on the 31st that is exactly what the clamping already
-- produced. For one on the 29th or 30th it is not -- those now fall on the
-- 30th or 31st in the longer months rather than staying put -- and there is no
-- RRULE that keeps them where they were. Moving them is the smaller surprise:
-- the alternative is a series whose subscribed copy silently disagrees with
-- the website twelve times a year.
--
-- SQLite cannot widen a CHECK constraint in place, so the table is rebuilt.
-- Foreign keys are off inside a migration transaction by default in D1; the
-- table is recreated with the same references either way.

CREATE TABLE events_new (
  id TEXT PRIMARY KEY,
  chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  recurrence_type TEXT NOT NULL DEFAULT 'none' CHECK (recurrence_type IN ('none', 'monthly', 'quarterly')),
  -- Only meaningful when recurrence_type != 'none'. Each value names a rule
  -- with one RRULE spelling and no second interpretation:
  --   'date'      => BYMONTHDAY=<day of start_date>, which the write path
  --                  holds to 1-28 so that no month can be missing it
  --   'weekday'   => BYDAY=<recurrence_ordinal><recurrence_weekday>
  --   'month_end' => BYMONTHDAY=-1, the last day of the month
  recurrence_anchor TEXT NOT NULL DEFAULT 'date' CHECK (recurrence_anchor IN ('date', 'weekday', 'month_end')),
  recurrence_weekday INTEGER CHECK (recurrence_weekday BETWEEN 0 AND 6),
  recurrence_ordinal INTEGER CHECK (recurrence_ordinal IN (1, 2, 3, 4, -1)),
  recurrence_end_date TEXT,
  start_date TEXT NOT NULL, -- YYYY-MM-DD, wall-clock in chapter timezone
  start_time TEXT NOT NULL, -- HH:MM, wall-clock in chapter timezone
  duration_minutes INTEGER NOT NULL DEFAULT 60,
  location_type TEXT NOT NULL DEFAULT 'custom' CHECK (location_type IN ('custom', 'meeting_location')),
  location_text TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'canceled')),
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO events_new
SELECT
  id, chapter_id, title, description, recurrence_type,
  CASE
    WHEN recurrence_type != 'none'
     AND recurrence_anchor = 'date'
     AND CAST(substr(start_date, 9, 2) AS INTEGER) > 28
    THEN 'month_end'
    ELSE recurrence_anchor
  END,
  recurrence_weekday, recurrence_ordinal, recurrence_end_date,
  start_date, start_time, duration_minutes, location_type, location_text,
  status, created_by, created_at, updated_at
FROM events;

DROP TABLE events;
ALTER TABLE events_new RENAME TO events;

CREATE INDEX idx_events_chapter_status ON events(chapter_id, status);
