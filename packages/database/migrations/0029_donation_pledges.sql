-- The gifts the main website's donation form describes (apps/website,
-- src/pages/donate.astro). The donor pays on Squarespace, which the form
-- sends them to next; what Squarespace's donation block can't ask — what the
-- gift is for and how it's listed — is kept here, as the sponsorship form
-- sent it to a Google Sheet.
--
-- A row is what the donor said they'd give, not a payment: nothing yet
-- matches it to the contribution Squarespace records.
--
-- `fund` is 'general', where it's needed most, or 'chapter', with the chapter
-- in `chapter_id`, which goes NULL if that chapter is ever deleted.
-- `listing` is how the gift is listed: 'named', with `display_name` if the
-- donor gave one (NULL means the name they pay with); 'anonymous'; or
-- 'tribute', in `tribute_name`, with `tribute_type` saying how ("In honor
-- of", "In memory of" or "On behalf of"). `amount` is whole US dollars, and
-- `frequency` 'monthly' or 'once'. `email` is the donor's, to match the
-- payment they make with it. Every text is what the donor typed, trimmed;
-- what reads it renders text, never markup.
--
-- Nothing else reads or writes this table, so it changes no other project.

CREATE TABLE donation_pledges (
  id INTEGER PRIMARY KEY,
  fund TEXT NOT NULL CHECK (fund IN ('general', 'chapter')),
  chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
  listing TEXT NOT NULL CHECK (listing IN ('named', 'anonymous', 'tribute')),
  display_name TEXT CHECK (display_name <> ''),
  tribute_type TEXT CHECK (tribute_type IN ('In honor of', 'In memory of', 'On behalf of')),
  tribute_name TEXT CHECK (tribute_name <> ''),
  amount INTEGER NOT NULL CHECK (amount > 0),
  frequency TEXT NOT NULL CHECK (frequency IN ('monthly', 'once')),
  email TEXT NOT NULL CHECK (email LIKE '%_@_%'),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (fund = 'chapter' OR chapter_id IS NULL),
  CHECK ((listing = 'tribute') = (tribute_type IS NOT NULL AND tribute_name IS NOT NULL)),
  CHECK (listing = 'named' OR display_name IS NULL)
);
