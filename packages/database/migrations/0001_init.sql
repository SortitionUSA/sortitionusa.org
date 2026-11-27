-- Initial schema for local-chapter-sites.
-- SQLite (D1) dialect.

CREATE TABLE chapters (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  group_photo_key TEXT,
  timezone TEXT NOT NULL DEFAULT 'America/New_York',
  accepting_members INTEGER NOT NULL DEFAULT 0 CHECK (accepting_members IN (0, 1)),
  requires_approval INTEGER NOT NULL DEFAULT 0 CHECK (requires_approval IN (0, 1)),
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'members_only')),
  meeting_location_content TEXT NOT NULL DEFAULT '',
  theme_accent_key TEXT NOT NULL DEFAULT 'default',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'removed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_chapters_status ON chapters(status);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);

-- Sessions are host-scoped: a session issued while browsing dc.sortitionusa.org
-- is only ever valid for that exact host. Cross-subdomain access goes through
-- the sso_handoff_tokens flow below, never a shared/root-domain cookie.
CREATE TABLE sessions (
  id TEXT PRIMARY KEY, -- sha256(raw session token)
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  host TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);

CREATE TABLE magic_link_tokens (
  id TEXT PRIMARY KEY, -- sha256(raw token)
  email TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('login', 'signup')),
  chapter_id TEXT REFERENCES chapters(id) ON DELETE CASCADE,
  consumed_at TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_magic_link_email_purpose ON magic_link_tokens(email, purpose);
CREATE INDEX idx_magic_link_expires ON magic_link_tokens(expires_at);

-- chapter_id NULL => global scope (Global Admin). A plain UNIQUE index does not
-- dedupe NULLs against each other in SQLite, so global and chapter-scoped grants
-- each get their own partial unique index.
CREATE TABLE user_roles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id TEXT REFERENCES chapters(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'coordinator', 'editor', 'member')),
  granted_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX idx_user_roles_global ON user_roles(user_id, role) WHERE chapter_id IS NULL;
CREATE UNIQUE INDEX idx_user_roles_chapter ON user_roles(user_id, chapter_id, role) WHERE chapter_id IS NOT NULL;
CREATE INDEX idx_user_roles_chapter_lookup ON user_roles(chapter_id);
CREATE INDEX idx_user_roles_user_lookup ON user_roles(user_id);

CREATE TABLE membership_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'denied')),
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  decided_at TEXT,
  decided_by TEXT REFERENCES users(id)
);

CREATE INDEX idx_membership_requests_pending ON membership_requests(chapter_id, status);
CREATE UNIQUE INDEX idx_membership_requests_open ON membership_requests(user_id, chapter_id) WHERE status = 'pending';

CREATE TABLE events (
  id TEXT PRIMARY KEY,
  chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  recurrence_type TEXT NOT NULL DEFAULT 'none' CHECK (recurrence_type IN ('none', 'monthly', 'quarterly')),
  -- Only meaningful when recurrence_type != 'none'.
  --   'date'    => repeat on the same day-of-month as start_date (clamped at month end)
  --   'weekday' => repeat on the Nth (or last) weekday of the month, per
  --                recurrence_weekday / recurrence_ordinal
  recurrence_anchor TEXT NOT NULL DEFAULT 'date' CHECK (recurrence_anchor IN ('date', 'weekday')),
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

CREATE INDEX idx_events_chapter_status ON events(chapter_id, status);

-- Short-lived, single-use tokens that let a user already recognized on one
-- subdomain (typically local.sortitionusa.org) obtain a session on another
-- subdomain without re-entering their email. Never a substitute for a real
-- session; consumed immediately on use.
CREATE TABLE sso_handoff_tokens (
  id TEXT PRIMARY KEY, -- sha256(raw token)
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_chapter_id TEXT REFERENCES chapters(id) ON DELETE CASCADE,
  consumed_at TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_sso_handoff_expires ON sso_handoff_tokens(expires_at);

-- Only ever written to when the Worker is launched with
-- ENABLE_DEV_TENANT_HEADER=true (local dev / Playwright e2e only — see
-- src/middleware.ts). Lets e2e tests retrieve a magic-link's raw token
-- without a real email provider, since only the token's hash is ever stored
-- in magic_link_tokens. Never populated, and its read route always 404s,
-- when that flag is unset — i.e. in every real deployment.
CREATE TABLE dev_magic_link_debug (
  email TEXT NOT NULL,
  purpose TEXT NOT NULL,
  raw_token TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (email, purpose)
);
