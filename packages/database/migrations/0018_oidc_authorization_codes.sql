-- Chapters signs people in to the wiki (apps/wiki) as an OpenID Connect
-- provider. Its authorization endpoint hands the wiki a code through the
-- browser, and the wiki's server trades that code for who the person is.
--
-- A code is a credential like the others here: stored as its SHA-256 only,
-- single-use, claimed with a conditional UPDATE, and short-lived. It is bound
-- to everything the request that minted it said, so a code taken anywhere can
-- only be redeemed by the client it was issued to, at the redirect URI it was
-- issued for, by whoever holds the PKCE verifier behind `code_challenge`.
--
-- The nonce is the wiki's, echoed into the ID token so it can tell the token
-- answers its own request.
CREATE TABLE oidc_authorization_codes (
  id TEXT PRIMARY KEY, -- sha256(raw code)
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  nonce TEXT,
  consumed_at TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_oidc_codes_expires ON oidc_authorization_codes(expires_at);
