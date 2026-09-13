-- A chapter's level: Sortition USA's assessment of how far along it is.
-- Rendered on the chapter map and on the chapter's own Design form. See
-- src/lib/chapters/levels.ts.
--
-- Unlike every other column on this form, a chapter does not set this about
-- itself. `chapter.level.edit` is granted to the global admin row and to no
-- chapter role, so a chapter admin reads their level and cannot write it --
-- the column is the organization's view of the chapter, not the chapter's.
--
-- 'unassessed' is a real value rather than the '' this schema uses elsewhere
-- for an absent one (chapters.state_code, chapters.goal). The difference is
-- what the two are recording: a state is a fact that may not be known yet,
-- while a level is a standing every chapter has from the moment it exists,
-- and "nobody has assessed this one" is one of them. Spelling it out also
-- keeps the write path unambiguous -- every option the Design form can submit
-- has a non-empty value, so a NULL arriving at the action means the control
-- was never rendered, which is exactly what happens for a reader who may not
-- edit it.
--
-- The CHECK freezes the list, as migration 0007 does for state_code: these
-- are our own categories rather than someone else's data release, and a level
-- the app has no entry for would render as nothing on a map whose job is to
-- show it. src/lib/chapters/levels.ts mirrors this list, and
-- tests/unit/levels.spec.ts reads this file back to keep the two in step.

ALTER TABLE chapters ADD COLUMN chapter_level TEXT NOT NULL DEFAULT 'unassessed'
  CHECK (chapter_level IN ('unassessed', 'starting', 'established', 'leading', 'local_partner'));
