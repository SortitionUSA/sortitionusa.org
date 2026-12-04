-- A record of each national membership a global admin revoked, which is also
-- the block that keeps the address out: while a row for its key stands
-- unlifted, the address can't sign up, log in, or be granted a role
-- (chapters' lib/accounts/blocks.ts and lib/accounts/revoke.ts).
--
-- `email_key` is the address with any +tag removed and googlemail.com read as
-- gmail.com, so one inbox's endless name+anything@ addresses are blocked
-- together; the application computes it (emailBlockKey) and every lookup
-- matches it exactly. `email` is the address
-- actually revoked, kept as it was.
--
-- `user_id` is SET NULL rather than CASCADE: the record and the block outlive
-- the account, or deleting the account would be the way to lift the block.
-- Lifting is recorded rather than deleting the row, so the history stays.
-- At most one row per key stands unlifted (the unique index): a key that is
-- blocked is blocked once.
--
-- A new table, so nothing deployed reads or writes it.

CREATE TABLE membership_revocations (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  email_key TEXT NOT NULL,
  revoked_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  revoked_at TEXT NOT NULL DEFAULT (datetime('now')),
  lifted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  lifted_at TEXT
);

CREATE UNIQUE INDEX idx_membership_revocations_blocking ON membership_revocations(email_key) WHERE lifted_at IS NULL;
