-- The library's first articles, and three more books. 0048 seeded the rest and
-- has run in a preview, so these are rows of their own. Their images are in
-- packages/database/media/library/, as 0048's are.
--
-- The articles' images are title cards, since their own photos are other
-- people's to license.

INSERT INTO library_items (id, kind, title, url, description, image_key, status, position, reviewed_at) VALUES
  ('lottocracy', 'article', 'Aeon: The lottocracy',
   'https://aeon.co/essays/forget-voting-it-s-time-to-start-choosing-our-leaders-by-lottery',
   'Philosopher Alexander Guerrero argues that elections can''t be fixed, and that we should choose our representatives by lottery instead. (2014)',
   'library/lottocracy.webp', 'approved', 1, datetime('now')),
  ('abolishing-elections', 'article', 'Boston Review: The Case for Abolishing Elections',
   'https://www.bostonreview.net/articles/the-case-for-abolishing-elections/',
   'Nicholas Coccoma makes the case for sortition, starting with how Terry Bouricius came to it after serving in the Vermont legislature. (2022)',
   'library/abolishing-elections.webp', 'approved', 2, datetime('now')),
  ('comparing-assemblies', 'article', 'New America: Comparing Citizens’ Assemblies across the United States',
   'https://www.newamerica.org/insights/comparing-citizens-assemblies-across-the-united-states/',
   'A brief on recent citizens'' assemblies around the country, what they can do for public decisions, and what holds them back. (2024)',
   'library/comparing-assemblies.webp', 'approved', 3, datetime('now')),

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
