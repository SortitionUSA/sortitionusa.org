-- The invites the main website's invite page records (apps/website,
-- src/pages/invite.astro). The page doesn't send an invite: it opens the
-- visitor's own email, addressed to their friends, as Squarespace's "Spread
-- the Word" page did. What it keeps is who invited how many people, which
-- that page sent to a Google Sheet.
--
-- `sender_name` is the name the visitor gave, and `emails` the addresses they
-- invited, separated by ", ", as the sheet had them. The message they sent
-- isn't kept. Every text is what the visitor typed, trimmed; what reads it
-- renders text, never markup.
--
-- Nothing else reads or writes this table, so it changes no other project.

CREATE TABLE invites (
  id INTEGER PRIMARY KEY,
  sender_name TEXT NOT NULL CHECK (sender_name <> ''),
  emails TEXT NOT NULL CHECK (emails LIKE '%_@_%'),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
