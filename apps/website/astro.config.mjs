// @ts-check
import { createReadStream, existsSync } from "node:fs";
import process from "node:process";
import { URL, fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import { chapterOrigin } from "./chapter-origin.mjs";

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
  // Not Astro's default 4321, which apps/chapters' dev server takes: run both
  // and chapters' links to the website (its local WEBSITE_ORIGIN) land here.
  server: { port: 4322 },
  // packages/astro installs its own astro to typecheck itself; the site's is the one that runs.
  vite: {
    plugins: [peopleMedia],
    define: { "import.meta.env.CHAPTER_ORIGIN": JSON.stringify(chapterOrigin(process.env.CLOUDFLARE_ENV)) },
    resolve: { dedupe: ["astro"] },
  },
});
