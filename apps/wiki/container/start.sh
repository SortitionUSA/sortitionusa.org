#!/bin/sh
# Brings the database up to this image's MediaWiki and starts Apache.
#
# The schema is managed from here rather than by a deploy step so that the
# database's credentials live in one place, the Worker's secrets. It runs
# beside Apache rather than before it, so a cold start isn't held up by it;
# MediaWiki expects updates to run against a live wiki. One container runs at
# a time (src/index.ts), so two only overlap while a deploy hands over from
# the old one.
set -eu

cd /var/www/html

# update.php ends by emptying the object cache, which holds every session and
# the parser cache, so it runs once per image rather than on every cold start:
# the Dockerfile stamps the image, and the stamp is recorded in MediaWiki's
# own log of updates once it has run.
stamp="wiki-image-$(cat /etc/wiki-image)"

sql() {
	php maintenance/run.php sql --json --query "$1"
}

migrate() {
	tables=$(sql "SHOW TABLES LIKE 'page'")
	if [ "$tables" = "[]" ]; then
		echo "wiki-start: the database is empty; installing MediaWiki."
		# install.php refuses to run beside a LocalSettings.php, and writes
		# its own: point it at neither, and discard what it writes. Only
		# the schema and the first administrator outlast it. It can't be
		# given LocalSettings.php's CA, so this one connection, once per
		# environment, is encrypted but doesn't check the certificate.
		MW_CONFIG_FILE=/nonexistent php maintenance/run.php install \
			--confpath "$(mktemp -d)" \
			--dbtype mysql \
			--dbserver "$WIKI_DB_SERVER" \
			--dbname "$WIKI_DB_NAME" \
			--dbuser "$WIKI_DB_USER" \
			--dbpass "$WIKI_DB_PASSWORD" \
			$([ "${WIKI_DB_SSL:-true}" = "true" ] && echo --dbssl) \
			--pass "$WIKI_ADMIN_PASSWORD" \
			wiki "$WIKI_ADMIN_USER"
	fi
	# After an install too: install.php makes MediaWiki's own tables, and
	# update.php adds the extensions' (OpenIDConnect's, for one).
	updated=$(sql "SELECT 1 AS done FROM updatelog WHERE ul_key = '$stamp'")
	if [ "$updated" = "[]" ]; then
		php maintenance/run.php update --quick
	fi
	sql "INSERT IGNORE INTO updatelog (ul_key) VALUES ('$stamp')" >/dev/null
	echo "wiki-start: the database is up to date."
}

# A failed install or update stops the container rather than leaving Apache
# serving a wiki without its schema; the next request starts a fresh one,
# which tries again. After the exec below, $$ is Apache. A trap rather than
# `migrate || …`, because sh ignores set -e inside anything left of a ||.
(
	trap '[ $? -eq 0 ] || { echo "wiki-start: bringing the database up to date failed; stopping." >&2; kill -TERM $$; }' EXIT
	migrate
) &
exec apache2-foreground
