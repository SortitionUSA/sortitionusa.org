/*
 * Proves a D1 export restores: loads it into an empty local D1 database the
 * way `wrangler d1 execute --file` would load it into a new remote one, then
 * checks the copy holds every row the export wrote, passes SQLite's
 * quick_check and foreign key check (D1 refuses integrity_check), and takes
 * this checkout's pending migrations.
 *
 *   npm run backup:verify -- backup.sql
 *
 * Each row of an export is one `INSERT INTO "<table>"` line — wrangler writes
 * a newline inside a value as `char(10)` — so counting those lines is the
 * number of rows the restore must end up with.
 */
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);

// A table name as an export writes it: double-quoted with "" for a quote,
// or, in a CREATE TABLE copied from the migrations, possibly bare.
const NAME = String.raw`(?:"((?:[^"]|"")+)"|([^\s("]+))`;
const unquote = ([, quoted, bare]) => quoted?.replaceAll('""', '"') ?? bare;

/** The rows the export writes, by table. */
export function expectedRowCounts(sql) {
  const counts = new Map();
  for (const match of sql.matchAll(new RegExp(`^INSERT INTO ${NAME}`, "gm"))) {
    const table = unquote(match);
    counts.set(table, (counts.get(table) ?? 0) + 1);
  }
  return counts;
}

/** The tables the export creates. */
export function exportedTables(sql) {
  return [...sql.matchAll(new RegExp(`^CREATE TABLE (?:IF NOT EXISTS )?${NAME}`, "gm"))].map(unquote);
}

/** Every way the restored counts fall short of, or exceed, the export's. */
export function rowCountMismatches(expected, actual) {
  const tables = new Set([...expected.keys(), ...actual.keys()]);
  return [...tables]
    .sort()
    .filter((t) => (expected.get(t) ?? 0) !== (actual.get(t) ?? 0))
    .map((t) => `${t}: export has ${expected.get(t) ?? 0} rows, restore has ${actual.get(t) ?? 0}`);
}

/** Each schema object one side has and the other lacks or defines otherwise. */
export function schemaDifferences(expected, actual) {
  const key = (o) => `${o.type} ${o.name}`;
  const want = new Map(expected.map((o) => [key(o), o.sql]));
  const have = new Map(actual.map((o) => [key(o), o.sql]));
  return [...new Set([...want.keys(), ...have.keys()])].sort().flatMap((k) => {
    if (!have.has(k)) return [`${k}: missing from the restore`];
    if (!want.has(k)) return [`${k}: in the restore, not the migrations`];
    return want.get(k) === have.get(k) ? [] : [`${k}: defined differently`];
  });
}

const quote = (name) => `"${name.replaceAll('"', '""')}"`;

async function wrangler(persistTo, ...args) {
  const { stdout } = await run(
    "npx",
    ["wrangler", "d1", ...args, "DB", "--local", "--persist-to", persistTo],
    { maxBuffer: 64 * 1024 * 1024, env: { ...process.env, WRANGLER_SEND_METRICS: "false" } },
  );
  return stdout;
}

/** Each statement's rows, in order. */
async function query(persistTo, sql) {
  const out = await wrangler(persistTo, "execute", "--json", "--command", sql);
  // From the line the JSON starts on, past any banner wrangler prints first.
  return JSON.parse(out.slice(out.search(/^\[/m))).map((statement) => statement.results);
}

// Miniflare's own bookkeeping, and SQLite's, are no part of the schema.
const schema = async (persistTo) =>
  (
    await query(
      persistTo,
      "SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'",
    )
  )[0];

async function main(file) {
  const sql = await readFile(file, "utf8");
  const expected = expectedRowCounts(sql);
  const tables = exportedTables(sql);
  if (!tables.includes("d1_migrations")) {
    throw new Error(`${file} has no d1_migrations table; it is not a whole-database export.`);
  }

  const dir = await mkdtemp(join(tmpdir(), "verify-backup-"));
  const restored = join(dir, "restored");
  const fresh = join(dir, "fresh");
  // What the migrations build from nothing, for the restore to match at the end.
  // Handled here so a failure isn't unhandled before it is awaited.
  const freshSchema = wrangler(fresh, "migrations", "apply").then(() => schema(fresh));
  freshSchema.catch(() => {});
  try {
    await wrangler(restored, "execute", "--file", file);
    console.log(`Restored ${file}: ${tables.length} tables.`);

    // sqlite_sequence is in the export as rows, not as a CREATE TABLE. One
    // row of subqueries rather than a UNION, which D1 caps at a few terms.
    const counted = [...new Set([...tables, ...expected.keys()])];
    const [[row], integrity, orphans] = await query(
      restored,
      [
        `SELECT ${counted.map((t, i) => `(SELECT count(*) FROM ${quote(t)}) AS c${i}`).join(", ")}`,
        "PRAGMA quick_check",
        "PRAGMA foreign_key_check",
      ].join("; "),
    );
    const actual = new Map(counted.map((t, i) => [t, row[`c${i}`]]));
    const problems = rowCountMismatches(expected, actual);
    if (integrity.length !== 1 || integrity[0].quick_check !== "ok") {
      problems.push(`quick_check: ${JSON.stringify(integrity)}`);
    }
    if (orphans.length) problems.push(`foreign_key_check: ${JSON.stringify(orphans)}`);
    if (problems.length)
      throw new Error(`The restore does not match the export:\n  ${problems.join("\n  ")}`);
    for (const [t, n] of [...expected].sort()) console.log(`  ${t}: ${n}`);

    // A restored database is only back in service once the code deployed in
    // front of it can migrate it, so this checkout's migrations must apply —
    // and leave the schema they build from nothing. That also catches an
    // export cut short between statements, which every check above passes.
    process.stdout.write(await wrangler(restored, "migrations", "apply"));
    const differences = schemaDifferences(await freshSchema, await schema(restored));
    if (differences.length) {
      throw new Error(`The restored schema differs from the migrations':\n  ${differences.join("\n  ")}`);
    }
    console.log("The backup restores.");
  } finally {
    await freshSchema.catch(() => {});
    await rm(dir, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  // npm runs scripts from the package; a relative path was typed elsewhere.
  const [arg] = process.argv.slice(2);
  const file = arg && resolve(process.env.INIT_CWD ?? process.cwd(), arg);
  if (!file) {
    console.error("Usage: npm run backup:verify -- <backup.sql>");
    process.exit(2);
  }
  main(file).catch((error) => {
    // A failed wrangler call's message carries its stdout, where --json
    // writes the error.
    console.error(error.message);
    process.exit(1);
  });
}
