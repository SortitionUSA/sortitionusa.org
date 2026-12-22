-- The library's first articles, and three more books. 0048 seeded the rest and
-- has run in a preview, so these are rows of their own.
--
-- An article has no image: the library draws its title as a card instead. 0048
-- required one of every item, so the table is rebuilt to require it of the
-- other kinds and refuse it for an article. SQLite can't change a CHECK in place.

CREATE TABLE library_items_new (
  id TEXT PRIMARY KEY CHECK (id <> ''),
  kind TEXT NOT NULL CHECK (kind IN ('video', 'podcast', 'article', 'book')),
  title TEXT NOT NULL CHECK (title <> ''),
  url TEXT NOT NULL CHECK (url LIKE 'https://%'),
  description TEXT NOT NULL CHECK (description <> ''),
  image_key TEXT UNIQUE
    CHECK (image_key GLOB 'library/[a-z0-9]*.[a-z]*' AND image_key NOT GLOB '*..*' AND image_key NOT GLOB 'library/*/*')
    CHECK ((kind = 'article') = (image_key IS NULL)),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved')),
  position INTEGER CHECK ((status = 'approved') = (position IS NOT NULL)),
  submitted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT
);
INSERT INTO library_items_new
  (id, kind, title, url, description, image_key, status, position,
  submitted_by, submitted_at, reviewed_by, reviewed_at)
SELECT id, kind, title, url, description, CASE WHEN kind <> 'article' THEN image_key END, status, position,
  submitted_by, submitted_at, reviewed_by, reviewed_at
FROM library_items;
DROP TABLE library_items;
ALTER TABLE library_items_new RENAME TO library_items;
CREATE INDEX idx_library_items_listed ON library_items(status, kind, position);
CREATE INDEX idx_library_items_waiting ON library_items(submitted_by) WHERE status = 'pending';

INSERT INTO library_items (id, kind, title, url, description, image_key, status, position, reviewed_at) VALUES
  ('lottocracy', 'article', 'Aeon: The lottocracy',
   'https://aeon.co/essays/forget-voting-it-s-time-to-start-choosing-our-leaders-by-lottery',
   'Philosopher Alexander Guerrero argues that elections can''t be fixed, and that we should choose our representatives by lottery instead. (2014)',
   NULL, 'approved', 1, datetime('now')),
  ('abolishing-elections', 'article', 'Boston Review: The Case for Abolishing Elections',
   'https://www.bostonreview.net/articles/the-case-for-abolishing-elections/',
   'Nicholas Coccoma makes the case for sortition, starting with how Terry Bouricius came to it after serving in the Vermont legislature. (2022)',
   NULL, 'approved', 2, datetime('now')),
  ('comparing-assemblies', 'article', 'New America: Comparing Citizens’ Assemblies across the United States',
   'https://www.newamerica.org/insights/comparing-citizens-assemblies-across-the-united-states/',
   'A brief on recent citizens'' assemblies around the country, what they can do for public decisions, and what holds them back. (2024)',
   NULL, 'approved', 3, datetime('now')),

  ('politics-without-politicians-book', 'book', 'Politics Without Politicians, by Hélène Landemore',
   'https://www.penguinrandomhouse.com/books/730879/politics-without-politicians-by-helene-landemore/',
   'Landemore argues that it is electoral politics that is broken, not democracy. Drawing on ancient Athens and today''s citizens'' assemblies, she makes the case for civic lotteries that choose everyday people to govern for a time, in place of career politicians. (2026)',
   'library/politics-without-politicians-book.webp', 'approved', 4, datetime('now')),
  ('open-democracy', 'book', 'Open Democracy, by Hélène Landemore',
   'https://press.princeton.edu/books/hardcover/9780691181998/open-democracy',
   'Landemore''s earlier, more scholarly book sets out a model of democracy that opens power to ordinary citizens, and asks how it could make government more inclusive, responsive and accountable. (2020)',
   'library/open-democracy.webp', 'approved', 5, datetime('now')),
  ('against-elections', 'book', 'Against Elections, by David Van Reybrouck',
   'https://www.sevenstories.com/books/4061-against-elections',
   'Van Reybrouck argues that elections were designed as much to keep power with the few as to give the people a voice, and that choosing citizens by lot can bring democracy back to life. Translated by Liz Waters, with an introduction by Kofi Annan.',
   'library/against-elections.webp', 'approved', 6, datetime('now'));
