-- Nine more videos, those hopefordemocracy.org lists that the library lacked,
-- after whatever videos are listed by the time this runs; and one fewer, David
-- Van Reybrouck's. Its image stays in media/library/, since 0050 names it.

DELETE FROM library_items WHERE id = 'elections-bad-for-democracy';

WITH
  listed(last) AS (
    SELECT COALESCE(MAX(position), 0) FROM library_items WHERE kind = 'video' AND status = 'approved'
  ),
  added(nth, id, title, url, seconds, image, description) AS (VALUES
    (1, 'democratic-lotteries', 'What are Democratic Lotteries?',
     'https://www.youtube.com/watch?v=KY1eqkJ9rvo', 176, 'library/democratic-lotteries.webp',
     'Healthy Democracy explains how a lottery can bring together a panel of everyday people that reflects its whole community.'),
    (2, 'explaining-citizens-assembly', 'Explaining the Citizens’ Assembly',
     'https://www.youtube.com/watch?v=uDb_Auvf6i4', 166, 'library/explaining-citizens-assembly.webp',
     'Claudia Chwalisz of DemocracyNext explains how citizens'' assemblies work, and the thinking behind them, in a clip from the Carnegie Council.'),
    (3, 'deschutes-assembly-members', 'In Their Own Words: Deschutes County Civic Assembly Members',
     'https://www.youtube.com/watch?v=jahGnbOnCOs', 212, 'library/deschutes-assembly-members.webp',
     'Members of an Oregon civic assembly on youth homelessness look back on the experience on its final day.'),
    (4, 'what-is-sortition', 'What is sortition, and why aren''t elections democratic?',
     'https://www.youtube.com/watch?v=6bzXftggmkU', 133, 'library/what-is-sortition.webp',
     'Sortition USA''s Ian Troesoyer makes a rapid case for choosing representatives by lottery, and for changing the Constitution to do it.'),
    (5, 'democracy-in-athens', 'What did democracy really mean in Athens?',
     'https://www.youtube.com/watch?v=0fivQUlC7-8', 291, 'library/democracy-in-athens.webp',
     'In an animated TED-Ed lesson, Melissa Schwartzberg shows how the Athenians filled most offices by lottery, and what we might learn from them.'),
    (6, 'real-democracy-sortition', 'A real democracy would use sortition',
     'https://www.youtube.com/watch?v=12V9rV_bp_M', 262, 'library/real-democracy-sortition.webp',
     'The Sortition Foundation''s animated case for replacing elections with sortition.'),
    (7, 'fix-elections-dead-end', 'Hoping to Fix Elections is a Dead End: Sortition is the Real Fix',
     'https://www.youtube.com/watch?v=5ysFjMDouYs', 526, 'library/fix-elections-dead-end.webp',
     'Terry Bouricius, a former Vermont legislator who worked for years on election reform, explains why it won''t be enough.'),
    (8, 'when-citizens-assemble', 'When Citizens Assemble',
     'https://www.youtube.com/watch?v=MjpuDk9_BWI', 1002, 'library/when-citizens-assemble.webp',
     'Patrick Chalmers'' documentary follows the Irish citizens'' assembly that took on the country''s abortion laws after politicians had reached a deadlock.'),
    (9, 'goodbye-politicians', 'Goodbye Politicians, Hello Democracy',
     'https://goodbyepoliticians.movie/', 4560, 'library/goodbye-politicians.webp',
     'A feature documentary about 30 everyday Michiganders, picked by lottery in 2020 to work out COVID policy for their state together. Free to watch, with no sign-up.')
  )
INSERT INTO library_items
  (id, kind, title, url, duration_seconds, description, image_key, status, position, reviewed_at)
SELECT id, 'video', title, url, seconds, description, image,
  'approved', listed.last + nth, datetime('now')
FROM added, listed;
