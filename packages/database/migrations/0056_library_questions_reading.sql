-- Articles, guides and books that go deeper into the sortition page's questions
-- (apps/website/src/data/faqs.json), or that its older version cited, each kind
-- after whatever is listed by the time this runs.

WITH
  added(kind, nth, id, title, url, image, description) AS (VALUES
    ('article', 1, 'fair-algorithms', 'Nature: Fair algorithms for selecting citizens’ assemblies',
     'https://doi.org/10.1038/s41586-021-03788-6', NULL,
     'Bailey Flanigan and co-authors present ways to pick an assembly that mirrors the public while giving each volunteer as equal a chance as possible. (2021)'),
    ('article', 2, 'america-in-one-room', 'Stanford Deliberative Democracy Lab: America in One Room',
     'https://deliberation.stanford.edu/america-one-room', NULL,
     'In 2019, 500 American voters, chosen to represent the whole electorate, met in Dallas to discuss the major issues of the 2020 election.'),
    ('article', 3, 'paris-citizen-bill',
     'DemocracyNext: Lessons from the Permanent Paris Citizens’ Assembly’s Collaborative Drafting Process',
     'https://www.demnext.org/action/from-recommendations-to-implementation-lessons-from-the-permanent-paris-citizens-assemblys-collaborative-drafting-process', NULL,
     'How Paris’s permanent citizens’ assembly worked with politicians and city staff on a homelessness bill, which the city council adopted in 2024. (2025)'),
    ('article', 4, 'assembling-an-assembly', 'DemocracyNext: Assembling an Assembly Guide',
     'https://assemblyguide.demnext.org/', NULL,
     'A step-by-step guide to planning, running and following up on a citizens’ assembly.'),
    ('article', 5, 'deliberative-wave',
     'OECD: Innovative Citizen Participation and New Democratic Institutions: Catching the Deliberative Wave',
     'https://doi.org/10.1787/339306da-en', NULL,
     'The OECD’s report on the growing use of citizens’ assemblies and similar bodies by governments. (2020)'),
    ('article', 6, 'but-is-it-for-real',
     'Politics & Society: But Is It for Real? The British Columbia Citizens’ Assembly as a Model of State-Sponsored Citizen Empowerment',
     'https://doi.org/10.1177/0032329206297147', NULL,
     'Amy Lang looks at British Columbia’s citizens’ assembly as a model of government-sponsored citizen power. (2007)'),

    ('book', 1, 'when-the-people-speak', 'When the People Speak, by James S. Fishkin',
     'https://doi.org/10.1093/acprof:osobl/9780199604432.001.0001', 'library/when-the-people-speak.webp',
     'James Fishkin makes the case for deliberative polling, in which a random sample of the public learns about an issue and discusses it before giving its views. (2009)'),
    ('book', 2, 'athenian-democracy', 'The Athenian Democracy in the Age of Demosthenes, by Mogens Herman Hansen',
     'https://www.oupress.com/9780806131436/the-athenian-democracy-in-the-age-of-demosthenes/',
     'library/athenian-democracy.webp',
     'Mogens Herman Hansen describes how democracy worked in fourth-century Athens, including its use of lotteries to fill most public offices. (1991)')
  )
INSERT INTO library_items (id, kind, title, url, description, image_key, status, position, reviewed_at)
SELECT id, kind, title, url, description, image, 'approved',
  nth + (
    SELECT COALESCE(MAX(position), 0) FROM library_items
    WHERE kind = added.kind AND status = 'approved'
  ),
  datetime('now')
FROM added;
