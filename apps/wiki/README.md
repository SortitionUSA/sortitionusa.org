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
npm run test:smoke  # builds the image, installs it against an empty database, loads a page, makes a preview's copy
npm run lint:fix    # Prettier --write
```

Locally there is no chapters to sign in through, so the install's
administrator logs in with a password: `Admin`, `local-only-password`
(`compose.yaml`). Deployed, nobody has a password. `docker compose down -v` forgets the local database, and the
next `npm run dev` installs a fresh one.

## How it fits together

| Piece                                    | What it does                                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `src/index.ts`                           | The Worker: redirects HTTP to HTTPS and hands every request to the one container, with its configuration |
| `Dockerfile`                             | The official `mediawiki` image, without its web installer, with the files below                          |
| `scripts/site-skin.mjs`                  | The website's header, footer and default skin, as a stylesheet and script the image serves on every page |
| `container/LocalSettings.php`            | The whole configuration; every secret and per-environment value is an environment variable               |
| `container/start.sh`                     | Installs MediaWiki into an empty database, otherwise runs `update.php` once per new image, beside Apache |
| `container/apache.conf`                  | `/wiki/<title>` URLs, and the visitor's address from `CF-Connecting-IP`                                  |
| `compose.yaml`                           | The same image locally, against a throwaway MariaDB                                                      |
| `preview/clean.sql`, `scripts/*preview*` | Branch previews; see "Previews" below                                                                    |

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

A login's groups are synced as it signs in. When chapters takes something
away, it ends the person's wiki sessions through back-channel logout: it POSTs
a logout token to PluggableAuth's `rest.php/pluggableauth/v1/logout`, and the
OpenID Connect extension ends every session they have, so the next sign-in
asks chapters again (chapters' `docs/auth.md`). Should that fail to arrive,
there is no "keep me logged in": a wiki session ends after an idle hour.

The emailed link has to be opened in the browser the sign-in started in: the
wiki checks that the answer comes back to the session that asked for it.
Opened anywhere else, it signs that browser in to chapters, and the wiki
refuses the answer; starting again from the wiki there then works.

Email is sent through Resend once the environment has a `RESEND_API_KEY`, and
not at all until then.

## The site's look

Every page carries the main website's header band and menu above it and its
footer band below, after Vector's own footer, and Vector 2022 is restyled in
the default skin. `scripts/site-skin.mjs` makes a stylesheet and a
script of what the sites themselves draw from — the skin in `packages/skins`,
and the menu, footer and skin rendering in `packages/astro`
(`src/organization/menu.ts`, `src/organization/footer.ts`,
`src/skins/files.ts`, `src/skins/default.ts`).
The Dockerfile runs it, and `container/LocalSettings.php` loads both on every
page as ResourceLoader modules, sign-in pages included. The menu's and
footer's links to the website go to the environment's `WEBSITE_ORIGIN`, but for
the menu's Wiki item, which stays on the wiki, and Join, which goes to sign-up
on chapters' global host (the environment's `WIKI_OIDC_ISSUER`), so one image
serves both environments.

So a change to the skin, the default skin, the menu or the footer reaches the wiki with
its next deploy, and nothing about the look is edited on the wiki itself. The
image is built from the repository's root to read `packages/`, and the root's
`.dockerignore` lets in only the files it reads: one more file the script
imports goes there.

The bands appear a moment after the page, once the script runs. Their styles
copy `packages/astro`'s `layouts/website/Header.astro`, `Footer.astro` and
`OrganizationFooter.astro`, `components/NavMenu.astro` and `styles/base.css`'s
`.button`, which MediaWiki can't render, so a change to how those look is made
in the script too.

## CI and deploys

`wiki-pull-request.yml` runs `npm run ci` and the smoke test on every pull
request that touches this directory, `packages/astro`, `packages/skins`, the
root's `.dockerignore` or a `wiki-` workflow, and then deploys its preview
(below).

`wiki-deploy-staging.yml` deploys staging on every push to `main` that touches
the same paths, and `wiki-deploy-production.yml` production on every push to
`env/production`, each after the same checks. Both run
`_wiki-deploy.yml`: it backs the database up, then `wrangler deploy` builds
the image on the runner, pushes it to Cloudflare's registry and rolls the
container out. The wiki isn't part of `deploy-staging.yml` or
`deploy-production.yml`, which order the projects that read the shared D1
database behind its migrations; the wiki reads none of it.

## Previews

Each pull request that passes those checks gets a wiki of its own at
`https://<branch>--wiki.sortitionusa-previews.dev`, linked from the pull
request's "View deployment". `<branch>` is the prefix chapters' preview of the
same branch has (apps/chapters, `scripts/preview-alias.mjs`), because that is
where the preview signs in.

| Piece                         | What it is                                                                                   |
| ----------------------------- | -------------------------------------------------------------------------------------------- |
| The Worker `wiki-pr-<n>`      | The `preview` environment in `wrangler.jsonc`, with a container application of the same name |
| The database `wiki_pr_<n>`    | On staging's server: a copy of staging's wiki, cleaned by `preview/clean.sql`                |
| `scripts/preview-database.sh` | Makes the copy, once per pull request, and drops it                                          |
| `scripts/delete-previews.sh`  | Deletes a preview's Worker, container application and database                               |

Unlike chapters' and the website's previews, these aren't versions of one
Worker: a container rolls out only with a deploy, and each preview has a
database of its own, so each pull request has a Worker, a container and a
database, deployed like staging's.

**The database.** The pull request's first deploy copies staging's wiki into
`wiki_pr_<n>`, leaving out `objectcache`'s rows as a backup does, and cleans
it. MediaWiki can't delete accounts, so they stay as names alone: their
passwords, emails, tokens, groups, preferences, watchlists and links to
chapters accounts go, and so do the IP addresses in recent changes and
blocks. Every later push
keeps the database, so what someone edits in a preview lasts as long as the
pull request; the new image updates its schema as staging's would, which is a
rehearsal of that update. A copy cut off part way has no stamp
(`wiki-preview-copied`, in `updatelog`), and the next run makes it again. To
start a preview over from staging, drop its database
(`scripts/preview-database.sh drop <n>`) and push again.

**Signing in.** Through the branch's chapters preview, at
`<branch>--chapters.sortitionusa-previews.dev`, against the preview D1
database and its people. That preview exists only when the branch changes
something chapters builds from; for any other branch the wiki preview is
read-only, since nobody can sign in. Copied staging accounts are never signed
back in to: the issuer differs, and a name already taken gets a free one.

**Teardown.** `wiki-preview-teardown.yml` deletes a pull request's preview
when it closes, and `wiki-preview-sweep.yml` deletes every preview with no
open pull request each Monday, finding them by Worker, container application
or database. Both go through Cloudflare's API, because `wrangler delete`, run
in CI, leaves a Worker's container application running and billing.

**No preview** for a pull request from a fork or Dependabot, whose runs get
no secrets, nor for one whose branch makes the same alias as another open
pull request's (`feat/x` and `feat-x`, say): the host is that one's, and the
run says so in a warning. A closed pull request's preview left on the host is
deleted to make way.

### Setting up previews

Once, after staging's wiki is set up:

1. **The previews' zone** is chapters', `sortitionusa-previews.dev`, with its
   wildcard DNS record (apps/chapters, `preview/README.md`). Each preview's
   route is more specific than chapters' router's, so it wins.
2. **`scripts/create-preview-user.sh`** asks for the staging server's
   address, staging's database name (`wiki`) and the admin user, and makes
   two users there: `wiki_preview_copy`, which can only read staging's
   database, for the copy; and `wiki_preview`, which can do everything to a
   `wiki_pr_` database and nothing to any other, which CI makes and drops
   them as and the previews run as. Neither can change staging. It stores
   their credentials, a `WIKI_SECRET_KEY` and a `WIKI_OIDC_CLIENT_SECRET` on the
   GitHub Environment `wiki-preview`, and puts the same client secret on
   chapters' preview Worker. Run it again only to change them all: every open
   preview then has to be deployed again, by a push or a re-run of its job,
   before it can reach its database or sign anyone in.
3. **A Cloudflare token** on `wiki-preview` (or at repository level), with
   what staging's needs and Workers Routes:Edit on the previews' zone.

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
4. **The database.** A MariaDB Cloud server comes with an admin login and no
   database, so the wiki's is made by hand: a database, and a user with
   rights on it alone, so the Worker never holds the admin password. Connect
   as the admin, with the host and port from the server's Connect dialog, using
   the MariaDB client (`brew install mariadb` on a Mac):

   ```sh
   mariadb --host <host> --port <port> --user <admin user> -p
   ```

   Or, without installing it, the client in Docker:

   ```sh
   docker run --rm -it mariadb:11.4 mariadb \
     --host <host> --port <port> --user <admin user> -p \
     --ssl-ca /etc/ssl/certs/ca-certificates.crt
   ```

   ```sql
   CREATE DATABASE wiki;
   CREATE USER 'wiki'@'%' IDENTIFIED BY '<password>';
   GRANT SELECT, INSERT, UPDATE, DELETE,
         CREATE, ALTER, INDEX, DROP,
         CREATE TEMPORARY TABLES, LOCK TABLES
     ON wiki.* TO 'wiki'@'%';
   ```

   The privileges are listed because `GRANT ALL` is refused (error 1044):
   MariaDB Cloud's admin doesn't hold every privilege itself, and an account
   can only grant what it holds. These are the ones MediaWiki uses, schema
   changes included, since the container installs and updates the wiki as
   this user. MariaDB Cloud's password policy wants an uppercase letter, a
   lowercase one, a digit and a symbol, which
   `echo "$(openssl rand -base64 24 | tr '+/' '-_')-Aa1"` always gives.

   No `REQUIRE SSL`, though it reads as the safe choice. On Serverless a
   connection reaches the server through MariaDB Cloud's proxy, and the server
   refuses a `REQUIRE SSL` user over the proxy's own connection: the login
   hangs for a while, then fails with "Lost connection to server during
   query" (2013). Only the admin login, which has no such requirement, gets
   through. The connection over the internet is still encrypted, because the
   clients insist on it: the wiki (`$wgDBssl`), the backup's `--ssl-ca`, and
   `scripts/create-backup-user.sh`.

   Nothing on the server side can require it. The proxy accepts unencrypted
   connections, and Serverless's configuration has no `require_secure_transport`.
   So every client has to insist on TLS and check the certificate itself, as
   these three do: never connect with `--skip-ssl`, or with a tool that
   doesn't verify the server.

   Leave the server's allowlist unset. One that is set has to admit any
   address, because Cloudflare's containers have no fixed outbound addresses
   and the backup runs on GitHub's runners, so it would guard nothing; the
   password and TLS are what guard the server.

   The wiki, the backup and `scripts/create-backup-user.sh` all check the
   server's certificate against the images' public certificate authorities.
   MariaDB Cloud's chains to Google Trust Services' GTS Root R1, which they
   trust, so the CA file MariaDB Cloud offers to download isn't needed. If a
   server ever presents a certificate those authorities don't cover, the
   connection above fails with a certificate error; the wiki would then need
   that CA's PEM in the image and named in `sslCAFile` (`LocalSettings.php`),
   and the backup (`_wiki-deploy.yml`) and the script the same file as their
   `--ssl-ca`.

5. **The backup user.** `scripts/create-backup-user.sh staging` asks for the
   database's address, its name (`wiki`, from step 4) and the admin login, makes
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

   `WIKI_DB_SERVER` is `host:port`, and `WIKI_DB_NAME`, `WIKI_DB_USER` and
   `WIKI_DB_PASSWORD` are the database and user from step 4, never the
   admin's. `WIKI_SECRET_KEY` signs sessions; make it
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
