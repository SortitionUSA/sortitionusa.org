-- The library (the main website's /library) becomes members' to add to. Any
-- national member may suggest a video, podcast, article or book, and it is
-- listed once a librarian approves it, on the website's /admin/library.
--
-- `librarian` is a new global role, held in user_roles like global admin and
-- granted by one on /admin/roles. It reviews the library and nothing else
-- (packages/accounts' rbac/capabilities.ts). Only Sortition USA has
-- librarians, so the CHECK refuses one in a chapter, as it refuses a global
-- chair. user_roles is rebuilt for that CHECK, as 0041 rebuilt it, and the
-- view and trigger 0043 made on it are dropped first and made again after.
--
-- `library_items` is every item, suggested or listed. `image_key` is its
-- image in the library-media bucket, at library/<name>: an upload's is a
-- random name the website gives it, and the seeded rows' are in
-- packages/database/media/library/. The website serves an image only once
-- its item is approved, so a suggestion's upload isn't published before a
-- librarian has seen it. Declining a suggestion deletes it and its image.
-- `position` orders a kind's approved items, and is given as one is approved,
-- after the rest; a suggestion has none. `url` is where the item is, https
-- only, since it is a link and a player's source on a public page.
--
-- The library's videos and books move here from the page that listed them,
-- with three podcasts, so the page has one source.

DROP TRIGGER chairs_leave_the_chapters_team;
DROP VIEW team_volunteers;

CREATE TABLE user_roles_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id TEXT REFERENCES chapters(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('chair', 'admin', 'editor', 'member', 'librarian')),
  granted_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (role <> 'chair' OR chapter_id IS NOT NULL),
  CHECK (role <> 'librarian' OR chapter_id IS NULL)
);

INSERT INTO user_roles_new SELECT id, user_id, chapter_id, role, granted_by, created_at FROM user_roles;

DROP TABLE user_roles;
ALTER TABLE user_roles_new RENAME TO user_roles;

CREATE UNIQUE INDEX idx_user_roles_global ON user_roles(user_id, role) WHERE chapter_id IS NULL;
CREATE UNIQUE INDEX idx_user_roles_chapter ON user_roles(user_id, chapter_id, role) WHERE chapter_id IS NOT NULL;
CREATE INDEX idx_user_roles_chapter_lookup ON user_roles(chapter_id, role);
CREATE INDEX idx_user_roles_user_lookup ON user_roles(user_id);

CREATE VIEW team_volunteers AS
SELECT user_id, team_id, created_at, 1 AS volunteered FROM user_teams
UNION ALL
SELECT user_roles.user_id, 'chapters', user_roles.created_at, 0
FROM user_roles JOIN chapters ON chapters.id = user_roles.chapter_id
WHERE user_roles.role = 'chair' AND chapters.status = 'active';

CREATE TRIGGER chairs_leave_the_chapters_team AFTER DELETE ON user_roles
WHEN OLD.role = 'chair'
BEGIN
  DELETE FROM user_team_roles
  WHERE user_id = OLD.user_id
    AND role_id IN (SELECT id FROM team_roles WHERE team_id = 'chapters')
    AND NOT EXISTS (SELECT 1 FROM team_volunteers
                    WHERE team_volunteers.user_id = OLD.user_id AND team_volunteers.team_id = 'chapters');
END;

CREATE TABLE library_items (
  id TEXT PRIMARY KEY CHECK (id <> ''),
  kind TEXT NOT NULL CHECK (kind IN ('video', 'podcast', 'article', 'book')),
  title TEXT NOT NULL CHECK (title <> ''),
  url TEXT NOT NULL CHECK (url LIKE 'https://%'),
  description TEXT NOT NULL CHECK (description <> ''),
  image_key TEXT NOT NULL UNIQUE
    CHECK (image_key GLOB 'library/[a-z0-9]*.[a-z]*' AND image_key NOT GLOB '*..*' AND image_key NOT GLOB 'library/*/*'),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved')),
  position INTEGER CHECK ((status = 'approved') = (position IS NOT NULL)),
  submitted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT
);

CREATE INDEX idx_library_items_listed ON library_items(status, kind, position);
-- How many suggestions a member has waiting, which the website limits.
CREATE INDEX idx_library_items_waiting ON library_items(submitted_by) WHERE status = 'pending';

INSERT INTO library_items (id, kind, title, url, description, image_key, status, position, reviewed_at) VALUES
  ('ancient-invention', 'video', 'The Ancient Invention That Solves Corruption',
   'https://www.youtube.com/watch?v=LzbJacGGt1o',
   'Spectacles gives a great overview of the theory and history of sortition.',
   'library/ancient-invention.webp', 'approved', 1, datetime('now')),
  ('deliberation-in-assemblies', 'video',
   'Why Deliberation Doesn''t Happen In Legislatures, But Does Happen in Citizen''s Assemblies',
   'https://www.youtube.com/watch?v=gISaMEg-18k',
   'Terry Bouricius explains why elected legislatures fail to live up to their goals.',
   'library/deliberation-in-assemblies.webp', 'approved', 2, datetime('now')),
  ('replace-politicians', 'video', 'What if we replaced politicians with randomly selected people? | Brett Hennig',
   'https://www.youtube.com/watch?v=cUee1I69nFs',
   'Brett Hennig gives a TED talk asking if politicians are really necessary.',
   'library/replace-politicians.webp', 'approved', 3, datetime('now')),
  ('elections-bad-for-democracy', 'video', 'Why Elections Are Bad for Democracy',
   'https://www.youtube.com/watch?v=KS9EMvbBq_U',
   'David Van Reybrouck gives a short primer on the history of sortition and the pitfalls of elections.',
   'library/elections-bad-for-democracy.webp', 'approved', 4, datetime('now')),
  ('politics-without-politicians', 'video', 'How to have politics without politicians',
   'https://www.youtube.com/watch?v=dMFh8uD6JrY',
   'Hélène Landemore explains the justification for sortition-based governance and contrasts the idea with populism.',
   'library/politics-without-politicians.webp', 'approved', 5, datetime('now')),
  ('la-charter-assembly', 'video', 'Voices from the Los Angeles Charter Assembly, February - March 2026',
   'https://www.youtube.com/watch?v=n8ZoXFbHgGo',
   'Hear directly from the delegates who served on the LA Civic Assembly on Charter Reform.',
   'library/la-charter-assembly.webp', 'approved', 6, datetime('now')),

  ('powerball-revolution', 'podcast', 'Revisionist History: The Powerball Revolution',
   'https://www.pushkin.fm/podcasts/revisionist-history/the-powerball-revolution',
   'In Bolivia, a political activist radically reforms the voting process for student council elections. Who else does he convince? Revisionist History. And maybe a fancy private school in New Jersey.',
   'library/powerball-revolution.webp', 'approved', 1, datetime('now')),
  ('democracy-need-elections', 'podcast', 'Freakonomics Radio: Does Democracy Really Need Elections?',
   'https://podcasts.apple.com/us/podcast/freakonomics-radio/id354668519?i=1000800114860',
   'Stephen Dubner recently served on a criminal jury. Twelve strangers — selected randomly and barely paid — took the job seriously. Afterward, he wondered: why can''t our politics work that way? A growing movement, inspired by Athenian democracy, says it can.',
   'library/democracy-need-elections.webp', 'approved', 2, datetime('now')),
  ('connecticut-property-tax', 'podcast', 'Planet Money: Politicians are afraid to fix taxes. So 100 citizens tried',
   'https://podcasts.apple.com/us/podcast/politicians-are-afraid-to-fix-taxes-so-100-citizens-tried/id290783428?i=1000798433046',
   'Connecticut’s property tax system has been broken for decades and the politicians have failed to fix the problem. So now, they’re trying something new: a citizens assembly.',
   'library/connecticut-property-tax.webp', 'approved', 3, datetime('now')),

  ('democracy-without-politicians', 'book', 'Democracy Without Politicians, by Terry Bouricius',
   'https://www.taylorfrancis.com/books/oa-mono/10.4324/9781003665373/democracy-without-politicians-terry-bouricius',
   'This book explains how electoral “democracy” is inherently undemocratic—enshrining rule by elites rather than popular self-rule—and argues that sortition is a superior democratic alternative. Making the case that representative government can function better without the exclusive reliance on elections, the author sets out the problems with modern elections, the inadequacies of the commonly proposed reforms, and examines the cognitive biases, detrimental psychological effects and societal polarization that elections exacerbate. The book further delves into the progression of democracy and sortition in ancient Greece, and the abandonment of sortition in the framing of the American Constitution and French Republic. Finally, it sets out both immediate and long-term prospects for renewing democracy through the use of multi-body sortition.

Written by a former elected politician and policy analyst, this book will be of interest to students, researchers and citizens interested in comprehensive democracy reform.

Available for free download!',
   'library/bouricius.webp', 'approved', 1, datetime('now')),
  ('down-with-elections', 'book', 'Down With Elections!, by Campbell Wallace',
   'https://www.amazon.com/DOWN-ELECTIONS-plan-DEMOCRACY-WITHOUT/dp/B0851M9H3F',
   'For two hundred years, we have assumed that free elections bring democracy and good government. The media, politicians and some political scientists tell us so, but is this true? The governments we elect fail to effectively tackle urgent problems such as climate change and environmental degradation, even though most people want immediate action. Politicians blatantly disregard facts, corruption is widespread, and the influence of powerful lobbies and wealthy interests on politics is notorious. Although we call our system “representative democracy” in fact it is neither. Yet in spite of their obvious failings we continue, with a sort of collective blindness, to put our faith in elections – and to complain afterwards at the results.

After listing in detail the failings of elections, this book presents a feasible alternative: sortition, (choice by lot), which, when used with suitable institutions, provides a much fairer representation than we see at present, giving a parliament which automatically takes into account the wishes of all citizens. In the model proposed any citizen may make proposals for laws, and the use of policy committees to do background research permits fair, informed and intelligent decisions even on complicated technical questions. The author shows how such a parliament can interact with the administration and the judiciary, gives examples of the legislature in action and shows the advantages of this system in eliminating corruption, incoherent policies, and the dominance of money, ideology, and crude, “tribal” loyalties among voters. We need reform, and this is the reform that will make other reforms possible.

“Excellent. Well thought through, and well-argued.”—Terrill Bouricius, former Vermont Senator

“Innovative, thoughtful, and well-written. I highly recommend it”—David Schecter, Political researcher

“Punchy, concise, practical and clear. Wonderfully readable and non-academic”—Iain Walker, New Democracy Foundation',
   'library/wallace.webp', 'approved', 2, datetime('now')),
  ('can-deliberation-cure', 'book', 'Can Deliberation Cure the Ills of Democracy?, by James S. Fishkin',
   'https://www.amazon.com/Can-Deliberation-Cure-Ills-Democracy-ebook/dp/B0DZTYGLQB',
   'In our modern world of propaganda, social media enclaves, misinformation, and manipulation, the connection between ''the will of the people'' and political action has broken down, political divisions are becoming increasingly intractable, and democracies are growing ever more ungovernable. Democracy is in crisis.

In Can Deliberation Cure the Ills of Democracy?, James S. Fishkin argues that deliberative democracy can have surprisingly positive effects on all of these problems and charts a unique path to fixing them with his method of Deliberative Polling. After decades of applying and perfecting the methods of deliberative democracy in countries all over the world, this book synthesizes the results of 150 applications and shows how the method can be applied to resolve many of democracy''s seemingly intractable challenges. It can clarify the public will and depolarize our divisions. It can be applied to major national and local decisions, it can spread in schools, it can be used by corporations, it can make for more meaningful ballot propositions, it can help reform the primary system, it can scale with technology, and most importantly, it can help reform electoral democracy, help preserve the guardrails that protect the electoral process, and provide key policy inputs in almost every contested issue area from climate change to the rights of minorities.

Fishkin demonstrates that deliberative democracy is a practical solution if applied widely and lays out a vision for how to combine elections with deliberation to build a more deliberative society, one that cures our extreme partisanship and leads to substantive dialogues that foster mutual respect and more engaged voters. Deliberation provides a story of thoughtful empowerment and democratic reform, strengthening but not replacing our current institutions.

Also available as an audiobook on Spotify.',
   'library/fishkin.webp', 'approved', 3, datetime('now'));
