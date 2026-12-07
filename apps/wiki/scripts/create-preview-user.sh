#!/bin/sh
# Sets up the staging server and GitHub for the wiki's branch previews (README.md,
# "Previews"). Run once, and again only to change every password and secret
# it makes: open previews then can't reach their databases, nor sign in,
# until each is deployed again, by a push or a re-run of its job.
#
#   scripts/create-preview-user.sh
#
# On the staging server, two users:
#   wiki_preview_copy  reads staging's wiki database, for the copy a preview
#                      starts from. Only CI holds it.
#   wiki_preview       does everything to wiki_pr_ databases, and nothing to
#                      any other. CI makes and drops them as it; the preview
#                      Workers run as it.
#
# On the GitHub Environment `wiki-preview`, their credentials and the server's
# address, and the two secrets every preview shares: WIKI_SECRET_KEY, and the
# WIKI_OIDC_CLIENT_SECRET it shares with chapters' preview Worker, which this
# puts there too.
#
# Asks for the server's host and port, staging's database name, and a MariaDB
# admin user allowed to create users, whose password is used once, here, and
# stored nowhere. Needs Docker, `gh` signed in with access to the repository's
# environments, and wrangler signed in to the Cloudflare account.
set -eu
cd "$(dirname "$0")/.."

printf 'Database host: '
read -r host
printf 'Database port: '
read -r port
printf "Staging's database name: "
read -r database
printf 'Admin user: '
read -r admin
printf 'Admin password: '
# Not echoed when typed, and echoing again however the script ends; stty
# fails harmlessly when the input is a pipe.
trap 'stty echo 2>/dev/null || true' EXIT
trap 'exit 130' INT TERM
stty -echo 2>/dev/null || true
read -r admin_password
stty echo 2>/dev/null || true
echo

# The name is written into SQL as an identifier, which can't be a bound
# parameter; refusing anything else keeps it from being more than one.
case "$database" in
  *[!A-Za-z0-9_]* | "")
    echo "The database name may only hold letters, digits and underscores." >&2
    exit 1
    ;;
esac

# MariaDB Cloud enforces simple_password_check: an uppercase letter, a
# lowercase one, a digit and a symbol. 33 random bytes of base64url give 44
# characters with no padding; the suffix guarantees each class whatever the
# random part holds. `-` and `_` are safe in the SQL string below.
password() { echo "$(openssl rand -base64 33 | tr '+/' '-_')-Aa1"; }
# Not staging's backup user, which has the same grant: its password is on
# the GitHub Environment wiki-staging, which a preview's job can't read.
copy_user=wiki_preview_copy
copy_password=$(password)
preview_user=wiki_preview
preview_password=$(password)

# The privileges are the wiki user's (README.md, "Setting up an
# environment"), CREATE and DROP included, which on a pattern let the user
# make and drop the databases it matches. `\_` because `_` is a wildcard
# there too. No REQUIRE SSL, for the reason create-backup-user.sh gives;
# through stdin, so no password is in a process's arguments.
MYSQL_PWD=$admin_password docker run --rm -i --network host -e MYSQL_PWD mariadb:11.4@sha256:3142de550b6cd60c30636e2b260eb2f923fe10a5675e88dc86a8ea09eacda8c5 mariadb \
  --host "$host" --port "$port" --user "$admin" \
  --ssl-ca /etc/ssl/certs/ca-certificates.crt <<SQL
CREATE OR REPLACE USER '$copy_user'@'%' IDENTIFIED BY '$copy_password';
GRANT SELECT ON \`$database\`.* TO '$copy_user'@'%';
CREATE OR REPLACE USER '$preview_user'@'%' IDENTIFIED BY '$preview_password';
GRANT SELECT, INSERT, UPDATE, DELETE,
      CREATE, ALTER, INDEX, DROP,
      CREATE TEMPORARY TABLES, LOCK TABLES
  ON \`wiki\_pr\_%\`.* TO '$preview_user'@'%';
SQL

github_environment=wiki-preview
# Created only when missing: a PUT to one that exists could reset the
# protection rules it leaves out.
if ! gh api "repos/{owner}/{repo}/environments/$github_environment" >/dev/null 2>&1; then
  gh api --method PUT "repos/{owner}/{repo}/environments/$github_environment" >/dev/null
fi
gh variable set WIKI_DB_HOST --env "$github_environment" --body "$host"
gh variable set WIKI_DB_PORT --env "$github_environment" --body "$port"
gh variable set WIKI_STAGING_DB_NAME --env "$github_environment" --body "$database"
gh variable set WIKI_COPY_USER --env "$github_environment" --body "$copy_user"
gh variable set WIKI_PREVIEW_USER --env "$github_environment" --body "$preview_user"
printf '%s' "$copy_password" | gh secret set WIKI_COPY_PASSWORD --env "$github_environment"
printf '%s' "$preview_password" | gh secret set WIKI_PREVIEW_PASSWORD --env "$github_environment"
openssl rand -hex 32 | tr -d '\n' | gh secret set WIKI_SECRET_KEY --env "$github_environment"

# The secret chapters' preview Worker and every wiki preview share, so the
# branch's wiki can sign in at the branch's chapters (apps/chapters,
# docs/environments.md). `versions secret put`, as chapters' bootstrap puts
# preview's secrets: that Worker's versions are uploaded, never deployed, and
# `secret put` refuses one whose newest version isn't deployed. A branch's
# chapters preview has it from its next upload.
oidc_secret=$(openssl rand -hex 32)
printf '%s' "$oidc_secret" | gh secret set WIKI_OIDC_CLIENT_SECRET --env "$github_environment"
printf '%s' "$oidc_secret" | (cd ../chapters && npx wrangler versions secret put WIKI_OIDC_CLIENT_SECRET --env preview)

echo "$github_environment holds the previews' credentials and secrets, and chapters-preview its half of the sign-in."
