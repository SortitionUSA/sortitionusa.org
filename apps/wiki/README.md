# wiki

Sortition USA's wiki: MediaWiki 1.43 (the long-term-support release), in a
[Cloudflare Container](https://developers.cloudflare.com/containers/) behind a
small Worker, with its database on MariaDB Cloud. Staging is at
`wiki.sortitionusa.dev`; there is no production yet.

Needs Docker, and Node 26.8.1 (see `.nvmrc`) for the Worker. Run commands from
this directory.

```sh
npm install
npm run dev         # the wiki at http://localhost:8080, against a local MariaDB
npm run ci          # Prettier, typecheck, and a dry run of the staging deploy
npm run test:smoke  # builds the image, installs it against an empty database, loads a page
npm run lint:fix    # Prettier --write
```

Locally the administrator is `Admin` with the password `local-only-password`
(`compose.yaml`). `docker compose down -v` forgets the local database, and the
next `npm run dev` installs a fresh one.

## How it fits together

| Piece                         | What it does                                                                                             |
| ----------------------------- | -------------------------------------------------------------------------------------------------------- |
| `src/index.ts`                | The Worker: redirects HTTP to HTTPS and hands every request to the one container, with its configuration |
| `Dockerfile`                  | The official `mediawiki` image, without its web installer, with the files below                          |
| `container/LocalSettings.php` | The whole configuration; every secret and per-environment value is an environment variable               |
| `container/start.sh`          | Installs MediaWiki into an empty database, otherwise runs `update.php` once per new image, beside Apache |
| `container/apache.conf`       | `/wiki/<title>` URLs, and the visitor's address from `CF-Connecting-IP`                                  |
| `compose.yaml`                | The same image locally, against a throwaway MariaDB                                                      |

The container's disk is wiped whenever it sleeps (after 15 idle minutes) or
redeploys, so nothing may live there: pages, accounts and the parser cache are
all in the database. That's why **uploads are off** — they would be written to
that disk. Turning them on means storing them in R2, through MediaWiki's `AWS`
extension.

Only one container runs at a time (`max_instances` in `wrangler.jsonc`, and
one named instance in `src/index.ts`), because a start may update the schema;
the old and new overlap only while a deploy hands over. `update.php` runs once
per image (its stamp is recorded in the `updatelog` table), not on every cold
start, because it ends by emptying the object cache: a deploy that changes
the image logs every editor out, and nothing else does. A failed install or
update stops the container, and the next request tries again.

Anyone can read; only an account can edit, and only an administrator creates
accounts (`Special:CreateAccount`). Email — password resets, mostly — is sent
through Resend once the environment has a `RESEND_API_KEY`, and not at all
until then.

## CI and deploys

`wiki-pull-request.yml` runs `npm run ci` and the smoke test on every pull
request that touches this directory or a `wiki-` workflow. There is no
preview: it would need a database of its own.

`wiki-deploy-staging.yml` deploys staging on every push to `main` that touches
the same paths, after the same checks. `wrangler deploy` builds the image on
the runner, pushes it to Cloudflare's registry and rolls the container out.
The wiki isn't part of `deploy-staging.yml`, which orders the projects that
read the shared D1 database behind its migrations; the wiki reads none of it.

## Setting up staging

Once, before the first deploy:

1. **Workers Paid.** Containers are not on the Free plan.
2. **A token that can deploy containers.** The `CLOUDFLARE_API_TOKEN` the
   workflow uses (on the GitHub Environment `wiki-staging`, or at repository
   level) needs Workers Scripts:Edit, Workers Routes:Edit on
   `sortitionusa.dev`, and Containers:Edit, beside the account's
   `CLOUDFLARE_ACCOUNT_ID` variable.
3. **DNS.** A proxied record for `wiki.sortitionusa.dev`. The route in
   `wrangler.jsonc` catches it before chapters' wildcard does.
4. **The database.** On MariaDB Cloud: an empty database, a user who owns it,
   and an allowlist that admits Cloudflare's containers. Their outbound
   addresses aren't fixed, so that means any address; the user's password and
   TLS are what guard it. `LocalSettings.php` checks the server's certificate
   against the image's public CAs, so a certificate from MariaDB Cloud's own
   CA would be refused: if the wiki can't connect, that CA's PEM needs adding
   to the image and naming in `sslCAFile`.
5. **The Worker's secrets.** Every one of them is the Worker's alone, and the
   Worker passes them to the container:

   ```sh
   for name in WIKI_DB_SERVER WIKI_DB_NAME WIKI_DB_USER WIKI_DB_PASSWORD \
               WIKI_SECRET_KEY WIKI_ADMIN_USER WIKI_ADMIN_PASSWORD; do
     npx wrangler secret put "$name" --env staging
   done
   npx wrangler secret put RESEND_API_KEY --env staging  # optional; no email without it
   ```

   `WIKI_DB_SERVER` is `host:port`. `WIKI_SECRET_KEY` signs sessions; make it
   64 hex characters (`openssl rand -hex 32`). `WIKI_ADMIN_USER` and
   `WIKI_ADMIN_PASSWORD` name the first administrator, and are read only by
   the install, which happens on the container's first start against the
   empty database.

Deploy, put the secrets, then visit: the first visit starts the container,
which installs the wiki in the background. Give it a minute, log in as the
administrator, and delete `WIKI_ADMIN_USER` and `WIKI_ADMIN_PASSWORD`
(`npx wrangler secret delete <name> --env staging`), which nothing reads again.
