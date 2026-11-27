-- Replace the free-form HTML meeting-location field with a validated
-- ProseMirror-style JSON document (see src/lib/richtext/).
--
-- The old column held raw HTML that was rendered verbatim into the page, so
-- anyone with `chapter.content.edit` could inject script. Existing values are
-- migrated as literal *text* inside a single paragraph: whatever markup they
-- contained is preserved for the operator to see and re-edit, but it is
-- escaped at render time rather than executed.

ALTER TABLE chapters ADD COLUMN meeting_location_doc TEXT NOT NULL DEFAULT '';

UPDATE chapters
SET meeting_location_doc = json_object(
  'type', 'doc',
  'content', json_array(
    json_object(
      'type', 'paragraph',
      'content', json_array(
        json_object('type', 'text', 'text', meeting_location_content)
      )
    )
  )
)
WHERE meeting_location_content IS NOT NULL AND meeting_location_content != '';

ALTER TABLE chapters DROP COLUMN meeting_location_content;
