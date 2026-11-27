-- Which state a chapter is in, so the chapter map on the global host can draw
-- it. See src/lib/map/ and src/pages/global/map.astro.
--
-- Empty means "not on the map". A chapter exists from the moment a global
-- admin creates it, which is before anyone has said where it is, and a chapter
-- can be taken back off the map without being removed. A nullable column would
-- spell that same absence twice, so this one is NOT NULL and '' is the absence.
--
-- The CHECK freezes the 50 states plus D.C. That is the opposite of the call
-- taken for chapters.timezone, which deliberately has no CHECK because the
-- valid IANA zone ids are ICU's and move with every tzdata release. The states
-- do not move, and a code stored here that the map has no outline for would be
-- a chapter that silently isn't drawn anywhere -- better refused outright.
-- src/lib/map/states.ts mirrors this list, and tests/unit/states.spec.ts reads
-- this file back to check that the two still agree.

ALTER TABLE chapters ADD COLUMN state_code TEXT NOT NULL DEFAULT ''
  CHECK (state_code IN (
    '',
    'AK', 'AL', 'AR', 'AZ', 'CA', 'CO', 'CT', 'DC', 'DE', 'FL', 'GA', 'HI', 'IA', 'ID', 'IL',
    'IN', 'KS', 'KY', 'LA', 'MA', 'MD', 'ME', 'MI', 'MN', 'MO', 'MS', 'MT', 'NC', 'ND', 'NE',
    'NH', 'NJ', 'NM', 'NV', 'NY', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT',
    'VA', 'VT', 'WA', 'WI', 'WV', 'WY'
  ));
