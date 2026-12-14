import { readDatabase } from "./database";

// The leadership page's people, read from the shared database when the site is built:
// the local one by default, or CLOUDFLARE_ENV's (preview, staging, production) when set.
// Pages use only `getPeople()` and `Person`.

export interface Person {
  name: string;
  role: string | null;
  photo: string | null;
  crop: string | null;
  bio: string[];
}

export interface PersonRow {
  name: string;
  role: string | null;
  section: "staff" | "advisor";
  photo: string | null;
  photo_position: string | null;
  bio: string;
}

export function personFromRow(row: PersonRow): Person {
  return {
    name: row.name,
    role: row.role,
    photo: row.photo && `/people/${row.photo}`,
    crop: row.photo_position,
    bio: row.bio.split("\n\n").filter(Boolean),
  };
}

// A linked account's own bio, written on /account, takes the place of the one stored here.
const QUERY = `SELECT people.name, people.role, people.section, people.photo, people.photo_position,
  COALESCE(NULLIF(TRIM(users.bio), ''), people.bio) AS bio
  FROM people LEFT JOIN users ON users.id = people.user_id
  ORDER BY people.section, people.position`;

function query(): Promise<PersonRow[]> {
  return readDatabase<PersonRow>(QUERY, "people");
}

let people: Promise<Record<PersonRow["section"], Person[]>> | undefined;

export function getPeople() {
  people ??= query().then((rows) => ({
    staff: rows.filter((row) => row.section === "staff").map(personFromRow),
    advisor: rows.filter((row) => row.section === "advisor").map(personFromRow),
  }));
  return people;
}
