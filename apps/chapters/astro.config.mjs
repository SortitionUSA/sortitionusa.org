import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";

export default defineConfig({
  output: "server",
  /*
   * One URL per page. The default is "ignore", which compiles every route as
   * `^\/about\/?$` and redirects between neither spelling — so /about and
   * /about/ are one route to the router and two strings to anything matching a
   * path against a list. Astro answers the slashed spelling with a redirect to
   * the canonical one. The canonicalizing in packages/accounts' tenant/paths.ts
   * stays anyway: a rule that is only correct while a framework config says so
   * is one config edit away from being wrong.
   */
  trailingSlash: "never",
  // Sign-in sessions are our own (packages/accounts' auth/session.ts), so Astro's session store goes unused.
  // Left on, the adapter binds it to a KV namespace with no ID, which wrangler then tries to create
  // on each preview upload, failing once the namespace exists.
  session: false,
  adapter: cloudflare({
    // We serve uploaded photos ourselves via src/pages/media, not through
    // Astro's <Image /> component, and don't want a Cloudflare Images
    // binding (a paid product) provisioned for no reason.
    imageService: "passthrough",
    // The local copy of the shared database and buckets, which the website's dev server reads
    // and writes too (packages/database's README, "Locally"). The e2e suite keeps its own.
    persistState: { path: "../../packages/database/.wrangler/state" },
  }),
  build: {
    // Astro inlines small stylesheets into <style> blocks by default. Those
    // can't be allowed by `style-src 'self'`, and hashing them would tie the
    // policy to the build output — keeping CSS in files under /_astro/ (which
    // are immutable-cached) lets the policy stay a static string in
    // src/middleware.ts.
    inlineStylesheets: "never",
  },
  vite: {
    resolve: {
      // The packages install their own astro, tom-select, Floating UI and ProseMirror to typecheck
      // themselves; this app's are the ones that run.
      dedupe: [
        "astro",
        "tom-select",
        "@floating-ui/dom",
        "prosemirror-commands",
        "prosemirror-history",
        "prosemirror-keymap",
        "prosemirror-model",
        "prosemirror-schema-list",
        "prosemirror-state",
        "prosemirror-view",
      ],
    },
    // Vite's dev server reads only inside this project unless told otherwise, and every page
    // here is rendered on request, loading the packages' files through it.
    server: { fs: { allow: [".", "../../packages/astro", "../../packages/accounts"] } },
    build: {
      /*
       * And Astro inlines a *script* whose bundled chunk comes in under this
       * limit, which `script-src 'self'` blocks just as flatly — silently, in
       * the browser, for that one page. Zero keeps every bundle a file under
       * /_astro/, so whether a module is served at all stops depending on how
       * many bytes it happens to compile to.
       */
      assetsInlineLimit: 0,
    },
  },
  security: {
    checkOrigin: true,
  },
});
