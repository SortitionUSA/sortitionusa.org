// @ts-check
import { createReadStream, existsSync } from "node:fs";
import process from "node:process";
import { URL, fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";
import { chapterOrigin, emails, wikiOrigin } from "./build-vars.mjs";

const MEDIA = fileURLToPath(new URL("../../packages/database/media/", import.meta.url));

// `astro dev` runs no Worker, so it can't reach the bucket worker/index.ts
// serves /people/ from. It serves the seed's own files instead, which are
// what a local bucket holds. Dev only: a build never sees this.
/** @type {import("vite").Plugin} */
const peopleMedia = {
  name: "people-media",
  configureServer(server) {
    server.middlewares.use("/people/", (request, response, next) => {
      const name = (request.url ?? "").split("?")[0].slice(1);
      const path = `${MEDIA}people/${name}`;
      if (!/^[a-z0-9][a-z0-9.-]*\.(jpg|png)$/.test(name) || !existsSync(path)) return next();
      response.setHeader("Content-Type", name.endsWith(".png") ? "image/png" : "image/jpeg");
      createReadStream(path).pipe(response);
    });
  },
};

// https://astro.build/config
export default defineConfig({
  // Static, but for the pages that opt out with `prerender = false`: the chapters page, which
  // reads the shared database on request, and the people's photos.
  adapter: cloudflare({
    // The photos are served from the bucket as stored; there's no image binding to provision.
    imageService: "passthrough",
    // The pages built ahead read the database through the wrangler CLI (src/lib/database.ts),
    // which needs Node rather than workerd.
    prerenderEnvironment: "node",
  }),
  // No sessions: nothing here signs anyone in, and the adapter would otherwise bind a KV
  // namespace for them and have every deploy provision it.
  session: false,
  // Not Astro's default 4321, which apps/chapters' dev server takes: run both
  // and chapters' links to the website (its local WEBSITE_ORIGIN) land here.
  server: { port: 4322 },
  // packages/astro installs its own astro to typecheck itself; the site's is the one that runs.
  vite: {
    plugins: [peopleMedia],
    define: {
      "import.meta.env.CHAPTER_ORIGIN": JSON.stringify(chapterOrigin(process.env.CLOUDFLARE_ENV)),
      "import.meta.env.WIKI_ORIGIN": JSON.stringify(wikiOrigin(process.env.CLOUDFLARE_ENV)),
      ...Object.fromEntries(
        Object.entries(emails(process.env.CLOUDFLARE_ENV)).map(([name, address]) => [
          `import.meta.env.${name}`,
          JSON.stringify(address),
        ]),
      ),
    },
    resolve: { dedupe: ["astro"] },
    // Vite's dev server reads only inside this project unless told otherwise, and the pages
    // rendered on request (the chapters page) load packages/astro's files through it.
    server: { fs: { allow: [".", "../../packages/astro"] } },
  },
});
