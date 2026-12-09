// Copies Democracy Without Politicians' map renderer into public/assemblies/map/, which the
// assemblies page frames. The renderer is DWP's, from their private repository, and they
// haven't licensed it for republishing, so it stays out of this public repository:
// .gitignore lists the copied files, and only this site's own config and stylesheet are
// committed beside them. The data is DWP's live feed, which the config points at.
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
const COMMIT = "06658845072950b8e861b40014888ceab4137afe";
const OUT = fileURLToPath(new URL("../public/assemblies/map/", import.meta.url));
const FILES = [
  "dwp-map-entry.mjs",
  "dwp-map-feed.mjs",
  "dwp-map-runtime.js",
  "dwp-map-layout.js",
  "dwp-map.css",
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
// The page is DWP's but for this site's stylesheet, after theirs so it wins.
const html = read("dwp-map.html").toString("utf8");
const link = '<link rel="stylesheet" href="dwp-map.css">';
if (!html.includes(link)) throw new Error("dwp-map.html no longer links dwp-map.css where expected");
writeFileSync(
  join(OUT, "index.html"),
  html.replace(link, `${link}<link rel="stylesheet" href="susa-map.css">`),
);
