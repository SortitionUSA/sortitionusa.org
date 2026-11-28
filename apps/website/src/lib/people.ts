import { execFile } from "node:child_process";
import { promisify } from "node:util";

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

const QUERY = "SELECT name, role, section, photo, photo_position, bio FROM people ORDER BY section, position";

// In the message itself, because Astro prints a build error's message and not its cause.
// With --json, wrangler reports a failure as JSON on stdout rather than on stderr.
export function wranglerFailure(error: unknown): string {
  const { stdout = "", stderr = "" } = (error ?? {}) as { stdout?: string; stderr?: string };
  try {
    const { error: failure } = JSON.parse(stdout.slice(stdout.indexOf("{"))) as {
      error: { text: string; notes?: { text: string }[] };
    };
    return [failure.text, ...(failure.notes ?? []).map((note) => note.text)].join("\n");
  } catch {
    return stderr.trim() || String(error);
  }
}

// Through wrangler rather than a binding: the site is static, so the database is read once,
// by the build, and the build is not a Worker.
async function query(): Promise<PersonRow[]> {
  const environment = process.env.CLOUDFLARE_ENV;
  const where = environment
    ? ["--remote", "--env", environment]
    : ["--local", "--persist-to", ".wrangler/state"];
  const args = ["d1", "execute", "DB", "--json", "--command", QUERY];
  args.push("--config", "../../packages/database/wrangler.jsonc", ...where);

  let stdout: string;
  try {
    ({ stdout } = await promisify(execFile)("node_modules/.bin/wrangler", args, {
      maxBuffer: 16 * 1024 * 1024,
    }));
  } catch (error) {
    const hint = environment ? "" : " Has `npm run db:migrate:local` been run?";
    throw new Error(
      `Could not read people from the ${environment ?? "local"} database.${hint}\n${wranglerFailure(error)}`,
      { cause: error },
    );
  }
  // Wrangler can print a banner ahead of the JSON.
  const [result] = JSON.parse(stdout.slice(stdout.indexOf("["))) as [{ results: PersonRow[] }];
  return result.results;
}

let people: Promise<Record<PersonRow["section"], Person[]>> | undefined;

export function getPeople() {
  people ??= query().then((rows) => ({
    staff: rows.filter((row) => row.section === "staff").map(personFromRow),
    advisor: rows.filter((row) => row.section === "advisor").map(personFromRow),
  }));
  return people;
}
