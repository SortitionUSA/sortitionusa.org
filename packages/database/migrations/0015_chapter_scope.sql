-- Whether a chapter covers a whole state or a place within one, and which
-- place. A state can have any number of local chapters but at most one state
-- chapter; the index below is what holds that, so no project can break it.
--
-- `scope` defaults to 'local' because a chapter is a local one unless
-- Sortition USA says otherwise: the state chapters are few and known, and get
-- marked. Like the level, it is the organization's view of the chapter rather
-- than something a chapter says about itself.
--
-- `locality` names the place a local chapter covers ("Los Angeles"), so a page
-- can list a state's local chapters by place without parsing display names.
-- '' is the absence, as for state_code: a state chapter has none.
--
-- The uniqueness counts only active chapters with a state, so a removed state
-- chapter can be replaced, and a chapter not yet placed on the map isn't
-- holding a state it hasn't claimed. Adding columns with defaults leaves every
-- deployed project's reads and writes working.

ALTER TABLE chapters ADD COLUMN scope TEXT NOT NULL DEFAULT 'local'
  CHECK (scope IN ('state', 'local'));

ALTER TABLE chapters ADD COLUMN locality TEXT NOT NULL DEFAULT '';

CREATE UNIQUE INDEX idx_chapters_one_state_chapter
  ON chapters (state_code)
  WHERE scope = 'state' AND status = 'active' AND state_code <> '';
