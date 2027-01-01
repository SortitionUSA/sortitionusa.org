-- How long a video or podcast runs, which the library shows under its title.
-- Null for an article or book, which has no length, and for a video or podcast
-- suggested before the form asked.

ALTER TABLE library_items ADD COLUMN duration_seconds INTEGER
  CHECK (duration_seconds IS NULL OR (duration_seconds > 0 AND kind IN ('video', 'podcast')));

UPDATE library_items SET duration_seconds = 1674 WHERE id = 'ancient-invention';
UPDATE library_items SET duration_seconds = 422 WHERE id = 'deliberation-in-assemblies';
UPDATE library_items SET duration_seconds = 572 WHERE id = 'replace-politicians';
UPDATE library_items SET duration_seconds = 196 WHERE id = 'elections-bad-for-democracy';
UPDATE library_items SET duration_seconds = 590 WHERE id = 'politics-without-politicians';
UPDATE library_items SET duration_seconds = 532 WHERE id = 'la-charter-assembly';
UPDATE library_items SET duration_seconds = 2477 WHERE id = 'powerball-revolution';
UPDATE library_items SET duration_seconds = 3875 WHERE id = 'democracy-need-elections';
UPDATE library_items SET duration_seconds = 1831 WHERE id = 'connecticut-property-tax';

-- Its description names the speaker already.
UPDATE library_items SET title = 'What if we replaced politicians with randomly selected people?'
WHERE id = 'replace-politicians';

-- One more book, after whatever books are listed by the time this runs.
INSERT INTO library_items (id, kind, title, url, description, image_key, status, position, reviewed_at)
SELECT 'lottocracy-book', 'book', 'Lottocracy, by Alexander Guerrero',
  'https://global.oup.com/academic/product/lottocracy-9780198856368',
  'Guerrero argues that the trouble with modern democracy is the election itself, which rewards short-term thinking, sows division and lets the powerful take control. He makes the case for a democracy without elections, its representatives chosen by lottery. (2024)',
  'library/lottocracy-book.webp', 'approved',
  (SELECT COALESCE(MAX(position), 0) + 1 FROM library_items WHERE kind = 'book' AND status = 'approved'),
  datetime('now');
