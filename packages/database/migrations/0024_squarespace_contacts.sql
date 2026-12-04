-- Everyone who confirms a sign-up becomes a contact on the Squarespace site,
-- the mailing list (chapters' docs/auth.md, "Signing up"). The contact is made
-- when the address is confirmed and given the person's names when they become
-- a member, so chapters keeps its id to update it by. NULL until it is known.
ALTER TABLE users ADD COLUMN squarespace_contact_id TEXT;

-- Whether the sign-up form's "send me news" box was ticked, waiting on the
-- magic-link token until the address is confirmed, like the chapter.
ALTER TABLE magic_link_tokens ADD COLUMN accepts_marketing INTEGER NOT NULL DEFAULT 0 CHECK (accepts_marketing IN (0, 1));
