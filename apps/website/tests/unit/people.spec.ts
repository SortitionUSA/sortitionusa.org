import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import advisors from "../../src/data/advisors.json";
import team from "../../src/data/team.json";

// packages/database/migrations/0013_people.sql copies the people the site
// lists into the database, ahead of the site reading them from there. Until it
// does, both are the record, and this keeps them the same one. D1 is SQLite,
// so the migrations run here as they would there.
const migrations = new URL("../../../../packages/database/migrations/", import.meta.url);
const db = new DatabaseSync(":memory:");
for (const file of readdirSync(migrations).sort()) db.exec(readFileSync(new URL(file, migrations), "utf8"));

interface Person {
  name: string;
  role?: string;
  photo?: string;
  crop?: string;
  bio: string[];
}

const fromDatabase = (section: string): Person[] =>
  db
    .prepare("SELECT name, role, photo, photo_position, bio FROM people WHERE section = ? ORDER BY position")
    .all(section)
    .map((row) => ({
      name: row.name as string,
      ...(row.role ? { role: row.role as string } : {}),
      ...(row.photo ? { photo: `/people/${row.photo}` } : {}),
      ...(row.photo_position ? { crop: row.photo_position as string } : {}),
      bio: (row.bio as string).split("\n\n"),
    }));

const sorted = (person: Person) => Object.fromEntries(Object.entries(person).sort());

describe("the people in the database", () => {
  it("are the staff and team leaders in team.json, in order", () => {
    expect(fromDatabase("staff").map(sorted)).toEqual(team.map(sorted));
  });

  it("are the advisors in advisors.json, in order", () => {
    expect(fromDatabase("advisor").map(sorted)).toEqual(advisors.map(sorted));
  });
});
