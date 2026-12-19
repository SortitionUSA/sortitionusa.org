-- `users.show_on_about` was one switch for whether someone's photo, handle and
-- bio were shown. The three visibilities (0042) took it over, carrying over
-- each person's choice, and nothing reads it once every project is deployed
-- with them. Its CHECK is its own, so SQLite drops it with the column.

ALTER TABLE users DROP COLUMN show_on_about;
