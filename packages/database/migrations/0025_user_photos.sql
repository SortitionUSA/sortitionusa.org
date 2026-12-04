-- A photo for each account, shown as its avatar beside the person's name
-- wherever chapters names them: co-chairs, role lists, the member list, the
-- header. Without one, chapters draws the public name's initials, or a plain
-- icon for someone with no public name.
--
-- `photo_key` is the object's key in the people-media bucket, which chapters
-- now binds too (packages/database/README.md, "People media"), and is served
-- at /photos/<key>. It is one of two shapes, and the CHECK admits nothing
-- else, `..` included, since the key ends up in a URL path:
--
--   users/<random>.<ext>   a photo the person uploaded on /account
--   people/<photo>         the leadership page's photo of the person
--
-- The second is how a linked person keeps their photo: the UPDATE below gives
-- every account a `people` row is already linked to (0016) that row's photo,
-- skipping a name with `..`, which 0013's CHECK admits and this one doesn't.
-- It points at the same object rather than copying it, because a migration
-- can't copy bytes in R2, and needn't: it is the same bucket, and chapters
-- only ever deletes a replaced photo under `users/`, so the website's copy
-- stays. After this, the account's photo is the person's own to replace or
-- remove; a person linked later gets theirs set by hand with the link.
--
-- Nullable with no default, so rows already in flight read as "no photo", and
-- nothing deployed reads the column.

ALTER TABLE users ADD COLUMN photo_key TEXT CHECK (
  (photo_key GLOB 'users/[a-z0-9]*.[a-z]*' OR photo_key GLOB 'people/[a-z0-9]*.[a-z]*')
  AND photo_key NOT GLOB '*/*/*'
  AND photo_key NOT GLOB '*..*'
  AND photo_key NOT GLOB '*[^a-z0-9./-]*'
);

UPDATE users
SET photo_key = (
  SELECT 'people/' || people.photo FROM people
  WHERE people.user_id = users.id AND people.photo NOT GLOB '*..*'
)
WHERE photo_key IS NULL
  AND EXISTS (SELECT 1 FROM people WHERE people.user_id = users.id AND people.photo NOT GLOB '*..*');
