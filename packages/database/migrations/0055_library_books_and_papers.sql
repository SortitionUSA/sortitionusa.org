-- The books and papers from the members' "Papers and additional resources"
-- folder that the library lacked, each kind after whatever is listed by the
-- time this runs. A paper is an article: the library has no kind for one.

WITH
  added(kind, nth, id, title, url, image, description) AS (VALUES
    ('article', 1, 'against-elections-lottocratic-alternative',
     'Philosophy & Public Affairs: Against Elections: The Lottocratic Alternative',
     'https://doi.org/10.1111/papa.12029', NULL,
     'Philosopher Alexander Guerrero argues that choosing political officials by lottery is a legitimate alternative to electing them, and would work better. He later expanded the idea into his book Lottocracy. (2014)'),
    ('article', 2, 'multi-body-sortition',
     'Journal of Public Deliberation: Democracy Through Multi-Body Sortition: Athenian Lessons for the Modern Day',
     'https://delibdemjournal.org/article/id/428/', NULL,
     'Terry Bouricius looks at ancient Athens as a representative system rather than a direct democracy, and proposes a way for several bodies chosen by lot to share the work of making laws. (2013)'),
    ('article', 3, 'science-of-deliberation',
     'Science: The Crisis of Democracy and the Science of Deliberation',
     'https://doi.org/10.1126/science.aaw2694', NULL,
     'John Dryzek and 19 co-authors review the research on deliberation and find that, given the right conditions, ordinary citizens can avoid polarization and make sound decisions. (2019)'),
    ('article', 4, 'randomly-selected-second-chamber',
     'Perspectives on Politics: Representation, Bicameralism, Political Equality, and Sortition',
     'https://doi.org/10.1017/S1537592719004626', NULL,
     'Arash Abizadeh makes the case for a legislature with one elected chamber and one chosen by lot, and argues that Canada''s Senate should become a randomly selected citizen assembly. (2020)'),
    ('article', 5, 'how-my-taxes-are-spent',
     'National Civic Review: I Want a Say in How My Taxes Are Spent!',
     'https://www.nationalcivicleague.org/ncr-article/i-want-a-say-in-how-my-taxes-are-spent/', NULL,
     'Michelle Dennis, a public finance officer, proposes combining participatory budgeting with citizens'' assemblies, so that residents can help decide what their city''s money should achieve. (2024)'),
    ('article', 6, 'how-to-make-democracy-smarter',
     'Effective Altruism Forum: How to Make Democracy Smarter',
     'https://forum.effectivealtruism.org/posts/HwoSHayLt4zqqeyun/how-to-make-democracy-smarter', NULL,
     'John Huang argues that sortition could lead to better-informed public decisions, and calls for funding research and small-scale trials to test it.'),

    ('book', 1, 'keys-to-democracy', 'The Keys to Democracy, by Maurice Pope',
     'https://www.imprint.co.uk/product/keys/', 'library/keys-to-democracy.webp',
     'Classicist Maurice Pope proposes replacing elected politicians with councils and assemblies chosen by lot, as a way past gridlock and polarization. Published after his death. (2023)'),
    ('book', 2, 'legislature-by-lot', 'Legislature by Lot, edited by John Gastil and Erik Olin Wright',
     'https://www.versobooks.com/products/926-legislature-by-lot', 'library/legislature-by-lot.webp',
     'Gastil and Wright propose pairing an elected chamber with one chosen by lottery. Sixteen essays by supporters and critics respond. (2019)'),
    ('book', 3, 'government-of-chance', 'The Government of Chance, by Yves Sintomer',
     'https://www.cambridge.org/core/books/government-of-chance/C11FBD20068A71CB2D44C472B9357985',
     'library/government-of-chance.webp',
     'Yves Sintomer traces choosing by lot from ancient Athens to today''s citizens'' assemblies, and asks why it is coming back. (2023)'),
    ('book', 4, 'hope-for-democracy', 'Hope for Democracy, by John Gastil and Katherine R. Knobloch',
     'https://global.oup.com/academic/product/hope-for-democracy-9780190084530',
     'library/hope-for-democracy.webp',
     'Gastil and Knobloch look at the Citizens'' Initiative Review, made permanent in Oregon in 2011, in which a small group of voters studies a ballot measure for everyone else. (2020)'),
    ('book', 5, 'democracy-in-crisis', 'Democracy in Crisis, by Jeff Miller',
     'https://www.imprint.co.uk/product/crisis/', 'library/democracy-in-crisis.webp',
     'Jeff Miller looks to Athenian institutions, including sortition and ostracism, for ways to renew today''s democracies. (2022)')
  )
INSERT INTO library_items (id, kind, title, url, description, image_key, status, position, reviewed_at)
SELECT id, kind, title, url, description, image, 'approved',
  nth + (
    SELECT COALESCE(MAX(position), 0) FROM library_items
    WHERE kind = added.kind AND status = 'approved'
  ),
  datetime('now')
FROM added;
