/**
 * Puts back the hostname the browser asked for, on a request that reached a
 * branch preview through the previews router.
 *
 * A preview is an uploaded Worker version, reachable only at its alias URL on
 * workers.dev, so by the time a request arrives its Host says workers.dev and
 * the app would resolve no tenant at all. The router forwards the real
 * hostname in a header; this turns it back into the request's own URL and Host
 * before Astro sees either.
 *
 * Doing it here rather than in src/middleware.ts is not a preference. Astro
 * puts its origin check ahead of user middleware, and that check compares the
 * browser's `Origin` against the request URL's origin — on a workers.dev URL
 * those never match, so every form submission in every preview would answer
 * 403. Restoring the URL first means the check sees what it sees in
 * production, rather than being taught an exception.
 *
 * None of this is reachable outside a preview. Staging and production set none
 * of the three values below, and the build only writes this file into the
 * bundle for the preview environment (scripts/build-preview-entry.mjs) — so
 * there the code is not merely inert, it is absent.
 */

const HOST_HEADER = "x-preview-host";
const SECRET_HEADER = "x-preview-secret";

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Compared as digests, not as strings: both sides are then a fixed length
 * unrelated to the secret's own bytes, so how far the comparison gets says
 * nothing about how much of the secret was guessed right.
 */
async function secretMatches(offered, expected) {
  if (!offered) return false;
  return (await sha256Hex(offered)) === (await sha256Hex(expected));
}

/**
 * The hostnames this preview is allowed to be told it is serving: one label
 * under its own root domain, carrying its own prefix.
 *
 * Checked even though the secret already vouched for the caller, because the
 * two answer different questions. The secret says the router sent this; this
 * says the router stayed inside the namespace it was given. Without it, a
 * secret that ever leaked would turn the app into something that will claim to
 * be any hostname at all — including one whose cookies it has no business
 * setting.
 */
function namesThisPreview(claimed, env) {
  const root = env.ROOT_DOMAIN.toLowerCase();
  if (!claimed.endsWith(`.${root}`)) return false;

  const label = claimed.slice(0, -(root.length + 1));
  return !label.includes(".") && label.startsWith(env.PREVIEW_HOST_PREFIX.toLowerCase());
}

export async function restorePreviewRequest(request, env) {
  // Absent anywhere but a preview, which is what makes every line below
  // unreachable in staging and production without naming them.
  if (!env.PREVIEW_SHARED_SECRET || !env.PREVIEW_HOST_PREFIX || !env.ROOT_DOMAIN) return request;

  const claimed = request.headers.get(HOST_HEADER)?.toLowerCase();
  if (!claimed) return request;

  if (!(await secretMatches(request.headers.get(SECRET_HEADER), env.PREVIEW_SHARED_SECRET))) return request;
  if (!namesThisPreview(claimed, env)) return request;

  const url = new URL(request.url);
  url.host = claimed;

  const headers = new Headers(request.headers);
  headers.set("host", claimed);
  // Nothing downstream should be able to tell it was proxied, and a handler
  // that learned to read these would be reading the router's word for its
  // tenant rather than its own hostname.
  headers.delete(HOST_HEADER);
  headers.delete(SECRET_HEADER);

  return new Request(url, { method: request.method, headers, body: request.body });
}
