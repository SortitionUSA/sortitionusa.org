# wiki

Sortition USA's wiki: MediaWiki 1.43 (the long-term-support release), in a
[Cloudflare Container](https://developers.cloudflare.com/containers/) behind a
small Worker, with its database on MariaDB Cloud. Staging is at
`wiki.sortitionusa.dev` and production at `wiki.sortitionusa.org`.

Needs Docker, and Node 26.8.1 (see `.nvmrc`) for the Worker. Run commands from
this directory.

```sh
npm install
npm run dev         # the wiki at http://localhost:8080, against a local MariaDB
npm run ci          # Prettier, typecheck, and a dry run of each environment's deploy
npm run test:smoke  # builds the image, installs it against an empty database, loads a page
npm run lint:fix    # Prettier --write
```

Locally there is no chapters to sign in through, so the install's
administrator logs in with a password: `Admin`, `local-only-password`
(`compose.yaml`). Deployed, nobody has a password. `docker compose down -v` forgets the local database, and the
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

## Signing in

Everyone signs in through chapters, which is the wiki's OpenID Connect
provider (apps/chapters, `docs/auth.md`, "Signing in to the wiki"), through
MediaWiki's PluggableAuth and OpenIDConnect extensions. There are no
passwords and no sign-up: the login page sends a visitor straight to chapters,
and chapters lets in only people it gives rights here. A first sign-in makes
the wiki account, under the person's chapters display name or `Member <id>`.

Anyone can read. Writing belongs to groups, not to having an account, and each
login's groups are made exactly what chapters says:

| Group             | May                      | From chapters' capability |
| ----------------- | ------------------------ | ------------------------- |
| `editor`          | edit the general pages   | `global.wiki.edit`        |
| `sysop`           | administer the wiki      | `global.wiki.administer`  |
| `interface-admin` | edit sitewide CSS and JS | `global.wiki.administer`  |

Both of those belong to chapters' global admins today. A login also says which
chapters' sections someone may edit (`wiki_chapters`, from
`chapter.wiki.edit`, which chapter admins hold), for when the wiki has chapter
sections; until then a chapter admin can sign in and edit nothing.

Changes in chapters reach the wiki at the person's next login. There is no
"keep me logged in", so a wiki session ends after an idle hour and the next
asks chapters again — but a session in use keeps the groups it started with.

The emailed link has to be opened in the browser the sign-in started in: the
wiki checks that the answer comes back to the session that asked for it.
Opened anywhere else, it signs that browser in to chapters, and the wiki
refuses the answer; starting again from the wiki there then works.

Email is sent through Resend once the environment has a `RESEND_API_KEY`, and
not at all until then.

## CI and deploys

`wiki-pull-request.yml` runs `npm run ci` and the smoke test on every pull
request that touches this directory or a `wiki-` workflow. There is no
preview: it would need a database of its own.

`wiki-deploy-staging.yml` deploys staging on every push to `main` that touches
the same paths, and `wiki-deploy-production.yml` production on every push to
`env/production`, each after the same checks. Both run
`_wiki-deploy.yml`: it backs the database up, then `wrangler deploy` builds
the image on the runner, pushes it to Cloudflare's registry and rolls the
container out. The wiki isn't part of `deploy-staging.yml` or
`deploy-production.yml`, which order the projects that read the shared D1
database behind its migrations; the wiki reads none of it.

## Backups

Every deploy dumps the database before it deploys, so a backup always holds
the schema the previous image left: the new container updates it once it
starts. The dump is gzipped SQL in the private R2 bucket `database-backups`
— the D1 backups' bucket, and its 30-day expiry — at
`wiki-<environment>/<run>-<attempt>.sql.gz`, and the run's summary names the
object. It leaves out the rows of `objectcache`, which holds sessions and
caches. The dump logs in as a user that can only read
(`scripts/create-backup-user.sh`), whose login is the one on the GitHub
Environment.

These are snapshots before each deploy, not a schedule: an environment that
goes 30 days without a wiki deploy has none left in the bucket. Routine
backups are MariaDB Cloud's own; these are for undoing what a deploy does.

To restore one, into an empty database of the same MediaWiki version:

```sh
npx wrangler r2 object get database-backups/wiki-staging/<run>-<attempt>.sql.gz \
  --remote --file backup.sql.gz
gunzip -c backup.sql.gz | mariadb --host <host> --port <port> --user <admin> -p <database>
```

## Setting up an environment

Once per environment, staging or production, before its first deploy.
`staging` stands for either below.

1. **Workers Paid.** Containers are not on the Free plan.
2. **A token that can deploy containers.** The `CLOUDFLARE_API_TOKEN` the
   workflow uses (on the GitHub Environment `wiki-staging`, or at repository
   level) needs Workers Scripts:Edit, Workers Routes:Edit on the zone,
   Containers:Edit, and Workers R2 Storage:Edit for the backups, beside the
   account's `CLOUDFLARE_ACCOUNT_ID` variable.
3. **DNS.** A proxied record for the wiki's host (`wiki.sortitionusa.dev`,
   `wiki.sortitionusa.org`). The route in `wrangler.jsonc` catches it before
   chapters' wildcard does.
4. **The database.** On MariaDB Cloud: an empty database, a user who owns it,
   and an allowlist that admits Cloudflare's containers. Their outbound
   addresses aren't fixed, so that means any address; the user's password and
   TLS are what guard it. `LocalSettings.php` checks the server's certificate
   against the image's public CAs, so a certificate from MariaDB Cloud's own
   CA would be refused: if the wiki can't connect, that CA's PEM needs adding
   to the image and naming in `sslCAFile`, and the deploy's backup
   (`_wiki-deploy.yml`) needs the same PEM as its `--ssl-ca`.
5. **The backup user.** `scripts/create-backup-user.sh staging` asks for the
   database's address and a MariaDB Cloud login that can create users, makes
   a user that can only read the wiki's database, and stores its login on the
   GitHub Environment `wiki-staging`. A deploy without it stops before
   deploying anything.
6. **The Worker's secrets.** Every one of them is the Worker's alone, and the
   Worker passes them to the container:

   ```sh
   for name in WIKI_DB_SERVER WIKI_DB_NAME WIKI_DB_USER WIKI_DB_PASSWORD \
               WIKI_SECRET_KEY WIKI_ADMIN_USER WIKI_ADMIN_PASSWORD \
               WIKI_OIDC_CLIENT_SECRET; do
     npx wrangler secret put "$name" --env staging
   done
   npx wrangler secret put RESEND_API_KEY --env staging  # optional; no email without it
   ```

   `WIKI_DB_SERVER` is `host:port`. `WIKI_SECRET_KEY` signs sessions; make it
   64 hex characters (`openssl rand -hex 32`). `WIKI_ADMIN_USER` and
   `WIKI_ADMIN_PASSWORD` are what install.php insists on for a first
   administrator. Deployed, that account can never log in, since there are
   no passwords; administrators are chapters' global admins.
   `WIKI_OIDC_CLIENT_SECRET` is shared with chapters, which needs the same
   value as its own Worker secret of that name; chapters' `docs/environments.md`
   says how to put both at once.

Deploy, put the secrets, then visit: the first visit starts the container,
which installs the wiki in the background. Give it a minute, then log in
through chapters as a global admin, and delete `WIKI_ADMIN_USER` and
`WIKI_ADMIN_PASSWORD` (`npx wrangler secret delete <name> --env staging`),
which nothing reads again.
