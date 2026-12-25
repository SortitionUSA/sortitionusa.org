import { readFileSync } from "node:fs";
import { parse } from "jsonc-parser";
import { describe, expect, it } from "vitest";
import { chapterOrigin, WITHOUT_WIKI, wikiOrigin } from "../../build-vars.mjs";

// The people's photos and the library's images live in buckets packages/database
// names for each environment. Wrangler can't import that, so the bindings here
// restate it, and a copy that drifted would serve images from a bucket the seed
// never filled.
interface R2Binding {
  binding: string;
  bucket_name: string;
}

interface D1Binding {
  binding: string;
  database_name: string;
  database_id: string;
}

interface WranglerConfig {
  r2_buckets?: R2Binding[];
  d1_databases?: D1Binding[];
  env: Record<string, { r2_buckets?: R2Binding[]; d1_databases?: D1Binding[] }>;
}

const read = (path: string) => parse(readFileSync(new URL(path, import.meta.url), "utf8")) as WranglerConfig;
const site = read("../../wrangler.jsonc");
const shared = read("../../../../packages/database/wrangler.jsonc");

const buckets = (config: WranglerConfig, name: string) =>
  Object.fromEntries(
    [
      ["local", config.r2_buckets] as const,
      ...Object.entries(config.env).map(([n, e]) => [n, e.r2_buckets] as const),
    ].map(([environment, bindings]) => [
      environment,
      bindings?.find(({ binding }) => binding === name)?.bucket_name,
    ]),
  );

describe.each([
  ["PEOPLE_MEDIA", "people"],
  ["LIBRARY_MEDIA", "library"],
])("the %s binding", (binding, folder) => {
  it("names packages/database's bucket in every environment, and has no others", () => {
    expect(Object.values(buckets(site, binding))).not.toContain(undefined);
    expect(buckets(site, binding)).toEqual(buckets(shared, binding));
  });

  it("is what `npm run media:seed:local` fills", () => {
    const { scripts } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
    expect(scripts["media:seed:local"]).toContain(` ${buckets(site, binding).local} ${folder} `);
  });
});

describe("CHAPTER_ORIGIN", () => {
  // vars don't inherit, so an environment that left it out would build links to "undefined".
  it.each(["local", ...Object.keys(site.env)])("is set, with {slug}, in %s", (name) => {
    expect(() => chapterOrigin(name === "local" ? undefined : name)).not.toThrow();
  });
});

describe("WIKI_ORIGIN", () => {
  // Read into the build like CHAPTER_ORIGIN, so it is just as easy to leave out of one.
  it.each(["local", ...Object.keys(site.env).filter((name) => !WITHOUT_WIKI.includes(name))])(
    "is set in %s",
    (name) => {
      expect(wikiOrigin(name === "local" ? undefined : name)).toMatch(/^http/);
    },
  );

  it.each(WITHOUT_WIKI)("is left out of %s, which has no wiki", (name) => {
    expect(wikiOrigin(name)).toBeNull();
  });
});

// The chapters page reads the same database on request, through a binding that restates
// packages/database's for each environment, so a copy that drifted would show a database
// nothing migrates.
const databases = (config: WranglerConfig) =>
  Object.fromEntries(
    [
      ["local", config.d1_databases] as const,
      ...Object.entries(config.env).map(([n, e]) => [n, e.d1_databases] as const),
    ].map(([name, bindings]) => {
      const db = bindings?.find(({ binding }) => binding === "DB");
      return [name, db && { database_name: db.database_name, database_id: db.database_id }];
    }),
  );

describe("the DB binding", () => {
  it("names packages/database's database in every environment", () => {
    expect(databases(site)).toEqual(databases(shared));
  });
});
