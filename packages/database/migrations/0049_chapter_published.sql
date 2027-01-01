-- Whether a chapter's site is published. A chapter a global admin adds starts
-- unpublished: its own people and the global admins can open its site and fill
-- in its settings, and nobody else sees it there, on the main website's map or
-- on the leadership page, until a global admin publishes it.
--
-- Apart from `status`, which says whether the chapter exists at all: an
-- unpublished one resolves, signs people in and holds its place as its state's
-- chapter.
--
-- 1 by default, so every chapter there is stays public, and so does one added
-- by code deployed before this, which doesn't know to publish it.

ALTER TABLE chapters ADD COLUMN published INTEGER NOT NULL DEFAULT 1 CHECK (published IN (0, 1));
