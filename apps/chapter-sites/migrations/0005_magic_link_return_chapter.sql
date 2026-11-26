-- All authentication now happens on the global admin host: a chapter's /login
-- and /signup redirect to local.<root>, and the browser is handed back to the
-- chapter afterwards (see docs/auth.md, "Session alignment").
--
-- That return trip has to survive the email round trip, because a link may be
-- opened minutes later in a different browser on a different device — a cookie
-- on the global host would not be there. So the chapter to return to is
-- recorded on the token itself.
--
-- Deliberately not reusing chapter_id: for a signup that column already means
-- "the chapter being joined", which drives membership creation. A login link
-- returning to a chapter grants nothing there, and conflating the two would
-- make a login token look like a join.
ALTER TABLE magic_link_tokens
  ADD COLUMN return_chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL;
