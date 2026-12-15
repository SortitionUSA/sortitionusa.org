import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  expectedRowCounts,
  exportedTables,
  rowCountMismatches,
  schemaDifferences,
} from "../scripts/verify-backup.mjs";

// The shape `wrangler d1 export` writes, a newline in a value included.
const EXPORT = `PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE IF NOT EXISTS "d1_migrations"(
		id INTEGER PRIMARY KEY AUTOINCREMENT
);
INSERT INTO "d1_migrations" ("id") VALUES(1);
CREATE TABLE users (id TEXT PRIMARY KEY, bio TEXT);
INSERT INTO "users" ("id","bio") VALUES('u1',replace('one\\nINSERT INTO "users" two','\\n',char(10)));
INSERT INTO "users" ("id","bio") VALUES('u2','');
CREATE TABLE "odd ""name""" (x);
INSERT INTO "odd ""name""" ("x") VALUES(1);
DELETE FROM sqlite_sequence;
INSERT INTO "sqlite_sequence" VALUES('d1_migrations',1);
CREATE INDEX idx_users ON users (id);
`;

describe("expectedRowCounts", () => {
  it("counts one row per INSERT line, by table", () => {
    assert.deepEqual(Object.fromEntries(expectedRowCounts(EXPORT)), {
      d1_migrations: 1,
      users: 2,
      'odd "name"': 1,
      sqlite_sequence: 1,
    });
  });
});

describe("exportedTables", () => {
  it("names each table the export creates", () => {
    assert.deepEqual(exportedTables(EXPORT), ["d1_migrations", "users", 'odd "name"']);
  });
});

describe("rowCountMismatches", () => {
  it("passes counts that agree", () => {
    assert.deepEqual(rowCountMismatches(new Map([["users", 2]]), new Map([["users", 2]])), []);
  });

  it("names a table short of rows, and one the export never wrote", () => {
    assert.deepEqual(
      rowCountMismatches(
        new Map([["users", 2]]),
        new Map([
          ["users", 1],
          ["events", 3],
        ]),
      ),
      ["events: export has 0 rows, restore has 3", "users: export has 2 rows, restore has 1"],
    );
  });
});

describe("schemaDifferences", () => {
  const table = (name, sql = `CREATE TABLE ${name} (id)`) => ({ type: "table", name, sql });

  it("passes the same schema", () => {
    assert.deepEqual(schemaDifferences([table("users")], [table("users")]), []);
  });

  it("names what is missing, extra, or defined otherwise", () => {
    assert.deepEqual(
      schemaDifferences(
        [table("users"), table("events")],
        [table("users", "CREATE TABLE users (id, x)"), table("stray")],
      ),
      [
        "table events: missing from the restore",
        "table stray: in the restore, not the migrations",
        "table users: defined differently",
      ],
    );
  });
});
