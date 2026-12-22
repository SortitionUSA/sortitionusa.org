-- What a member has done to get involved, kept with their account so it
-- follows them from device to device, and counted together on the main
-- website's /admin/metrics.
--
-- `member_checklist` is the items a member has ticked off: the members' home's
-- first steps (`home:<step>`) and the chapter start guide's (`guide:<step>`).
-- The items themselves are the website's, in its code; a row for an item the
-- site no longer lists is ignored. Unticking deletes the row.
--
-- `member_invites` is each invite a signed-in member sent from /invite: how
-- many addresses it went to, never who they were. The site sends no email for
-- an invite (it opens the member's own), so a row says the member asked to
-- send it, which is as close as the site can see.
--
-- `member_contributions` is how a member said, on /join's sign-up form, they
-- will contribute: any of volunteering, recruiting five people and donating,
-- and anything else they wrote. A row is written only for an account the
-- sign-up just made or a member already signed in, never for an address that
-- already had an account, which whoever typed it may not own.

CREATE TABLE member_checklist (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item TEXT NOT NULL CHECK (item <> ''),
  done_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, item)
);

CREATE TABLE member_invites (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipients INTEGER NOT NULL CHECK (recipients > 0),
  sent_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX member_invites_user ON member_invites (user_id);

CREATE TABLE member_contributions (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  volunteering INTEGER NOT NULL DEFAULT 0 CHECK (volunteering IN (0, 1)),
  recruiting INTEGER NOT NULL DEFAULT 0 CHECK (recruiting IN (0, 1)),
  donating INTEGER NOT NULL DEFAULT 0 CHECK (donating IN (0, 1)),
  other TEXT CHECK (other <> ''),
  answered_at TEXT NOT NULL DEFAULT (datetime('now'))
);
