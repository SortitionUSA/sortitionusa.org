-- Every chapter has a public page; what differs is whether anyone may sign up
-- (accepting_members) or its admins add people. A members-only chapter becomes
-- one nobody can sign up to. `visibility` is read by nothing from here on, and
-- stays only for the code deployed before this.

UPDATE chapters SET accepting_members = 0 WHERE visibility = 'members_only';
