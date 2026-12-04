-- Who has signed in to each of chapters' OpenID Connect clients — the wiki,
-- today. Chapters ends a person's wiki sessions by back-channel logout when it
-- takes something on the wiki away from them (chapters' docs/auth.md), and
-- sends one only to someone the wiki knows: the wiki answers a logout for a
-- person it has never seen with an error, indistinguishable from one worth
-- trying again.
--
-- A row is written when the token endpoint answers a sign-in. Backfilled
-- from the authorization codes already redeemed, so everyone signed in to the
-- wiki before this existed is here too; the codes themselves are short-lived
-- credentials, not a record to keep.

CREATE TABLE oidc_client_sign_ins (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  first_signed_in_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, client_id)
);

INSERT INTO oidc_client_sign_ins (user_id, client_id, first_signed_in_at)
SELECT user_id, client_id, MIN(consumed_at)
FROM oidc_authorization_codes
WHERE consumed_at IS NOT NULL
GROUP BY user_id, client_id;
