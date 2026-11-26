# Branch previews

Everything here runs only for a branch preview. Staging and production do not
contain it — see [the isolation tests](../tests/unit/preview-isolation.spec.ts)
for what holds that.

A preview serves every tenant of one branch, one DNS label deep:

```
pr42--dc.sortitionusa-previews.dev      the dc chapter, on branch pr42
pr42--chapters.sortitionusa-previews.dev   that branch's global admin site
```

One label, because that is what the zone's Universal SSL certificate covers.
Nesting a branch instead (`dc.pr42.<zone>`) puts its tenants two deep, which
needs a certificate per branch.

## The two pieces

**`router/`** — a Worker on the previews zone. A zone route binds to a Worker's
_deployed_ version, and a branch preview is an uploaded version that was
deliberately never deployed, so the only way to reach one is its alias URL on
workers.dev. This stands on the zone, works out which branch and tenant a
hostname names, and fetches that alias. It changes nothing about the response.

**`entry/`** — the preview Worker's entry, wrapping the one
`@astrojs/cloudflare` builds. The router's fetch arrives with a workers.dev
Host, so this puts the browser's hostname back before Astro is handed the
request. It has to happen there rather than in `src/middleware.ts`, because
Astro runs its origin check ahead of user middleware and that check compares
`Origin` against the request URL — on a workers.dev URL those never match, so
every form submission would answer 403.

The forwarded hostname is trusted only with the router's shared secret, and
only when it names this preview's own namespace.

## Deploying

The router, once per zone:

```bash
npx wrangler deploy --config preview/router/wrangler.jsonc
printf '%s' "$SECRET" | npx wrangler secret put PREVIEW_SHARED_SECRET --config preview/router/wrangler.jsonc
```

A branch, per push (CI):

```bash
CLOUDFLARE_ENV=preview npm run build
node scripts/build-preview-entry.mjs      # refuses any bundle that isn't a preview
npx wrangler versions upload --env preview --preview-alias "$ALIAS"
```
