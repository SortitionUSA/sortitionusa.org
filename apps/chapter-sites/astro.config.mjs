import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";

export default defineConfig({
  output: "server",
  adapter: cloudflare({
    // We serve uploaded photos ourselves via src/pages/media, not through
    // Astro's <Image /> component, and don't want a Cloudflare Images
    // binding (a paid product) provisioned for no reason.
    imageService: "passthrough",
  }),
  build: {
    // Astro inlines small stylesheets into <style> blocks by default. Those
    // can't be allowed by `style-src 'self'`, and hashing them would tie the
    // policy to the build output — keeping CSS in files under /_astro/ (which
    // are immutable-cached) lets the policy stay a static string in
    // src/middleware.ts.
    inlineStylesheets: "never",
  },
  security: {
    checkOrigin: true,
  },
});
