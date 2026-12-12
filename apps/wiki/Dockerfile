# The 1.43 long-term-support release. A minor bump is a patch; a major one runs
# update.php on the next start (container/start.sh), so read its release notes
# for anything LocalSettings.php must change first.
FROM mediawiki:1.43.13 AS mediawiki

# Signing in through chapters: PluggableAuth, and its OpenID Connect plugin with
# the PHP libraries it needs. Not in the base image, so fetched at commits
# pinned here — the 1.43 branch heads when added — from Wikimedia's GitHub
# mirrors. The extension ships no lock file, so container/ holds one, resolved
# for MediaWiki's PHP rather than this image's: a rebuild installs exactly the
# libraries that were tested. To move them, run `composer update` with the same
# platform setting and replace it.
FROM composer:2.8.12@sha256:5248900ab8b5f7f880c2d62180e40960cd87f60149ec9a1abfd62ac72a02577c AS extensions
WORKDIR /extensions
RUN fetch() { \
      git init -q "$1" && git -C "$1" fetch -q --depth 1 "https://github.com/wikimedia/mediawiki-extensions-$1" "$2" \
      && git -C "$1" checkout -q FETCH_HEAD && rm -rf "$1/.git"; \
    } \
  && fetch PluggableAuth 620f20fef07ef9320a94a87482b3c09d03943242 \
  && fetch OpenIDConnect 9efcb340da38ec2186075aa8fade80baf928b09c \
  && composer config --working-dir OpenIDConnect platform.php 8.3.0
COPY apps/wiki/container/openidconnect.composer.lock OpenIDConnect/composer.lock
RUN composer install --working-dir OpenIDConnect --no-dev --no-interaction --no-progress

# The website's header and the default skin, for every page: what
# scripts/site-skin.mjs makes of packages/skins and packages/astro. The build
# context is the repository's root for these, and /.dockerignore decides which
# of packages/ the script gets. The footer's channels are the database's,
# written beside package.json by scripts/export-socials.mjs before every build.
# The Node is .nvmrc's.
FROM node:26.8.1-slim AS site-skin
WORKDIR /repository
COPY packages/ packages/
COPY apps/wiki/scripts/site-skin.mjs apps/wiki/scripts/
COPY apps/wiki/organization-socials.json apps/wiki/
RUN node apps/wiki/scripts/site-skin.mjs /site-skin

FROM mediawiki
COPY --from=extensions /extensions/ /var/www/html/extensions/

# The web installer is how a wiki without LocalSettings.php gets one. This
# wiki is configured by container/LocalSettings.php alone and installed by
# install.php (container/start.sh), so the installer would only ever be a page
# that offers to rewrite the configuration, guarded by one key.
RUN rm -rf /var/www/html/mw-config \
  && a2enmod remoteip rewrite \
  && mkdir -p /var/cache/opcache

COPY apps/wiki/container/apache.conf /etc/apache2/conf-enabled/wiki.conf
COPY apps/wiki/container/LocalSettings.php /var/www/html/LocalSettings.php
COPY apps/wiki/container/start.sh /usr/local/bin/wiki-start
COPY apps/wiki/container/start-state.php /usr/local/lib/wiki/start-state.php
COPY apps/wiki/container/CdnPurge.php /usr/local/lib/wiki/CdnPurge.php
COPY apps/wiki/container/opcache.ini /usr/local/etc/php/conf.d/zz-wiki-opcache.ini

# The interface text LocalSettings.php's $wgCacheDirectory points at. The
# script reads no database; DEPLOYMENT=build tells LocalSettings.php not to
# ask for the settings a running container gets.
RUN DEPLOYMENT=build php maintenance/run.php rebuildLocalisationCache --lang en \
  && chown -R www-data cache

# What container/start.sh runs update.php once for: this MediaWiki, this
# configuration, and the extensions it loads as they are in this image — a
# new commit of one, or of a library it locks, can change its tables.
RUN { echo "$MEDIAWIKI_VERSION"; cat LocalSettings.php; \
      find extensions -maxdepth 2 \( -name extension.json -o -name composer.lock \) | sort | xargs cat; } \
    | sha256sum | cut -c1-16 > /etc/wiki-image

# Every PHP file the wiki runs, compiled into opcache.ini's file cache, so a
# cold start doesn't compile them. After everything PHP reads is in place.
# Given room for all of them at once, which a running wiki doesn't need; the
# cache stays writable by Apache for anything this leaves out.
COPY apps/wiki/container/warm-opcache.php /usr/local/lib/wiki/warm-opcache.php
RUN php -d opcache.memory_consumption=1024 -d opcache.max_accelerated_files=100000 \
    /usr/local/lib/wiki/warm-opcache.php \
  && chown -R www-data /var/cache/opcache

# Outside the document root: ResourceLoader serves them, Apache needn't. Last,
# so a change to the skin or the menu rebuilds nothing before it.
COPY --from=site-skin /site-skin/ /var/www/site-skin/

CMD ["wiki-start"]
