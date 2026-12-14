import { parsePreviewHost, previewHostname, previewOrigin, WEBSITE_TENANT } from "./routing";

/**
 * The previews zone's Worker: it answers for `*.<PREVIEWS_ROOT_DOMAIN>` and
 * hands each request to the branch version the hostname names — chapters', or
 * for `<alias>--www`, the main website's, so that every site of a branch's
 * preview shares the zone's cookie domain, as they share the root domain
 * deployed.
 *
 * It exists because a zone route binds to a Worker's *deployed* version, and a
 * branch preview is an uploaded version that was deliberately not deployed. The
 * only way to reach one is its alias URL on workers.dev, which no DNS record of
 * ours can point at — so something has to stand on the zone and fetch it.
 *
 * What it must not become is a rewriting proxy. It changes nothing about the
 * response, and the only thing it adds to the request is the hostname the
 * browser actually asked for, which the app cannot otherwise learn: by the time
 * the request arrives at an alias URL, its Host says workers.dev. The app
 * restores it (packages/astro/preview/entry/restore.mjs) before Astro sees the request, so
 * `Origin` still matches the app's own origin and the CSRF check behaves
 * exactly as it does in production.
 */
interface RouterEnv {
  /** The previews zone, e.g. `sortitionusa-previews.dev`. */
  PREVIEWS_ROOT_DOMAIN: string;
  /** chapters' preview Worker's name, which its alias URLs are built from. */
  PREVIEW_WORKER_NAME: string;
  /** The website's preview Worker's name, which serves `<alias>--www`. */
  PREVIEW_WEBSITE_WORKER_NAME: string;
  /** The account's workers.dev subdomain. */
  PREVIEW_WORKERS_SUBDOMAIN: string;
  /** Shared with both preview Workers; without it the forwarded hostname is ignored. */
  PREVIEW_SHARED_SECRET: string;
}

function notFound(): Response {
  return new Response("Not found", { status: 404 });
}

export default {
  async fetch(request: Request, env: RouterEnv): Promise<Response> {
    const url = new URL(request.url);

    const parsed = parsePreviewHost(request.headers.get("host") ?? url.host, env.PREVIEWS_ROOT_DOMAIN);
    if (!parsed) return notFound();

    // Both Workers are uploaded under the branch's one alias
    // (packages/astro/preview/alias.mjs), so the hostname's alias reaches either.
    const worker =
      parsed.tenant === WEBSITE_TENANT ? env.PREVIEW_WEBSITE_WORKER_NAME : env.PREVIEW_WORKER_NAME;
    // A router deployed from an older config has no website Worker to name.
    const origin = worker && previewOrigin(parsed.alias, worker, env.PREVIEW_WORKERS_SUBDOMAIN);
    if (!origin) return notFound();

    const headers = new Headers(request.headers);
    // Rebuilt from the parsed halves rather than passed through, so what the
    // app is told is a hostname this Worker has already validated the shape of
    // — and `set` replaces any copy the client sent rather than adding to it.
    headers.set("x-preview-host", previewHostname(parsed, env.PREVIEWS_ROOT_DOMAIN));
    headers.set("x-preview-secret", env.PREVIEW_SHARED_SECRET);
    // Belongs to the hostname we came in on; the fetch below derives its own
    // from the target URL, and leaving this one set would contradict it.
    headers.delete("host");

    // The path is set onto the origin, never resolved against it. A pathname
    // beginning with `//` is a scheme-relative reference, so
    // `new URL("//evil.example/x", origin)` is `https://evil.example/x` — the
    // base's authority is discarded — and this Worker would have fetched an
    // attacker's host with the shared secret attached, then returned whatever
    // came back as if it were the preview's own page.
    const target = new URL(origin);
    target.pathname = url.pathname;
    target.search = url.search;

    // The assignments above cannot move the origin, so this only ever fires if
    // one of them is later replaced by something that can.
    if (target.origin !== origin) return notFound();

    return fetch(
      new Request(target, {
        method: request.method,
        headers,
        body: request.body,
        // The app answers the SSO handoff, the alignment bounce and every
        // login with a redirect to another of its own hostnames. Following
        // them here would resolve them against workers.dev and hand the
        // browser a page it never asked for, from a URL it cannot see.
        redirect: "manual",
      }),
    );
  },
};
