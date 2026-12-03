#!/bin/sh
# Creates the read-only database user an environment's deploy backs the wiki
# up as (.github/workflows/_wiki-deploy.yml), and stores its login on the
# GitHub Environment `wiki-<environment>`. Run once per environment, again to
# change the password.
#
#   scripts/create-backup-user.sh staging
#
# Asks for the database's host, port and name, and for a MariaDB login allowed
# to create users. That login is used once, here, and stored nowhere. Needs
# Docker, and `gh` signed in with access to the repository's environments.
set -eu

environment=${1:-}
case "$environment" in
  staging | production) ;;
  *)
    echo "Usage: $0 staging|production" >&2
    exit 1
    ;;
esac

printf 'Database host: '
read -r host
printf 'Database port: '
read -r port
printf 'Database name: '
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

user="wiki_backup_$environment"
# MariaDB Cloud enforces simple_password_check: an uppercase letter, a
# lowercase one, a digit and a symbol. 33 random bytes of base64url give 44
# characters with no padding; the suffix guarantees each class whatever the
# random part holds. `-` and `_` are safe in the SQL string below.
password="$(openssl rand -base64 33 | tr '+/' '-_')-Aa1"

# SELECT is all a --single-transaction dump reads with. No REQUIRE SSL: on
# MariaDB Cloud Serverless a connection reaches the server through a proxy,
# and the server refuses a REQUIRE SSL user over the proxy's own connection,
# so the login hangs and drops. TLS is the client's to insist on instead —
# the backup's --ssl-ca, as here. Through stdin, so neither password is in a
# process's arguments.
MYSQL_PWD=$admin_password docker run --rm -i --network host -e MYSQL_PWD mariadb:11.4@sha256:3142de550b6cd60c30636e2b260eb2f923fe10a5675e88dc86a8ea09eacda8c5 mariadb \
  --host "$host" --port "$port" --user "$admin" \
  --ssl-ca /etc/ssl/certs/ca-certificates.crt <<SQL
CREATE OR REPLACE USER '$user'@'%' IDENTIFIED BY '$password';
GRANT SELECT ON \`$database\`.* TO '$user'@'%';
SQL

github_environment="wiki-$environment"
# Created only when missing: a PUT to one that exists could reset the
# protection rules it leaves out, such as who may approve a deploy.
if ! gh api "repos/{owner}/{repo}/environments/$github_environment" >/dev/null 2>&1; then
  gh api --method PUT "repos/{owner}/{repo}/environments/$github_environment" >/dev/null
fi
gh variable set WIKI_DB_HOST --env "$github_environment" --body "$host"
gh variable set WIKI_DB_PORT --env "$github_environment" --body "$port"
gh variable set WIKI_DB_NAME --env "$github_environment" --body "$database"
gh variable set WIKI_BACKUP_USER --env "$github_environment" --body "$user"
printf '%s' "$password" | gh secret set WIKI_BACKUP_PASSWORD --env "$github_environment"

echo "$user can now read $database, and $github_environment holds its login."
