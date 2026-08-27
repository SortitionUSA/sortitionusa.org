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
  security: {
    checkOrigin: true,
  },
});
