-- Staff roles as the organization now names them, and a bio Ethan McCutchen
-- wrote for this page in place of the Substack profile line 0013 copied.
-- Data only: no reader's code changes, so it is safe under every deployed
-- project.

UPDATE people
SET role = 'Secretary, Outreach and Education Team Lead, Idaho Chapter Chair'
WHERE id = 'ian-troesoyer';

UPDATE people
SET
  role = 'Treasurer, Tech Team Lead, Chapters Team Lead, NYC Chapter Chair',
  bio = 'Ethan McCutchen co-founded Grass Commons to gather and distribute open data about companies'' social and environmental performance. He led development on the open-source Decko platform and architected Wikirate.org, the world''s leading source of open corporate ESG (Environmental, Social, and Governance) data. Today he serves as COO and Communications Director for Hope for Democracy.'
WHERE id = 'ethan-mccutchen';
