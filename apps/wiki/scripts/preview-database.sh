#!/usr/bin/env bash
# Makes or drops a pull request's preview database, wiki_pr_<number>, on the
# staging server.
#
#   scripts/preview-database.sh create 42
#   scripts/preview-database.sh drop 42
#   scripts/preview-database.sh list     # the numbers of every one there is
#
# `create` copies staging's wiki into it and cleans the copy
# (preview/clean.sql), once: a database already made is left alone, so what
# someone edits in a preview stays until the pull request closes. A copy that
# stopped part way has no stamp, and is made again from the start.
#
# Two users' credentials, from the GitHub Environment `wiki-preview`, which
# scripts/create-preview-user.sh makes: one that can only read staging's
# database, for the copy, and one that can only touch wiki_pr_ databases,
# which the previews run as too. Neither can change staging.
#
#   WIKI_DB_HOST, WIKI_DB_PORT    the staging server
#   WIKI_STAGING_DB_NAME          staging's wiki database
#   WIKI_COPY_USER, WIKI_COPY_PASSWORD
#   WIKI_PREVIEW_USER, WIKI_PREVIEW_PASSWORD
#
# The smoke test runs it against its local database, which has no
# certificate, with WIKI_DB_SSL=false and the Compose network in
# WIKI_DB_NETWORK, so preview/clean.sql is tried against this image's schema
# on every pull request. Needs Docker.
set -euo pipefail
cd "$(dirname "$0")/.."

action=${1:-}
number=${2:-}
case "$action" in create | drop | list) ;; *) action= ;; esac
case "$number" in "" | 0* | *[!0-9]*) number= ;; esac
if [ -z "$action" ] || { [ -z "$number" ] && [ "$action" != list ]; }; then
  echo "Usage: $0 create|drop <pull request number>, or $0 list" >&2
  exit 2
fi

# Digits only, checked above, so this is safe as an identifier in the SQL.
database="wiki_pr_$number"
# What says the copy finished and was cleaned, in MediaWiki's own log of
# updates, which the copy brings with it.
stamp="wiki-preview-copied"

if [ "${WIKI_DB_SSL:-true}" = "true" ]; then
  # The public CAs, against which MariaDB Cloud's certificate checks, as the
  # wiki and the deploy's backup check it (README.md, "Setting up an
  # environment").
  tls="--ssl-ca=/etc/ssl/certs/ca-certificates.crt"
else
  tls="--skip-ssl"
fi

# client <mariadb|mariadb-dump> <user> <password> [arguments…]: the client,
# with the password in the environment rather than in its arguments.
client() {
  program=$1 user=$2 password=$3
  shift 3
  MYSQL_PWD=$password docker run --rm -i --network "${WIKI_DB_NETWORK:-host}" -e MYSQL_PWD \
    mariadb:11.4@sha256:3142de550b6cd60c30636e2b260eb2f923fe10a5675e88dc86a8ea09eacda8c5 \
    "$program" --host "$WIKI_DB_HOST" --port "$WIKI_DB_PORT" --user "$user" "$tls" "$@"
}
preview() {
  client mariadb "$WIKI_PREVIEW_USER" "$WIKI_PREVIEW_PASSWORD" --batch --skip-column-names "$@"
}

if [ "$action" = list ]; then
  # `\_` because `_` is a wildcard in LIKE; MariaDB keeps it as written in
  # a string.
  printf '%s\n' "SHOW DATABASES LIKE 'wiki\_pr\_%'" | preview | sed -n 's/^wiki_pr_\([1-9][0-9]*\)$/\1/p'
  exit 0
fi

if [ "$action" = drop ]; then
  echo "DROP DATABASE IF EXISTS \`$database\`" | preview
  echo "Dropped $database."
  exit 0
fi

made=$(preview <<SQL
SELECT COUNT(*) FROM information_schema.tables
  WHERE table_schema = '$database' AND table_name = 'updatelog';
SQL
)
if [ "$made" = 1 ] && [ "$(echo "SELECT COUNT(*) FROM updatelog WHERE ul_key = '$stamp'" | preview "$database")" = 1 ]; then
  echo "$database is already made; leaving it as it is."
  exit 0
fi

echo "Copying $WIKI_STAGING_DB_NAME into $database…"
printf "DROP DATABASE IF EXISTS \`%s\`;\nCREATE DATABASE \`%s\`;\n" "$database" "$database" | preview
# objectcache's rows — sessions and caches — stay behind, as in a backup
# (_wiki-deploy.yml).
client mariadb-dump "$WIKI_COPY_USER" "$WIKI_COPY_PASSWORD" \
  --single-transaction --skip-triggers --no-tablespaces \
  --ignore-table-data "$WIKI_STAGING_DB_NAME.objectcache" \
  "$WIKI_STAGING_DB_NAME" | preview "$database"

{
  cat preview/clean.sql
  echo "INSERT INTO updatelog (ul_key) VALUES ('$stamp');"
} | preview "$database"
echo "Made $database from $WIKI_STAGING_DB_NAME, cleaned."
