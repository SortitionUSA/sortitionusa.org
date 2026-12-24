-- A selection chooses members at random, for the board, say: national, with no
-- chapter, or a chapter's own. It goes one way, each step a conditional UPDATE:
--
--   draft      only its admins see it, and may change or delete it
--   published  its members see it, and say whether they want to take part
--   frozen     its pool is copied into selection_pool, and can't change again
--   drawn      members of the pool hold its seats, and others are alternates
--
-- or `cancelled`, from any of the last three. The pool is copied so that nobody
-- can change their answers to suit the groups once those are shown, and the
-- draw reads the copy alone.
--
-- `features` are what members are grouped by (packages/accounts'
-- src/selections/features.ts), and a cell is one combination of their values.
-- `shares` is the percentage of seats each cell is to have, by cell, or NULL to
-- follow the pool's own makeup.
--
-- `participation` is whether the pool takes only members who said they want to
-- take part (`opt_in`), or all but those who said they don't (`opt_out`).
--
-- `residences` is where members must live to be in the pool: a JSON array of the
-- states and territories included, as member_surveys.state_code writes them, or
-- NULL for anywhere, outside the US too. The whole US is every one of them.

CREATE TABLE selections (
  id TEXT PRIMARY KEY,
  chapter_id TEXT REFERENCES chapters(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (title <> ''),
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'frozen', 'drawn', 'cancelled')),
  seats INTEGER NOT NULL DEFAULT 1 CHECK (seats > 0),
  alternates INTEGER NOT NULL DEFAULT 1 CHECK (alternates >= 0),
  features TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(features)),
  shares TEXT CHECK (json_valid(shares)),
  participation TEXT NOT NULL DEFAULT 'opt_in' CHECK (participation IN ('opt_in', 'opt_out')),
  min_age INTEGER CHECK (min_age > 0),
  min_days_member INTEGER CHECK (min_days_member > 0),
  residences TEXT CHECK (json_valid(residences)),
  exclude_board INTEGER NOT NULL DEFAULT 0 CHECK (exclude_board IN (0, 1)),
  -- Joining signed out makes a member before anyone has shown the address is
  -- theirs (users.email_verified, 0035), so without this one person could put
  -- any number of made-up members in a pool.
  confirmed_email_only INTEGER NOT NULL DEFAULT 1 CHECK (confirmed_email_only IN (0, 1)),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  published_at TEXT,
  frozen_at TEXT,
  drawn_at TEXT,
  cancelled_at TEXT,
  cancel_reason TEXT NOT NULL DEFAULT ''
);

CREATE INDEX idx_selections_chapter ON selections(chapter_id);

-- Whether someone said they want to take part, until the pool is frozen.
CREATE TABLE selection_responses (
  selection_id TEXT NOT NULL REFERENCES selections(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  taking_part INTEGER NOT NULL CHECK (taking_part IN (0, 1)),
  responded_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (selection_id, user_id)
);

-- Who was emailed an invitation. A row is written before its email is sent and
-- taken back if sending fails, so nobody is sent two and sending again reaches
-- whoever is left.
CREATE TABLE selection_invites (
  selection_id TEXT NOT NULL REFERENCES selections(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invited_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (selection_id, user_id)
);

-- The frozen pool, and what the draw and the admins after it made of each. An
-- account deleted since leaves its row, naming nobody, so the counts shown
-- stay what they were.
--
-- `outcome` is NULL for someone not drawn. An alternate who takes a removed
-- member's seat becomes `selected` and names the row they replaced, which fills
-- each vacancy at most once.
CREATE TABLE selection_pool (
  id TEXT PRIMARY KEY,
  selection_id TEXT NOT NULL REFERENCES selections(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  cell TEXT NOT NULL,
  outcome TEXT CHECK (outcome IN ('selected', 'alternate', 'removed')),
  alternate_rank INTEGER,
  replaces TEXT UNIQUE REFERENCES selection_pool(id) ON DELETE CASCADE,
  removed_from TEXT CHECK (removed_from IN ('selected', 'alternate')),
  removed_reason TEXT CHECK (removed_reason <> ''),
  removed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  removed_at TEXT,
  CHECK ((outcome IS 'removed') = (removed_from IS NOT NULL)),
  UNIQUE (selection_id, user_id)
);

-- Those drawn or removed, and the next alternate, among a pool of thousands.
CREATE INDEX idx_selection_pool_outcome
  ON selection_pool(selection_id, outcome, alternate_rank) WHERE outcome IS NOT NULL;
-- The counts, which every member who looks at a selection is shown.
CREATE INDEX idx_selection_pool_cell ON selection_pool(selection_id, cell);

-- What deleting an account looks for.
CREATE INDEX idx_selection_responses_user ON selection_responses(user_id);
CREATE INDEX idx_selection_invites_user ON selection_invites(user_id);
CREATE INDEX idx_selection_pool_user ON selection_pool(user_id);
