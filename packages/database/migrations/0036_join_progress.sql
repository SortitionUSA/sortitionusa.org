-- How far a member who signed up on the main website's /join has got
-- (apps/website/README.md, "Joining"). A row is a sign-up whose questionnaire
-- (`member_surveys`) is not yet answered or skipped: /join makes it when the
-- sign-up form makes the member, and deletes it on the welcome's Submit or
-- Skip. Until then, every sign-in by an emailed link goes on to that welcome
-- (apps/chapters/docs/auth.md, "Signing up").
--
-- Only a first join makes one: a member joining a chapter later is offered
-- the questionnaire again, but not held to it. A member with no row has no
-- join to resume.
--
-- `chapter_id` is the chapter the sign-up was for, if any, so the welcome
-- resumes for it; a chapter deleted since leaves the join national.

CREATE TABLE join_progress (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
  started_at TEXT NOT NULL DEFAULT (datetime('now'))
);
