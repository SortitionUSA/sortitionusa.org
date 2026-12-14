-- What /account and the new /join ask of a member beyond their names.
--
-- `users.bio` is a short bio a member writes about themselves on /account,
-- plain text, so a page that names them (the leadership page, a chapter's
-- members) can say who they are without anyone writing it for them. Empty
-- until they do. NOT NULL with a default, so rows already in flight read as
-- empty.
--
-- `teams` are the national volunteer teams a member can offer to help on,
-- from /account. Their names are fixed here; each description is the global
-- admin's to write (the main website's /admin/teams), and empty until then.
-- They are listed by name. `user_teams` is who has volunteered for which:
-- the person's own say, so it goes with their account.
--
-- `member_surveys` holds the optional questionnaire a new member is asked on
-- /join's second step, the one the Squarespace site's /members form had: each
-- answer as typed, trimmed, NULL when left blank. One row per account, the
-- latest answers; nothing is shown publicly. It is read only by people who may
-- see a member's address, as it is about the person behind it.
--
-- Someone who joins signed out isn't signed in until they follow the link
-- emailed to them, so the questionnaire right after can't be theirs by their
-- session. Joining makes their row with a one-time token instead, kept in a
-- cookie on that browser and here only as its SHA-256 (`token_hash`), good for
-- an hour (`token_expires_at`) and consumed by a conditional UPDATE when the
-- answers arrive, as every token is. `submitted_at` is NULL until they answer.

ALTER TABLE users ADD COLUMN bio TEXT NOT NULL DEFAULT '';

CREATE TABLE teams (
  id TEXT PRIMARY KEY CHECK (id <> ''),
  name TEXT NOT NULL UNIQUE CHECK (name <> ''),
  description TEXT NOT NULL DEFAULT ''
);

INSERT INTO teams (id, name) VALUES
  ('chapters', 'Chapters'),
  ('community-development', 'Community Development'),
  ('event-planning', 'Event Planning'),
  ('model-legislation', 'Model Legislation'),
  ('outreach-and-education', 'Outreach and Education'),
  ('tech', 'Tech');

CREATE TABLE user_teams (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, team_id)
);

CREATE INDEX user_teams_team ON user_teams (team_id);

CREATE TABLE member_surveys (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  location TEXT CHECK (location <> ''),
  political_orientation TEXT CHECK (political_orientation <> ''),
  gender TEXT CHECK (gender <> ''),
  race_ethnicity TEXT CHECK (race_ethnicity <> ''),
  phone TEXT CHECK (phone <> ''),
  heard_from TEXT CHECK (heard_from <> ''),
  referrer_first_name TEXT CHECK (referrer_first_name <> ''),
  referrer_last_name TEXT CHECK (referrer_last_name <> ''),
  token_hash TEXT UNIQUE,
  token_expires_at TEXT,
  submitted_at TEXT,
  CHECK ((token_hash IS NULL) = (token_expires_at IS NULL))
);
