-- What a member says about themselves becomes a choice from a list, so that a
-- selection can group members by it; "F" and "female" typed into a box are two
-- groups. The lists are in packages/accounts' src/accounts/demographics.ts,
-- which checks what is written: an option added there needs no migration.
--
-- `gender`, `race_ethnicity` and `political_orientation` (0032) stay, for the
-- words someone adds to a choice of "other". `races` is a JSON array, since
-- someone may choose several. `birth_year` is for a selection open only to those
-- of an age.
--
-- `confirmed_at` is when someone last saved their answers on a form saying they
-- inform selection. The form before this said they were only for understanding
-- who takes part, so answers given on it have none, and no selection groups
-- anyone by them until they are saved again. It is NULL, too, for an answer the
-- code before this writes while it is still deployed.
--
-- Words already given are read into the choices below as far as they plainly
-- say, to fill the form in for whoever confirms them; what they wrote is kept
-- until then. Anything else is "other", beside its words.

ALTER TABLE member_surveys ADD COLUMN state_code TEXT CHECK (state_code <> '');
ALTER TABLE member_surveys ADD COLUMN birth_year INTEGER CHECK (birth_year > 0);
ALTER TABLE member_surveys ADD COLUMN gender_choice TEXT CHECK (gender_choice <> '');
ALTER TABLE member_surveys ADD COLUMN races TEXT CHECK (json_valid(races));
ALTER TABLE member_surveys ADD COLUMN political_choice TEXT CHECK (political_choice <> '');
ALTER TABLE member_surveys ADD COLUMN confirmed_at TEXT;

-- Each answer in lower case, its punctuation made spaces, with one at either
-- end, so a word can be looked for whole.
CREATE TABLE survey_words AS
SELECT user_id,
  ' ' || trim(replace(replace(replace(replace(replace(replace(replace(replace(replace(
  lower(gender), '/', ' '), ',', ' '), '-', ' '), '.', ' '), '&', ' '), '+', ' '), ';', ' '), '(', ' '), ')', ' ')) || ' ' AS gender,
  ' ' || trim(replace(replace(replace(replace(replace(replace(replace(replace(replace(
  lower(race_ethnicity), '/', ' '), ',', ' '), '-', ' '), '.', ' '), '&', ' '), '+', ' '), ';', ' '), '(', ' '), ')', ' ')) || ' ' AS race,
  ' ' || trim(replace(replace(replace(replace(replace(replace(replace(replace(replace(
  lower(political_orientation), '/', ' '), ',', ' '), '-', ' '), '.', ' '), '&', ' '), '+', ' '), ';', ' '), '(', ' '), ')', ' ')) || ' ' AS politics
FROM member_surveys;

UPDATE member_surveys SET gender_choice = (
  SELECT CASE
    WHEN trim(gender) IN ('w', 'f', 'woman', 'female', 'cis woman', 'cis female', 'cisgender woman',
      'cisgender female', 'she her', 'she her hers') THEN 'woman'
    WHEN trim(gender) IN ('m', 'man', 'male', 'cis man', 'cis male', 'cisgender man', 'cisgender male',
      'he him', 'he him his') THEN 'man'
    WHEN gender LIKE ' prefer not %' OR gender LIKE ' decline %' OR trim(gender) IN ('n a', 'na')
      THEN 'prefer_not'
    ELSE 'other' END
  FROM survey_words WHERE survey_words.user_id = member_surveys.user_id)
WHERE gender IS NOT NULL;

UPDATE member_surveys SET political_choice = (
  SELECT CASE
    WHEN trim(politics) IN ('very liberal', 'far left', 'leftist') THEN 'very_liberal'
    WHEN trim(politics) IN ('liberal', 'left', 'left leaning', 'left wing', 'progressive') THEN 'liberal'
    WHEN trim(politics) IN ('moderate', 'centrist', 'center', 'middle') THEN 'moderate'
    WHEN trim(politics) IN ('conservative', 'right', 'right leaning', 'right wing') THEN 'conservative'
    WHEN trim(politics) IN ('very conservative', 'far right') THEN 'very_conservative'
    WHEN politics LIKE ' prefer not %' OR politics LIKE ' decline %' OR trim(politics) IN ('n a', 'na')
      THEN 'prefer_not'
    ELSE 'other' END
  FROM survey_words WHERE survey_words.user_id = member_surveys.user_id)
WHERE political_orientation IS NOT NULL;

CREATE TABLE race_words (word TEXT, race TEXT);
INSERT INTO race_words VALUES
  ('native american', 'american_indian'), ('american indian', 'american_indian'),
  ('alaska native', 'american_indian'), ('asian', 'asian'), ('black', 'black'),
  ('african american', 'black'), ('hispanic', 'hispanic'), ('latino', 'hispanic'),
  ('latina', 'hispanic'), ('latinx', 'hispanic'), ('latine', 'hispanic'),
  ('middle eastern', 'middle_eastern'), ('north african', 'middle_eastern'),
  ('native hawaiian', 'pacific_islander'), ('pacific islander', 'pacific_islander'),
  ('white', 'white'), ('caucasian', 'white');

-- "Not white" and "non-Hispanic" name a race to rule it out.
UPDATE member_surveys SET races = (
  SELECT CASE
    WHEN race LIKE ' prefer not %' OR race LIKE ' decline %' OR trim(race) IN ('n a', 'na')
      THEN '["prefer_not"]'
    WHEN race LIKE '% not %' OR race LIKE '% non %' THEN '["other"]'
    ELSE (SELECT CASE WHEN count(*) = 0 THEN '["other"]' ELSE json_group_array(race) END
          FROM (SELECT DISTINCT race_words.race AS race FROM race_words
                WHERE instr(survey_words.race, ' ' || race_words.word || ' ') > 0
                ORDER BY race_words.race))
    END
  FROM survey_words WHERE survey_words.user_id = member_surveys.user_id)
WHERE race_ethnicity IS NOT NULL;

DROP TABLE race_words;
DROP TABLE survey_words;

-- A location is kept as it is, its state read from a name or a capitalized code
-- at its end: "Austin, Texas", "Gary IN". The longest name wins, so that West
-- Virginia isn't Virginia.
CREATE TABLE state_names (code TEXT, name TEXT);
INSERT INTO state_names VALUES
  ('AL', 'alabama'), ('AK', 'alaska'), ('AZ', 'arizona'), ('AR', 'arkansas'), ('CA', 'california'),
  ('CO', 'colorado'), ('CT', 'connecticut'), ('DE', 'delaware'), ('FL', 'florida'), ('GA', 'georgia'),
  ('HI', 'hawaii'), ('ID', 'idaho'), ('IL', 'illinois'), ('IN', 'indiana'), ('IA', 'iowa'), ('KS', 'kansas'),
  ('KY', 'kentucky'), ('LA', 'louisiana'), ('ME', 'maine'), ('MD', 'maryland'), ('MA', 'massachusetts'),
  ('MI', 'michigan'), ('MN', 'minnesota'), ('MS', 'mississippi'), ('MO', 'missouri'), ('MT', 'montana'),
  ('NE', 'nebraska'), ('NV', 'nevada'), ('NH', 'new hampshire'), ('NJ', 'new jersey'), ('NM', 'new mexico'),
  ('NY', 'new york'), ('NC', 'north carolina'), ('ND', 'north dakota'), ('OH', 'ohio'), ('OK', 'oklahoma'),
  ('OR', 'oregon'), ('PA', 'pennsylvania'), ('RI', 'rhode island'), ('SC', 'south carolina'),
  ('SD', 'south dakota'), ('TN', 'tennessee'), ('TX', 'texas'), ('UT', 'utah'), ('VT', 'vermont'),
  ('VA', 'virginia'), ('WA', 'washington'), ('DC', 'district of columbia'), ('WV', 'west virginia'),
  ('WI', 'wisconsin'), ('WY', 'wyoming');

UPDATE member_surveys SET state_code = (
  SELECT code FROM state_names
  WHERE ' ' || lower(trim(location, ' .')) LIKE '% ' || name
    OR lower(trim(location, ' .')) LIKE '%,' || name
    OR ' ' || trim(replace(location, '.', '')) GLOB '*[ ,]' || code
  ORDER BY length(name) DESC LIMIT 1)
WHERE location IS NOT NULL;

DROP TABLE state_names;
