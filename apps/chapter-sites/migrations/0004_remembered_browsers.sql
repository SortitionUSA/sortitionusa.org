-- Lets a magic link skip the sign-in confirmation on a browser that has
-- already logged in as the same account.
--
-- Redemption is a GET carrying a bearer token, so it proves only that someone
-- opened the URL — never that the person holding the browser is the person
-- who requested the link. That gap is login CSRF: an attacker requests a link
-- for their *own* account, doesn't follow it, and gets a victim to open it.
-- /api/auth/verify therefore confirms before establishing any session, and
-- this table is what buys the confirmation back for returning visitors: if
-- the browser presents a cookie we previously issued to the same user, it has
-- already proven that association once, so the click is redundant.
--
-- The cookie holds an opaque random token and only its SHA-256 lands here,
-- matching sessions/magic_link_tokens/sso_handoff_tokens. Deliberately *not*
-- a plaintext user id: this value now decides whether a security prompt is
-- shown, so it must not be forgeable by anything that can write a cookie, and
-- a permanent cookie should not carry a stable account identifier either.
--
-- Not a credential on its own. Presenting one only waives a confirmation
-- step for a specific user's link — redemption still requires that user's
-- token, which is delivered to that user's inbox.
CREATE TABLE remembered_browsers (
  id TEXT PRIMARY KEY, -- sha256(raw cookie token)
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_remembered_browsers_user ON remembered_browsers(user_id);
