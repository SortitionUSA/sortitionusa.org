-- Where members must live to be in a selection's pool: a JSON array of the
-- states and territories included, as member_surveys.state_code writes them, or
-- NULL for anywhere, outside the US too. The whole US is every one of them.

ALTER TABLE selections ADD COLUMN residences TEXT CHECK (json_valid(residences));
