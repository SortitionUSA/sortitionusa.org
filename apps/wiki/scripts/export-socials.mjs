#!/usr/bin/env node
// Writes Sortition USA's channels elsewhere, as the shared database keeps them
// (organization_socials), to organization-socials.json beside package.json,
// where the image's build reads them for the footer (scripts/site-skin.mjs).
// The image can't read the database itself, so this runs before every build
// of it: the deploy's, against its environment's database, and the local ones
// (`npm run dev`, `npm run test:smoke`), against the local copy, which it
// migrates first so a fresh checkout or a CI runner has the table.
//
//   node scripts/export-socials.mjs [--env staging|production]

import { execFile } from "node:child_process";
import { writeFileSync } from "node:fs";
import { promisify } from "node:util";
import { SOCIALS_QUERY } from "../../../packages/astro/src/organization/socials.ts";

const run = promisify(execFile);
const environment = process.argv[2] === "--env" ? process.argv[3] : undefined;
if (process.argv[2] && !environment) {
  console.error("Usage: node scripts/export-socials.mjs [--env <environment>]");
  process.exit(1);
}

const wrangler = "node_modules/.bin/wrangler";
const config = ["--config", "../../packages/database/wrangler.jsonc"];
const local = ["--local", "--persist-to", "../../packages/database/.wrangler/state"];
const where = environment ? ["--remote", "--env", environment] : local;

// With --json, wrangler reports a failure as JSON on stdout rather than on stderr.
function fail(what, error) {
  console.error(`Could not ${what} the ${environment ?? "local"} database.`);
  console.error(error.stdout || error.stderr || error);
  process.exit(1);
}

if (!environment) {
  try {
    // CI=true answers the confirmation wrangler would otherwise wait on.
    await run(wrangler, ["d1", "migrations", "apply", "DB", ...config, ...local], {
      env: { ...process.env, CI: "true" },
    });
  } catch (error) {
    fail("migrate", error);
  }
}

let stdout;
try {
  ({ stdout } = await run(
    wrangler,
    ["d1", "execute", "DB", "--json", "--command", SOCIALS_QUERY, ...config, ...where],
    { maxBuffer: 16 * 1024 * 1024 },
  ));
} catch (error) {
  fail("read the socials from", error);
}
// Wrangler can print a banner ahead of the JSON.
const [{ results }] = JSON.parse(stdout.slice(stdout.indexOf("[")));
writeFileSync("organization-socials.json", `${JSON.stringify(results, null, 2)}\n`);
console.log(`Wrote ${results.length} socials from the ${environment ?? "local"} database.`);
