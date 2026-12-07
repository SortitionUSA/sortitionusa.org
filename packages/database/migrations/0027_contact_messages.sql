-- The messages the main website's contact form receives (apps/website,
-- src/pages/contact.astro). Each is emailed to the organization as it
-- arrives; it is kept here too, as Squarespace kept its form's submissions,
-- so a message whose email failed or went astray isn't lost.
--
-- `emailed_at` is when the email was accepted for sending, and NULL until it
-- is: a row with none is one to read here instead. `phone` is optional on the
-- form, so NULL when left blank. Every text is what the sender typed, trimmed;
-- what reads it renders text, never markup.
--
-- Nothing else reads or writes this table, so it changes no other project.

CREATE TABLE contact_messages (
  id INTEGER PRIMARY KEY,
  first_name TEXT NOT NULL CHECK (first_name <> ''),
  last_name TEXT NOT NULL CHECK (last_name <> ''),
  email TEXT NOT NULL CHECK (email LIKE '%_@_%'),
  phone TEXT CHECK (phone <> ''),
  message TEXT NOT NULL CHECK (message <> ''),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  emailed_at TEXT
);
