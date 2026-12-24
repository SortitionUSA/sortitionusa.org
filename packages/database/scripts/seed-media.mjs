// Adds one folder of media/ to its bucket, each file at its path under media/,
// skipping any key the bucket already holds. Never overwrites: an object there
// may since have been replaced on purpose, and the bucket is the record of it,
// not this folder.
//
//   node scripts/seed-media.mjs people-media people --remote
//   node scripts/seed-media.mjs library-media library --local --persist-to ../../packages/database/.wrangler/state
//
// Run from a project that has wrangler installed; the flags after the folder
// go to every `wrangler r2 object` call. The bucket is an argument rather than
// read from wrangler.jsonc so that a project can run this without installing
// this package's dependencies. `--from <dir>`, in place of the folder, adds the
// files of one outside media/: the website's sample chapter's images.

import { execFile } from "node:child_process";
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const MEDIA = fileURLToPath(new URL("../media/", import.meta.url));

// The types the website serves inline. Anything else here is a mistake, and
// is refused rather than uploaded as something a browser might render.
const CONTENT_TYPES = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

export function contentType(file) {
  const type = CONTENT_TYPES[file.slice(file.lastIndexOf(".") + 1).toLowerCase()];
  if (!type) throw new Error(`${file} is not a PNG, JPEG, WebP or GIF.`);
  return type;
}

export function mediaFiles(root = MEDIA) {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith("."))
    .map((entry) => {
      const path = join(entry.parentPath, entry.name);
      return { path, key: relative(root, path).split(sep).join("/") };
    })
    .sort((a, b) => a.key.localeCompare(b.key));
}

/** The files in one folder of media/. Refuses a folder it hasn't, which would otherwise seed nothing. */
export function folderFiles(folder) {
  const files = mediaFiles().filter(({ key }) => key.startsWith(`${folder}/`));
  if (files.length === 0) throw new Error(`media/ has no folder ${folder}.`);
  return files;
}

// `wrangler r2 object get` has no existence check of its own, so a missing key
// is told apart from every other failure by the error wrangler prints for it.
// Anything else — no credentials, no bucket — stops the run rather than being
// taken for "missing" and uploaded over.
export async function seed(bucket, files, wrangler) {
  const added = [];
  const kept = [];
  for (const { path, key } of files) {
    const type = contentType(path);
    try {
      await wrangler(["r2", "object", "get", `${bucket}/${key}`, "--pipe"]);
      kept.push(key);
      continue;
    } catch (error) {
      if (!/specified key does not exist/i.test(`${error.stdout ?? ""}${error.stderr ?? ""}`)) throw error;
    }
    await wrangler(["r2", "object", "put", `${bucket}/${key}`, "--file", path, "--content-type", type]);
    added.push(key);
  }
  return { added, kept };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [bucket, ...rest] = process.argv.slice(2);
  const outside = rest[0] === "--from";
  const [folder, ...location] = outside ? rest.slice(1) : rest;
  if (!folder || folder.startsWith("--") || location.length === 0) {
    console.error(
      "Usage: node seed-media.mjs <bucket> (<folder> | --from <dir>) (--remote | --local [--persist-to <dir>])",
    );
    process.exit(2);
  }
  const wrangler = (args) =>
    promisify(execFile)("node_modules/.bin/wrangler", [...args, ...location], {
      maxBuffer: 64 * 1024 * 1024,
    });
  const { added, kept } = await seed(bucket, outside ? mediaFiles(folder) : folderFiles(folder), wrangler);
  for (const key of added) console.log(`added ${bucket}/${key}`);
  console.log(`${added.length} added, ${kept.length} already there.`);
}
