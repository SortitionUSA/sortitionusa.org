// @ts-check
import { createReadStream, existsSync } from "node:fs";
import process from "node:process";
import { URL, fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";
import { defines } from "./build-vars.mjs";
import { oldPages } from "./old-pages.mjs";

const MEDIA = fileURLToPath(new URL("../../packages/database/media/", import.meta.url));

// `astro dev` runs no Worker, so it can't reach the buckets
// these images are served from. It serves the seed's own files instead, which are
// what the local buckets hold: the people's photos, and the library's seeded
// images, every one of them an approved item's. Dev only: a build never sees this.
/** @type {Record<string, string>} */
const SEED_TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
/** @type {import("vite").Plugin} */
const seedMedia = {
  name: "seed-media",
  configureServer(server) {
    for (const [prefix, folder] of [
      ["/people/", "people"],
      ["/library/images/", "library"],
    ]) {
      server.middlewares.use(prefix, (request, response, next) => {
        const name = (request.url ?? "").split("?")[0].slice(1);
        const type = SEED_TYPES[name.slice(name.lastIndexOf(".") + 1)];
        const path = `${MEDIA}${folder}/${name}`;
        if (!type || !/^[a-z0-9][a-z0-9.-]*$/.test(name) || name.includes("..") || !existsSync(path))
          return next();
        response.setHeader("Content-Type", type);
        createReadStream(path).pipe(response);
      });
    }
  },
};

// https://astro.build/config
export default defineConfig({
  // Pages folded into others — the members' into the members' home, the leadership and
  // advisors pages into the about page, the default skin's guide into the style guide — keep
  // their addresses, for what links to them.
  redirects: {
    ...oldPages,
    "/members/connect": "/members",
    "/members/calendar": "/members",
    "/leadership": "/about#leadership",
    "/advisors": "/about#advisors",
    "/guides/prince-and-friends": "/style-guide",
  },
  // Static, but for the pages that opt out with `prerender = false`: the chapters page, which
  // reads the shared database on request, and the people's photos.
  adapter: cloudflare({
    // The photos are served from the bucket as stored; there's no image binding to provision.
    imageService: "passthrough",
    // The pages built ahead read the database through the wrangler CLI (src/lib/database.ts),
    // which needs Node rather than workerd.
    prerenderEnvironment: "node",
    // The local copy of the shared database and media buckets, which chapters' dev server
    // reads and writes too (src/lib/database.ts).
    persistState: { path: "../../packages/database/.wrangler/state" },
  }),
  // Astro's sessions go unused: the account pages sign in with packages/accounts' own
  // (src/middleware.ts), and the adapter would otherwise bind a KV namespace for them and have
  // every deploy provision it.
  session: false,
  // The account pages' forms are origin-checked, as chapters' are. GET carries no check, which is
  // why a handoff has its own guards (src/pages/api/auth/sso.ts).
  // Actions' bodies are capped, by default at 1 MiB, before any handler or session check; the
  // cap is raised for the one upload that can be larger, Squarespace's contacts export (packages/
  // accounts' MAX_CONTACT_IMPORT_BYTES, held under this by tests/unit/action-body-limit.spec.ts),
  // and its confirmation, which posts the contacts back URL-encoded.
  security: { checkOrigin: true, actionBodySizeLimit: 12 * 1024 * 1024 },
  build: {
    // The account pages are served under a CSP with no inline styles (src/middleware.ts), so
    // Astro's CSS stays in files under /_astro/ rather than <style> blocks.
    inlineStylesheets: "never",
  },
  // Not Astro's default 4321, which apps/chapters' dev server takes: run both
  // and chapters' links to the website (its local WEBSITE_ORIGIN) land here.
  server: { port: 4322 },
  vite: {
    plugins: [seedMedia],
    define: defines(process.env.CLOUDFLARE_ENV),
    // The packages install their own astro, tom-select, Floating UI and ProseMirror to typecheck
    // themselves; the site's are the ones that run.
    resolve: { dedupe: ["astro", "tom-select", "@floating-ui/dom", "prosemirror-model"] },
    // Vite's dev server reads only inside this project unless told otherwise, and the pages
    // rendered on request load the packages' files through it.
    server: { fs: { allow: [".", "../../packages/astro", "../../packages/accounts"] } },
    build: {
      // And Astro inlines a script whose bundle comes in under this limit, which the account
      // pages' `script-src 'self'` blocks: zero keeps every bundle a file.
      assetsInlineLimit: 0,
    },
  },
});
