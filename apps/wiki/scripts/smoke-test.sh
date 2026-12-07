#!/bin/sh
# Builds the image, installs it against an empty database as staging's first
# start will, starts it again as every cold start after that does, and checks
# each time that a page renders and the installer is gone; then makes a
# preview's database from it. Leaves nothing behind.
set -eu
cd "$(dirname "$0")/.."

project=wiki-smoke-test
compose() { docker compose -p "$project" "$@"; }
trap 'compose down -v >/dev/null 2>&1' EXIT

# Waits for the nth "up to date" in the wiki's log. A failed migration stops
# the container (container/start.sh), which ends the wait at once.
wait_for_start() {
  i=0
  until [ "$(compose logs wiki 2>&1 | grep -c "wiki-start: the database is up to date.")" -ge "$1" ]; do
    i=$((i + 1))
    if [ "$i" -gt 90 ] || [ -z "$(compose ps -q wiki)" ]; then
      compose logs wiki
      echo "The wiki never brought its database up to date." >&2
      exit 1
    fi
    sleep 2
  done
}

# expect <status> <path> [host]
expect() {
  status=$(curl -s -o /dev/null -w '%{http_code}' -H "Host: ${3:-localhost:8080}" "http://localhost:8080$2")
  if [ "$status" != "$1" ]; then
    echo "${3:-}$2 answered $status, not $1." >&2
    exit 1
  fi
  echo "${3:-}$2: $status"
}

check_pages() {
  expect 200 /wiki/Main_Page
  expect 301 /
  expect 404 /mw-config/
  # The Worker's start-up checks, which can't follow MediaWiki's redirect
  # (container/apache.conf).
  expect 204 / ping
  expect 204 / containerstarthealthcheck
}

echo "First start: installing…"
compose up -d --build wiki
wait_for_start 1
check_pages

echo "Second start: the same image, so no update…"
compose restart wiki >/dev/null
wait_for_start 2
# Once, after the install, and not again.
if [ "$(compose logs wiki 2>&1 | grep -c "Purging caches")" -ne 1 ]; then
  echo "update.php didn't run exactly once for this image." >&2
  exit 1
fi
check_pages

# What a preview's first deploy does with staging's database
# (scripts/preview-database.sh), here with this one, as the two users
# scripts/create-preview-user.sh makes, so preview/clean.sql meets this
# image's schema. The image makes the root password and logs it.
echo "A preview's database: copying and cleaning…"
root_password=$(compose logs database 2>&1 | sed -n 's/.*GENERATED ROOT PASSWORD: *//p' | head -n 1)
root() { compose exec -T -e MYSQL_PWD="$root_password" database mariadb --user root --batch --skip-column-names "$@"; }
root <<'SQL'
CREATE USER wiki_preview_copy IDENTIFIED BY 'local-only';
GRANT SELECT ON wiki.* TO wiki_preview_copy;
CREATE USER wiki_preview IDENTIFIED BY 'local-only';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP,
      CREATE TEMPORARY TABLES, LOCK TABLES
  ON `wiki\_pr\_%`.* TO wiki_preview;
UPDATE wiki.user SET user_email = 'someone@example.com';
SQL
WIKI_DB_HOST=database WIKI_DB_PORT=3306 WIKI_DB_SSL=false WIKI_DB_NETWORK="${project}_default" \
  WIKI_STAGING_DB_NAME=wiki WIKI_COPY_USER=wiki_preview_copy WIKI_COPY_PASSWORD=local-only \
  WIKI_PREVIEW_USER=wiki_preview WIKI_PREVIEW_PASSWORD=local-only \
  scripts/preview-database.sh create 1
left=$(echo "SELECT COUNT(*) FROM page; SELECT COUNT(*) FROM user WHERE user_email <> ''" | root wiki_pr_1 | paste -sd ' ')
if [ "$left" != "1 0" ]; then
  echo "The preview's copy has pages and emailed users '$left', not '1 0'." >&2
  exit 1
fi
echo "The copy has its page and no email."
