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
  migrations_dir: string;
}

interface WranglerConfig {
  d1_databases: D1Binding[];
  env: Record<string, { d1_databases: D1Binding[] }>;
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
      // Relative to each file, so compared once resolved.
      expect(fileURLToPath(new URL(actual.migrations_dir, appConfig))).toBe(
        fileURLToPath(new URL(expected.migrations_dir, sharedConfig)),
      );
    });
  }
});
