/*
 * Wraps a built preview bundle in ./entry/preview-entry.mjs, so the Worker
 * puts the browser's hostname back before Astro handles the request. Run from
 * the site's own directory, chapters' or the website's:
 *
 *   CLOUDFLARE_ENV=preview npm run build && node ../../packages/astro/preview/wrap-entry.mjs
 *
 * @astrojs/cloudflare owns the entry: it writes dist/server/entry.mjs and
 * names it in dist/server/wrangler.json, and offers no hook to wrap it. So the
 * wrapping happens here, after the build, by copying two files in beside the
 * entry and repointing `main` at the outer one.
 *
 * Why a build step rather than a branch inside src/middleware.ts: Astro runs
 * its origin check ahead of user middleware, and that check compares the
 * browser's `Origin` against the request URL — which on a preview's alias URL
 * is a workers.dev hostname, so every form submission would answer 403. The
 * only place to fix the URL is before Astro is handed the request.
 *
 * It refuses to run against any other environment's bundle. That is the point
 * of doing it this way: staging and production do not contain this code to
 * disable, and cannot be made to by running the wrong command.
 */
import { copyFile, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = new URL("./", import.meta.url);
const serverDir = new URL("dist/server/", pathToFileURL(`${process.cwd()}/`));
const configPath = new URL("wrangler.json", serverDir);

const ENTRY = "preview-entry.mjs";
const RESTORE = "preview-restore.mjs";

const config = JSON.parse(await readFile(configPath, "utf8"));

/*
 * The flattened config is the build's own record of which environment it was
 * built for, so this reads the answer rather than trusting an argument. A
 * bundle without a preview prefix is a staging or production bundle, whatever
 * the caller believed.
 */
const prefix = config.vars?.PREVIEW_HOST_PREFIX;
if (!prefix) {
  console.error(
    `${fileURLToPath(configPath)} sets no PREVIEW_HOST_PREFIX, so it was not built for a preview ` +
      `(worker: ${config.name}). Build with CLOUDFLARE_ENV=preview first; refusing to wrap it.`,
  );
  process.exit(1);
}

if (config.main !== "entry.mjs") {
  console.error(`Expected the adapter's entry to be "entry.mjs", found ${JSON.stringify(config.main)}.`);
  process.exit(1);
}

await copyFile(new URL("entry/restore.mjs", here), new URL(RESTORE, serverDir));
await copyFile(new URL("entry/preview-entry.mjs", here), new URL(ENTRY, serverDir));

config.main = ENTRY;
await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);

console.log(`Wrapped ${config.name} (prefix ${prefix}): main is now ${ENTRY}.`);
