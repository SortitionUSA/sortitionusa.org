-- A personal, subscribable URL for a chapter's calendar.
--
-- Google (and Apple, and Outlook) fetch a subscribed feed from their own
-- servers, anonymously: no cookie, no session, no way to prove who asked. A
-- public chapter can therefore serve its calendar at a plain URL, because its
-- events are already readable by anyone. A members-only chapter cannot — that
-- URL would publish exactly what the chapter set `visibility` to withhold.
--
-- So the URL carries the authorization itself, one per person per chapter.
-- The row is not the whole of it: the feed route re-checks the role on every
-- fetch rather than trusting the token alone, because revoking someone's
-- membership has to stop their feed, and deleting a row they still hold the
-- URL for is not something the revoking admin would think to do.
--
-- Only sha256(raw token) is stored, matching sessions, magic_link_tokens,
-- sso_handoff_tokens and remembered_browsers. The raw value is shown to its
-- owner once, when it is minted, and is unrecoverable afterwards — losing it
-- means rotating it, which is the same trade every API key makes and the
-- reason the UI offers a regenerate button beside the URL.
--
-- One row per (user, chapter): regenerating replaces rather than accumulates,
-- so nobody can leave a trail of live URLs behind by pressing the button
-- twice.
CREATE TABLE calendar_feed_tokens (
  id TEXT PRIMARY KEY, -- sha256(raw token)
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  -- When a calendar client last fetched it. Shown to the owner as proof the
  -- subscription is live, and the only signal we have that a URL is still in
  -- use by anything.
  last_used_at TEXT
);

CREATE UNIQUE INDEX idx_calendar_feed_tokens_owner ON calendar_feed_tokens(user_id, chapter_id);
