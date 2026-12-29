-- Articles and guides that go deeper into the sortition page's questions
-- (apps/website/src/data/faqs.json), or that its older version cited, after
-- whatever articles are listed by the time this runs. Their descriptions are
-- for a person to write, on the website's /admin/library.

WITH
  listed(last) AS (
    SELECT COALESCE(MAX(position), 0) FROM library_items WHERE kind = 'article' AND status = 'approved'
  ),
  added(nth, id, title, url) AS (VALUES
    (1, 'fair-algorithms', 'Nature: Fair algorithms for selecting citizens’ assemblies',
     'https://doi.org/10.1038/s41586-021-03788-6'),
    (2, 'america-in-one-room', 'Stanford Deliberative Democracy Lab: America in One Room',
     'https://deliberation.stanford.edu/america-one-room'),
    (3, 'paris-citizen-bill',
     'DemocracyNext: Lessons from the Permanent Paris Citizens’ Assembly’s Collaborative Drafting Process',
     'https://www.demnext.org/action/from-recommendations-to-implementation-lessons-from-the-permanent-paris-citizens-assemblys-collaborative-drafting-process'),
    (4, 'assembling-an-assembly', 'DemocracyNext: Assembling an Assembly Guide',
     'https://assemblyguide.demnext.org/'),
    (5, 'deliberative-wave',
     'OECD: Innovative Citizen Participation and New Democratic Institutions: Catching the Deliberative Wave',
     'https://doi.org/10.1787/339306da-en'),
    (6, 'but-is-it-for-real',
     'Politics & Society: But Is It for Real? The British Columbia Citizens’ Assembly as a Model of State-Sponsored Citizen Empowerment',
     'https://doi.org/10.1177/0032329206297147')
  )
INSERT INTO library_items (id, kind, title, url, description, status, position, reviewed_at)
SELECT id, 'article', title, url, '[add detail]', 'approved', listed.last + nth, datetime('now')
FROM added, listed;
