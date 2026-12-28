-- Three more articles, those hopefordemocracy.org's reading list has that the
-- library lacked, after whatever articles are listed by the time this runs.

WITH
  listed(last) AS (
    SELECT COALESCE(MAX(position), 0) FROM library_items WHERE kind = 'article' AND status = 'approved'
  ),
  added(nth, id, title, url, description) AS (VALUES
    (1, 'assemblies-american-politics', 'The New Yorker: What Could Citizens’ Assemblies Do for American Politics?',
     'https://www.newyorker.com/news/the-lede/what-could-citizens-assemblies-do-for-american-politics',
     'Nick Romeo reports from Oregon, where a county brought together residents picked at random to find solutions to youth homelessness. (2024)'),
    (2, 'overcoming-divisiveness', 'Public Agenda: America’s Hidden Common Ground on Overcoming Divisiveness',
     'https://publicagenda.org/resource/americas-hidden-common-ground-on-overcoming-divisiveness/',
     'A national survey finds that Americans of every party want to get past divisiveness, that most think they have more in common than is usually said, and that more of them blame leaders for it than ordinary people. (2021)'),
    (3, 'renewing-democracy', 'Public Agenda: America’s Hidden Common Ground on Renewing Democracy',
     'https://publicagenda.org/resource/americas-hidden-common-ground-on-renewing-democracy/',
     'A companion survey finds that most Americans think our democracy is in trouble, and that many want to do more than vote: to deliberate, make decisions and work with elected officials. (2021)')
  )
INSERT INTO library_items (id, kind, title, url, description, status, position, reviewed_at)
SELECT id, 'article', title, url, description, 'approved', listed.last + nth, datetime('now')
FROM added, listed;
