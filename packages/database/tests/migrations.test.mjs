import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { it } from "node:test";

const dir = new URL("../migrations/", import.meta.url);
const files = readdirSync(dir).sort();

// Wrangler applies in filename order and records each by name, so a gap or a
// repeated number is a migration that runs out of the order it was written in.
it("are numbered in order from 0001, with no gaps", () => {
  const numbers = files.map((name) => Number(name.match(/^(\d{4})_[a-z0-9_]+\.sql$/)?.[1]));
  assert.deepEqual(
    numbers,
    files.map((_, i) => i + 1),
  );
});

it("apply in order to an empty database", () => {
  const db = new DatabaseSync(":memory:");
  for (const name of files) {
    assert.doesNotThrow(() => db.exec(readFileSync(new URL(name, dir), "utf8")), name);
  }
});

it("leave a schema each future migration applies to, unnumbered until it moves here", () => {
  const future = new URL("../future-migrations/", import.meta.url);
  for (const name of readdirSync(future)) {
    assert.match(name, /^[a-z][a-z0-9_]*\.sql$/);
    const db = new DatabaseSync(":memory:");
    for (const file of files) db.exec(readFileSync(new URL(file, dir), "utf8"));
    assert.doesNotThrow(() => db.exec(readFileSync(new URL(name, future), "utf8")), name);
  }
});

it("allow at most one active state chapter per state, and any number of local ones", () => {
  const db = new DatabaseSync(":memory:");
  for (const name of files) db.exec(readFileSync(new URL(name, dir), "utf8"));
  const add = (id, scope, status = "active", state = "NY") =>
    db
      .prepare(
        "INSERT INTO chapters (id, slug, display_name, state_code, scope, status) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(id, id, id, state, scope, status);

  add("ny", "state");
  add("nyc", "local");
  add("buffalo", "local");
  assert.throws(() => add("ny-again", "state"), /UNIQUE/);

  add("ny-old", "state", "removed");
  add("ca", "state", "active", "CA");
  add("unplaced-1", "state", "active", "");
  add("unplaced-2", "state", "active", "");
});

it("link a person to at most one account, and unlink them when it goes", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const name of files) db.exec(readFileSync(new URL(name, dir), "utf8"));
  db.prepare("INSERT INTO users (id, email) VALUES ('u1', 'a@example.org')").run();
  const link = (id) => db.prepare("UPDATE people SET user_id = 'u1' WHERE id = ?").run(id);
  const userOf = (id) => db.prepare("SELECT user_id FROM people WHERE id = ?").get(id).user_id;

  link("ethan-mccutchen");
  assert.throws(() => link("ian-troesoyer"), /UNIQUE/);

  db.prepare("DELETE FROM users WHERE id = 'u1'").run();
  assert.equal(userOf("ethan-mccutchen"), null);
});

/** Every migration before `name`, then `seed`, then `name` and the rest. */
function migratedAround(name, seed) {
  const db = new DatabaseSync(":memory:");
  for (const file of files) {
    if (file === name) db.exec(seed);
    db.exec(readFileSync(new URL(file, dir), "utf8"));
  }
  return db;
}

it("give the leadership page's staff their titles, photos, bios and place on it, by link or by a trusted account's name", () => {
  const db = migratedAround(
    "0042_titles_and_visibility.sql",
    `INSERT INTO users (id, email, display_name, bio, show_on_about) VALUES
       ('leonora', 'l@example.org', '', '', 1),
       ('ian', 'i@example.org', 'ian troesoyer', 'My own words.', 1),
       ('impostor', 'x@example.org', 'Ethan McCutchen', '', 1),
       ('shy', 's@example.org', 'Shy', '', 0);
     INSERT INTO user_roles (id, user_id, chapter_id, role) VALUES
       ('r1', 'ian', NULL, 'admin'), ('r2', 'impostor', NULL, 'member');
     UPDATE people SET user_id = 'leonora' WHERE id = 'leonora-camner';`,
  );
  const titles = db.prepare("SELECT user_id, title_id FROM user_titles ORDER BY user_id").all();
  assert.deepEqual(
    titles.map((row) => ({ ...row })),
    [
      { user_id: "ian", title_id: "secretary" },
      { user_id: "leonora", title_id: "executive-director" },
    ],
  );
  const user = (id) => db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  assert.equal(user("leonora").display_name, "Leonora Camner");
  assert.match(user("leonora").bio, /^Leonora is/);
  assert.equal(user("leonora").photo_key, "people/leonora-camner.jpg");
  assert.equal(user("ian").bio, "My own words.");
  // Only the titled staff are opted in.
  const optedIn = db.prepare("SELECT id FROM users WHERE show_on_leadership = 1 ORDER BY id").all();
  assert.deepEqual(
    optedIn.map((row) => row.id),
    ["ian", "leonora"],
  );
  const seen = ({ photo_visibility, handle_visibility, bio_visibility }) => [
    photo_visibility,
    handle_visibility,
    bio_visibility,
  ];
  // Whoever opted out of being listed starts shown to admins alone.
  assert.deepEqual(seen(user("shy")), ["admins", "admins", "admins"]);
  assert.deepEqual(seen(user("ian")), ["public", "members", "members"]);
});

it("keep a public chapter's chair named to everyone, unless they opted out of being listed", () => {
  const db = migratedAround(
    "0042_titles_and_visibility.sql",
    `INSERT INTO chapters (id, slug, display_name, visibility) VALUES
       ('open', 'open', 'Open', 'public'), ('closed', 'closed', 'Closed', 'members_only');
     INSERT INTO users (id, email, display_name, show_on_about) VALUES
       ('chair', 'c@example.org', 'Chair', 1), ('shy-chair', 's@example.org', 'Shy', 0),
       ('closed-chair', 'd@example.org', 'Closed', 1), ('member', 'm@example.org', 'Member', 1);
     INSERT INTO user_roles (id, user_id, chapter_id, role) VALUES
       ('r1', 'chair', 'open', 'chair'), ('r2', 'shy-chair', 'open', 'chair'),
       ('r3', 'closed-chair', 'closed', 'chair'), ('r4', 'member', 'open', 'member');`,
  );
  const rows = db.prepare("SELECT id, handle_visibility FROM users ORDER BY id").all();
  assert.deepEqual(Object.fromEntries(rows.map((row) => [row.id, row.handle_visibility])), {
    chair: "public",
    "closed-chair": "members",
    member: "members",
    "shy-chair": "admins",
  });
});

it("make a members-only chapter one nobody can sign up to, and leave the rest alone", () => {
  const db = migratedAround(
    "0046_invitation_only.sql",
    `INSERT INTO chapters (id, slug, display_name, visibility, accepting_members) VALUES
       ('open', 'open', 'Open', 'public', 1), ('closed', 'closed', 'Closed', 'members_only', 1);`,
  );
  const rows = db.prepare("SELECT id, accepting_members FROM chapters ORDER BY id").all();
  assert.deepEqual(Object.fromEntries(rows.map((row) => [row.id, row.accepting_members])), {
    closed: 0,
    open: 1,
  });
});

it("keep every email off for whoever had turned off the one choice that covered them", () => {
  const db = migratedAround(
    "0047_notification_choices.sql",
    `INSERT INTO users (id, email, notify_chapter_changes) VALUES
       ('off', 'off@example.org', 0), ('on', 'on@example.org', 1);`,
  );
  const rows = db
    .prepare("SELECT id, notify_chapter_changes + notify_chapter_roles + notify_team_offers AS n FROM users")
    .all();
  assert.deepEqual(Object.fromEntries(rows.map(({ id, n }) => [id, n])), { off: 0, on: 3 });
});

it("read what members wrote about themselves into choices, where it plainly says, and confirm none", () => {
  const rows = [
    // [gender, race_ethnicity, political_orientation, location] and what each is read as
    [
      ["F", "White", "Liberal", "Los Angeles, CA"],
      ["woman", ["white"], "liberal", "CA"],
    ],
    [
      ["Male.", "Black / White", "centrist", "Austin Texas"],
      ["man", ["black", "white"], "moderate", "TX"],
    ],
    [
      ["non-binary", "African-American", "anarchist", "near me"],
      ["other", ["black"], "other", null],
    ],
    [
      ["Prefer not to say", "non-white", "Far left", "Charleston, West Virginia"],
      ["prefer_not", ["other"], "very_liberal", "WV"],
    ],
    [
      ["trans woman", "human", "far-right", "Washington, D.C."],
      ["other", ["other"], "very_conservative", "DC"],
    ],
    [
      [null, null, null, null],
      [null, null, null, null],
    ],
  ];
  const quoted = (value) => (value === null ? "NULL" : `'${value}'`);
  const db = migratedAround(
    "0048_survey_choices.sql",
    rows
      .map(
        ([said], i) => `INSERT INTO users (id, email) VALUES ('u${i}', 'u${i}@example.org');
          INSERT INTO member_surveys (user_id, gender, race_ethnicity, political_orientation, location)
          VALUES ('u${i}', ${said.map(quoted).join(", ")});`,
      )
      .join("\n"),
  );
  rows.forEach(([said, read], i) => {
    const row = db.prepare("SELECT * FROM member_surveys WHERE user_id = ?").get(`u${i}`);
    assert.deepEqual(
      [row.gender_choice, JSON.parse(row.races), row.political_choice, row.state_code],
      read,
      String(said),
    );
    assert.deepEqual([row.gender, row.race_ethnicity, row.political_orientation, row.location], said);
    assert.equal(row.confirmed_at, null);
  });
});
