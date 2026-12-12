-- Subscribing to the newsletter on the main website (apps/website,
-- src/pages/subscribe.astro) waits for the address's owner to confirm it:
-- the form mails a link, and only following it puts the address on the
-- mailing list. Each row is one such link, kept as the SHA-256 of its token
-- (`token_hash`), never the token itself, and good until `expires_at`.
-- `confirmed_at` is set by the conditional UPDATE that consumes it, so a link
-- confirms once.
--
-- Nothing else reads or writes this table, so it changes no other project.

CREATE TABLE newsletter_confirmations (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL CHECK (email LIKE '%_@_%'),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  confirmed_at TEXT
);
