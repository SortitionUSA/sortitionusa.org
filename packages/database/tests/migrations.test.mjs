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
