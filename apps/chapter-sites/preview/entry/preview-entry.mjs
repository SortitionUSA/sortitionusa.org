/**
 * The preview environment's Worker entry: the adapter's own entry, with the
 * request's hostname put back first. See ./restore.mjs.
 *
 * Copied next to the built entry by scripts/build-preview-entry.mjs, which
 * also points wrangler's `main` at this file — and only ever for the preview
 * environment, so no other deployment contains it.
 */
import astro from "./entry.mjs";
import { previewRedirect, restorePreviewRequest } from "./preview-restore.mjs";

export default {
  ...astro,
  async fetch(request, env, ctx) {
    const restored = await restorePreviewRequest(request, env);

    // Unchanged means the hostname could not be established — no forwarded
    // host, or one this preview may not answer as. If the request also came in
    // on a hostname that isn't ours, it is someone holding the alias URL.
    if (restored === request) {
      const redirect = previewRedirect(request, env);
      if (redirect) return redirect;
    }

    return astro.fetch(restored, env, ctx);
  },
};
