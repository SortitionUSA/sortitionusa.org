// Updates Democracy Without Politicians' map renderer in public/assemblies/map/, which the
// assemblies page mounts, to COMMIT of their private repository (README.md, "The assemblies
// map"). Only dwp-map-config.mjs there is this site's own, so it isn't copied. Bump COMMIT,
// run this, and commit what changed.
//
//   node scripts/fetch-dwp-map.mjs [checkout]
//
// With no checkout, it reads COMMIT's files from GitHub through the gh CLI, which needs
// access to the repository (GH_TOKEN, in CI).
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const REPO = "smash1gordon/sortition-map-code";
const COMMIT = "b5f8e7735207c39cbaf1b3d635dd661604165d53";
const OUT = fileURLToPath(new URL("../public/assemblies/map/", import.meta.url));
const FILES = [
  "dwp-map-embed.mjs",
  "dwp-map-host.mjs",
  "dwp-map-feed.mjs",
  "dwp-map-runtime.js",
  "dwp-map-layout.js",
  "dwp-map.css",
  "dwp-map.html",
];

const source = process.argv[2];
const read = (file) =>
  source
    ? readFileSync(join(source, file))
    : execFileSync("gh", [
        "api",
        "-H",
        "Accept: application/vnd.github.raw",
        `repos/${REPO}/contents/${file}?ref=${COMMIT}`,
      ]);

for (const file of FILES) writeFileSync(join(OUT, file), read(file));
