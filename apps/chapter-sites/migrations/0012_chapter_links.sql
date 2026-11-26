-- A chapter's links elsewhere — its Signal group, its Substack, its Bluesky —
-- shown on the About page, each either public or for members only. See
-- src/lib/chapters/links.ts.
--
-- One JSON column rather than a table, because the links are saved by the
-- Design form, and that form's per-field authorization diffs the submission
-- against the chapter row before anything is read from the database (see
-- src/lib/rbac/changes.ts). A table would put the current links outside the
-- one record that comparison sees.
--
-- json_valid is the whole of the CHECK: the shape inside it — which kinds
-- exist, that every URL is https — is validated by the application on write
-- and again on read, the way meeting_location_doc is. A stored link is
-- rendered as an href, so the read-side validation is what keeps a hand-edited
-- row from putting a javascript: URL on a public page.

ALTER TABLE chapters ADD COLUMN links TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(links));
