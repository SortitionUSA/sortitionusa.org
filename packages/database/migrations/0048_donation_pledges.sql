-- The gifts the main website's donation form takes (apps/website,
-- src/pages/donate.astro, and README.md, "The donation form"), paid through
-- Stripe Checkout. This replaces the sponsorship form's Google Sheet.
--
-- `donation_pledges` is one row per sent form: what the gift is for, how
-- it's listed, and what the donor chose to give, kept before they pay, so it
-- is a pledge until a payment says otherwise.
--
-- `fund` is 'general', where it's needed most, or 'chapter', with the chapter
-- in `chapter_id`, which goes NULL if that chapter is ever deleted.
-- `listing` is how the gift is listed: 'named', with `display_name` if the
-- donor gave one (NULL means the name they pay with); 'anonymous'; or
-- 'tribute', in `tribute_name`, with `tribute_type` saying how ("In honor
-- of", "In memory of" or "On behalf of"). `amount_cents` is in US cents, and
-- `frequency` 'monthly' or 'once'. Every text is what the donor typed,
-- trimmed; what reads it renders text, never markup.
--
-- `reference` is the pledge's name to Stripe, a random UUID rather than `id`:
-- a reset or restored database gives out the same ids again, while Stripe goes
-- on billing the subscriptions it already has, and their payments must never
-- land on whichever pledge has that id now.
--
-- What Stripe says fills in the rest. `checkout_session_id` is the Checkout
-- Session the donor completed; `subscription_id` a monthly gift's
-- subscription, once it starts; `email` and `name` what the donor paid with.
--
-- `donation_payments` is one row per payment Stripe confirms: a one-time
-- gift's single payment, or each month of a monthly one. `stripe_id` is the
-- PaymentIntent or Invoice it came from, so a repeated webhook adds nothing.
-- `paid_at` is when Stripe says it was paid, which a retried webhook can be
-- days behind.
-- A pledge with no payment was never paid.
--
-- Nothing else reads or writes these tables, so they change no other project.

CREATE TABLE donation_pledges (
  id INTEGER PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  fund TEXT NOT NULL CHECK (fund IN ('general', 'chapter')),
  chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
  listing TEXT NOT NULL CHECK (listing IN ('named', 'anonymous', 'tribute')),
  display_name TEXT CHECK (display_name <> ''),
  tribute_type TEXT CHECK (tribute_type IN ('In honor of', 'In memory of', 'On behalf of')),
  tribute_name TEXT CHECK (tribute_name <> ''),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  frequency TEXT NOT NULL CHECK (frequency IN ('monthly', 'once')),
  checkout_session_id TEXT UNIQUE,
  subscription_id TEXT UNIQUE,
  email TEXT,
  name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (fund = 'chapter' OR chapter_id IS NULL),
  CHECK ((listing = 'tribute') = (tribute_type IS NOT NULL AND tribute_name IS NOT NULL)),
  CHECK (listing = 'named' OR display_name IS NULL)
);

CREATE TABLE donation_payments (
  id INTEGER PRIMARY KEY,
  pledge_id INTEGER NOT NULL REFERENCES donation_pledges(id) ON DELETE CASCADE,
  stripe_id TEXT NOT NULL UNIQUE,
  amount_cents INTEGER NOT NULL,
  paid_at TEXT NOT NULL
);

CREATE INDEX idx_donation_payments_pledge ON donation_payments(pledge_id);
