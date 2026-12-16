-- Drop chapters.meeting_location_doc, a rich-text document no page shows or
-- edits. The rich-text schema, renderer and editor it was written for are
-- removed with it.

ALTER TABLE chapters DROP COLUMN meeting_location_doc;
