import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "jsonc-parser";
import { describe, expect, it } from "vitest";

/**
 * The database is shared with other projects, and packages/database says
 * which one each environment uses. Wrangler can't import that, so the binding
 * here restates it — and a copy that drifted would point this Worker at a
 * different database from everyone else's, or migrate one nobody reads.
 */
interface D1Binding {
  binding: string;
  database_name: string;
  database_id: string;
  migrations_dir?: string;
}

interface R2Binding {
  binding: string;
  bucket_name: string;
}

interface WranglerConfig {
  d1_databases: D1Binding[];
  r2_buckets?: R2Binding[];
  env: Record<string, { d1_databases: D1Binding[]; r2_buckets?: R2Binding[] }>;
}

const read = (url: URL) => parse(readFileSync(url, "utf8")) as WranglerConfig;
const appConfig = new URL("../../wrangler.jsonc", import.meta.url);
const sharedConfig = new URL("../../../../packages/database/wrangler.jsonc", import.meta.url);
const app = read(appConfig);
const shared = read(sharedConfig);

const environments = (config: WranglerConfig): Array<[string, D1Binding[]]> => [
  ["local (top level)", config.d1_databases],
  ...Object.entries(config.env).map(([name, env]): [string, D1Binding[]] => [name, env.d1_databases]),
];

const db = (bindings: D1Binding[]) => bindings.find(({ binding }) => binding === "DB");

describe("the DB binding", () => {
  it("exists in every environment packages/database defines, and no others", () => {
    const names = (config: WranglerConfig) =>
      environments(config)
        .map(([name]) => name)
        .sort();
    expect(names(app)).toEqual(names(shared));
  });

  for (const [name, bindings] of environments(shared)) {
    it(`names the shared database in ${name}`, () => {
      const expected = db(bindings)!;
      const actual = db(Object.fromEntries(environments(app))[name]!)!;
      expect(actual.database_name).toBe(expected.database_name);
      expect(actual.database_id).toBe(expected.database_id);
    });
  }

  it("finds the shared migrations locally", () => {
    const local = (config: WranglerConfig, at: URL) =>
      fileURLToPath(new URL(db(config.d1_databases)!.migrations_dir!, at));
    expect(local(app, appConfig)).toBe(local(shared, sharedConfig));
  });

  // Only packages/database migrates a deployed database, after its backup and
  // before every project that reads it. A migrations_dir here would let this
  // project migrate one around that, from a script or a workflow of its own.
  it("can't migrate a deployed database", () => {
    for (const [name, env] of Object.entries(app.env)) {
      expect(db(env.d1_databases)!.migrations_dir, name).toBeUndefined();
    }
  });
});

/**
 * Account photos live in the people-media bucket packages/database also
 * names per environment; a copy that drifted would store uploads in a bucket
 * nothing else reads, and miss the leadership photos 0025 points at.
 */
describe("the PEOPLE_MEDIA binding", () => {
  const buckets = (config: WranglerConfig) =>
    Object.fromEntries(
      [
        ["local", config.r2_buckets] as const,
        ...Object.entries(config.env).map(([name, env]) => [name, env.r2_buckets] as const),
      ].map(([name, bindings]) => [
        name,
        bindings?.find(({ binding }) => binding === "PEOPLE_MEDIA")?.bucket_name,
      ]),
    );

  it("names packages/database's bucket in every environment", () => {
    expect(buckets(app)).toEqual(buckets(shared));
  });

  it("is what `npm run media:seed:local` fills", () => {
    const { scripts } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
    expect(scripts["media:seed:local"]).toContain(` ${buckets(app).local} `);
  });
});
