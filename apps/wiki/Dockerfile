# The 1.43 long-term-support release. A minor bump is a patch; a major one runs
# update.php on the next start (container/start.sh), so read its release notes
# for anything LocalSettings.php must change first.
FROM mediawiki:1.43.13

# The web installer is how a wiki without LocalSettings.php gets one. This
# wiki is configured by container/LocalSettings.php alone and installed by
# install.php (container/start.sh), so the installer would only ever be a page
# that offers to rewrite the configuration, guarded by one key.
RUN rm -rf /var/www/html/mw-config \
  && a2enmod remoteip rewrite

COPY container/apache.conf /etc/apache2/conf-enabled/wiki.conf
COPY container/LocalSettings.php /var/www/html/LocalSettings.php
COPY container/start.sh /usr/local/bin/wiki-start

# The interface text LocalSettings.php's $wgCacheDirectory points at. The
# script reads no database, but LocalSettings.php insists on every setting.
RUN env DEPLOYMENT=build WIKI_SERVER=http://build WIKI_SECRET_KEY=build \
    WIKI_DB_SERVER=build WIKI_DB_NAME=build WIKI_DB_USER=build WIKI_DB_PASSWORD=build \
    php maintenance/run.php rebuildLocalisationCache --lang en \
  && chown -R www-data cache

# What container/start.sh runs update.php once for: this MediaWiki, with this
# configuration's extensions.
RUN { echo "$MEDIAWIKI_VERSION"; cat LocalSettings.php; } | sha256sum | cut -c1-16 > /etc/wiki-image

CMD ["wiki-start"]
