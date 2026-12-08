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
 * Shared by every site with a preview on the previews zone: chapters', which
 * answers as any of its tenants, and the website's, which answers as one
 * hostname alone (`PREVIEW_HOST_LABEL`, below).
 *
 * None of this is reachable outside a preview. Staging and production set none
 * of the three values below, and the build only writes this file into the
 * bundle for the preview environment (../wrap-entry.mjs) — so there the code
 * is not merely inert, it is absent.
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
 * under its own root domain, carrying its own prefix — and where the site has
 * one hostname of its own (`PREVIEW_HOST_LABEL`, the website's `www`), that
 * label and no other.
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
  const prefix = env.PREVIEW_HOST_PREFIX.toLowerCase();
  if (env.PREVIEW_HOST_LABEL) return label === `${prefix}${env.PREVIEW_HOST_LABEL.toLowerCase()}`;
  return !label.includes(".") && label.startsWith(prefix);
}

/**
 * Whether this Worker is a preview at all. Absent anywhere but one, which is
 * what makes everything below unreachable in staging and production without
 * naming either.
 */
function isPreview(env) {
  return Boolean(env.PREVIEW_SHARED_SECRET && env.PREVIEW_HOST_PREFIX && env.ROOT_DOMAIN);
}

export async function restorePreviewRequest(request, env) {
  if (!isPreview(env)) return request;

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

/**
 * Where to send someone who opened a preview's alias URL directly.
 *
 * `wrangler versions upload` prints that URL and the dashboard lists it, so it
 * is the address people actually have — and on it the app knows no tenant and
 * every hostname it builds points somewhere else, so what it can honestly do
 * is say where the preview really lives: the site's own hostname, or for
 * chapters, which has many, the branch's accounts host, the one choice that
 * needs nothing from a URL that names no tenant.
 *
 * Only for a request that arrived on some other hostname: one already under
 * the preview's own root domain is the app's to answer, whether or not it
 * resolves to a tenant. And only for a GET or HEAD, since a redirect drops a
 * body and silently losing a form submission is worse than refusing it.
 */
export function previewRedirect(request, env) {
  const label = env.PREVIEW_HOST_LABEL ?? env.GLOBAL_ADMIN_SUBDOMAIN;
  if (!isPreview(env) || !label) return null;
  if (request.method !== "GET" && request.method !== "HEAD") return null;

  const url = new URL(request.url);
  const root = env.ROOT_DOMAIN.toLowerCase();
  const host = (request.headers.get("host") ?? url.host).toLowerCase().split(":")[0];
  if (host === root || host.endsWith(`.${root}`)) return null;

  const home = `${env.PREVIEW_HOST_PREFIX.toLowerCase()}${label.toLowerCase()}.${root}`;
  return new Response(null, {
    status: 302,
    headers: { location: `https://${home}${url.pathname}${url.search}` },
  });
}
