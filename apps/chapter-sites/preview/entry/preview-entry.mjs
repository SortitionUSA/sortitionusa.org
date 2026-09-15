/**
 * The preview environment's Worker entry: the adapter's own entry, with the
 * request's hostname put back first. See ./restore.mjs.
 *
 * Copied next to the built entry by scripts/build-preview-entry.mjs, which
 * also points wrangler's `main` at this file — and only ever for the preview
 * environment, so no other deployment contains it.
 */
import astro from "./entry.mjs";
import { restorePreviewRequest } from "./preview-restore.mjs";

export default {
  ...astro,
  async fetch(request, env, ctx) {
    return astro.fetch(await restorePreviewRequest(request, env), env, ctx);
  },
};
