# Branch previews

Everything here runs only for a branch preview. Staging and production do not
contain it — see [the isolation tests](../tests/unit/preview-isolation.spec.ts)
for what holds that.

A preview serves every tenant of one branch, one DNS label deep:

```
pr42--dc.sortitionusa-previews.dev         the dc chapter, on branch pr42
pr42--accounts.sortitionusa-previews.dev   that branch's accounts host
pr42--www.sortitionusa-previews.dev        that branch's main website (below)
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

**`packages/astro/preview/entry/`** — the preview Worker's entry, wrapping the
one `@astrojs/cloudflare` builds, and shared with the main website's preview.
The router's fetch arrives with a workers.dev Host, so this puts the
browser's hostname back before Astro is handed the request. It has to happen
there rather than in `src/middleware.ts`, because Astro runs its origin check
ahead of user middleware and that check compares `Origin` against the request
URL — on a workers.dev URL those never match, so every form submission would
answer 403.

The forwarded hostname is trusted only with the router's shared secret, and
only when it names this preview's own namespace.

## The main website

The router serves the same branch's website preview too, at
`<alias>--www.<zone>` (`WEBSITE_TENANT` in `router/src/routing.ts`; `www` is a
slug no chapter can take). It fetches the website's preview Worker
(`website-preview`) at the same alias, so both projects upload a branch under
one alias (`packages/astro/preview/alias.mjs`, which leaves room for the longer
Worker name). On the zone, the website shares the chapters' cookie domain, as
it shares the root domain deployed, so signing in hands off to it.

The website's entry is wrapped the same way, and answers only as
`<prefix>www` (`PREVIEW_HOST_LABEL`), so even the router's secret can't make it
claim a chapter's hostname. Its Worker needs the same `PREVIEW_SHARED_SECRET`
(apps/website/README.md, "Setting previews up, once").

## Deploying

The router is deployed by hand, once per zone — the commands are in
[environments.md](../docs/environments.md#branch-previews), step 5 — and no
workflow deploys it, so redeploy it after a change here, such as the website's
tenant.

A branch is uploaded per push by `chapters-pull-request.yml`'s preview job:

```bash
sed -i "s/REPLACE_PER_BRANCH--/$ALIAS--/g" wrangler.jsonc   # the branch's hostname prefix
CLOUDFLARE_ENV=preview npm run build
node ../../packages/astro/preview/wrap-entry.mjs           # refuses any bundle that isn't a preview
npx wrangler versions upload --env preview --preview-alias "$ALIAS"
```
