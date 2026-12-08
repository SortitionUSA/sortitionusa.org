<?php
// The wiki's whole configuration. Everything that differs between
// environments, and every secret, arrives as an environment variable: the
// Worker (src/index.ts) passes its vars and secrets to the container, and
// compose.yaml does the same locally.

if ( !defined( 'MEDIAWIKI' ) ) {
	exit;
}

function wikiEnv( string $name, ?string $default = null ): string {
	$value = getenv( $name );
	if ( $value === false || $value === '' ) {
		// The image's build reads this file too (the Dockerfile's interface
		// text), with none of a container's settings and no use for them.
		if ( getenv( 'DEPLOYMENT' ) === 'build' ) {
			return $default ?? 'build';
		}
		if ( $default === null ) {
			throw new RuntimeException( "The wiki needs the environment variable $name." );
		}
		return $default;
	}
	return $value;
}

$deployment = wikiEnv( 'DEPLOYMENT' );

// Only production goes unlabelled, so a staging page can't pass for the real
// one in a tab or a search result.
$wgSitename = $deployment === 'production'
	? 'Sortition USA wiki'
	: "Sortition USA wiki ($deployment)";
$wgMetaNamespace = 'Sortition_USA_wiki';

$wgServer = wikiEnv( 'WIKI_SERVER' );
$wgScriptPath = '';
$wgArticlePath = '/wiki/$1';
$wgSecretKey = wikiEnv( 'WIKI_SECRET_KEY' );

$wgDBtype = 'mysql';
$wgDBserver = wikiEnv( 'WIKI_DB_SERVER' );
$wgDBname = wikiEnv( 'WIKI_DB_NAME' );
$wgDBuser = wikiEnv( 'WIKI_DB_USER' );
$wgDBpassword = wikiEnv( 'WIKI_DB_PASSWORD' );
// MariaDB Cloud takes TLS connections only; the local database in
// compose.yaml has no certificate.
$wgDBssl = wikiEnv( 'WIKI_DB_SSL', 'true' ) === 'true';
// $wgDBssl alone encrypts without checking whose certificate it is, so
// anyone between here and the database could stand in for it. Given a CA,
// PHP refuses a server that can't prove it's the real one.
$wgDBservers = [ [
	'type' => $wgDBtype,
	'host' => $wgDBserver,
	'dbname' => $wgDBname,
	'user' => $wgDBuser,
	'password' => $wgDBpassword,
	'ssl' => $wgDBssl,
	'sslCAFile' => $wgDBssl ? '/etc/ssl/certs/ca-certificates.crt' : null,
	'load' => 1,
] ];

// The container's memory goes with it when it sleeps, which costs nothing
// but a slower first page: the parser cache, which is the expensive one, is
// in the database.
$wgMainCacheType = CACHE_ACCEL;
$wgParserCacheType = CACHE_DB;
$wgSessionCacheType = CACHE_DB;
// Anonymous page views say they may be cached for this long, and the Worker
// in front (src/index.ts) caches them. A copy can last an hour when a changed
// page's copies are purged (container/CdnPurge.php); without the zone and the
// token for that, nothing purges them, so five minutes. An hour rather than
// longer, because it is also how stale a page can get when a purge misses: one
// that fails, or a page whose purge waits on the job queue (a template's
// change reaching the pages that use it). The same page at any other URL gets
// an hour from MediaWiki regardless. Editors, who are signed in, always see
// the page as it is.
$wgUseCdn = true;
$cdnZoneId = wikiEnv( 'WIKI_CDN_ZONE_ID', '' );
$cdnPurgeToken = wikiEnv( 'WIKI_CDN_PURGE_TOKEN', '' );
if ( $cdnZoneId !== '' && $cdnPurgeToken !== '' ) {
	$wgAutoloadClasses['WikiCdnPurge'] = '/usr/local/lib/wiki/CdnPurge.php';
	$wgEventRelayerConfig['cdn-url-purges'] = [
		'class' => WikiCdnPurge::class,
		'url' => "https://api.cloudflare.com/client/v4/zones/$cdnZoneId/purge_cache",
		'token' => $cdnPurgeToken,
	];
	$wgCdnMaxAge = 60 * 60;
} else {
	$wgCdnMaxAge = 300;
}
// MediaWiki's own interface text, built into the image by the Dockerfile, so
// a page doesn't read it from the remote database.
$wgCacheDirectory = "$IP/cache";

// Uploads would be written to the container's disk, which is wiped whenever
// it sleeps or redeploys. They wait for the files to live in R2.
$wgEnableUploads = false;

// Mail goes through Resend, as the chapter sites' does, and only once an
// environment has a key; until then the wiki sends none.
$resendApiKey = wikiEnv( 'RESEND_API_KEY', '' );
$wgEnableEmail = $resendApiKey !== '';
$wgEnableUserEmail = false;
$wgPasswordSender = wikiEnv( 'RESEND_FROM_EMAIL', 'no-reply@sortitionusa.org' );
$wgEmergencyContact = $wgPasswordSender;
if ( $wgEnableEmail ) {
	$wgSMTP = [
		'host' => 'ssl://smtp.resend.com',
		'IDHost' => parse_url( $wgServer, PHP_URL_HOST ),
		'port' => 465,
		'auth' => true,
		'username' => 'resend',
		'password' => $resendApiKey,
	];
}

$wgDefaultSkin = 'vector-2022';
wfLoadSkin( 'Vector' );

// The main website's header and footer bands, and Vector restyled in the
// default skin: what the Dockerfile builds with scripts/site-skin.mjs
// (README.md, "The site's look"). The image's own rather than
// MediaWiki:Common.css and .js, so a deploy brings them, and they reach the
// sign-in pages, which MediaWiki keeps the wiki-editable ones off.
$siteSkin = '/var/www/site-skin';
$wgResourceModules['sortitionusa.styles'] = [
	'localBasePath' => $siteSkin,
	'styles' => [ 'site.css' ],
];
// A band's links to the website go to this environment's, and the menu's Join
// to chapters' accounts host, the one the wiki signs in at (below): unset
// locally, where it signs nobody in. Read as a page is drawn, so a request
// that draws none doesn't. Escaped for HTML, and in header.js, where the HTML
// is a JavaScript string, for that string too.
$siteBand = static function ( string $file ) use ( $siteSkin ): string {
	$escape = static function ( string $origin ) use ( $file ): string {
		$html = htmlspecialchars( $origin );
		return str_ends_with( $file, '.js' )
			? substr( json_encode( $html, JSON_HEX_TAG | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR ), 1, -1 )
			: $html;
	};
	return strtr( file_get_contents( "$siteSkin/$file" ), [
		'{website}' => $escape( wikiEnv( 'WEBSITE_ORIGIN' ) ),
		'{chapters}' => $escape( wikiEnv( 'WIKI_OIDC_ISSUER', '' ) ),
	] );
};
$wgHooks['BeforePageDisplay'][] = static function ( OutputPage $out ) use ( $siteSkin, $siteBand ) {
	$out->addLink( [ 'rel' => 'preconnect', 'href' => 'https://fonts.gstatic.com', 'crossorigin' => '' ] );
	$out->addLink( [ 'rel' => 'stylesheet', 'href' => trim( file_get_contents( "$siteSkin/fonts-url" ) ) ] );
	$out->addModuleStyles( 'sortitionusa.styles' );
	$out->addHeadItem( 'sortitionusa-header', \MediaWiki\Html\Html::inlineScript( $siteBand( 'header.js' ) ) );
};
$wgHooks['SkinAfterBottomScripts'][] = static function ( $skin, &$html ) use ( $siteBand ) {
	$html .= $siteBand( 'footer.html' );
};

wfLoadExtensions( [
	'Cite',
	'CategoryTree',
	'ParserFunctions',
	'WikiEditor',
	'VisualEditor',
	'PluggableAuth',
	'OpenIDConnect',
] );

// -- Who may do what -----------------------------------------------------------
//
// Anyone may read. Writing belongs to the groups chapters grants, not to
// having an account: everyone signs in through chapters (below), and every
// login's groups are made exactly what chapters says (apps/chapters,
// src/lib/oidc/wikiAccess.ts):
//
//   editor           edits the general pages     global.wiki.edit
//   sysop            administers the wiki        global.wiki.administer
//   interface-admin  edits sitewide CSS and JS   global.wiki.administer
//
// A login also says which chapters' sections someone edits for
// (`wiki_chapters`), for when chapters have sections here.
$wgGroupPermissions['*']['edit'] = false;
$wgGroupPermissions['*']['createaccount'] = false;
// The account a first sign-in through chapters makes.
$wgGroupPermissions['*']['autocreateaccount'] = true;

// Taken off `user` rather than trusting that only people with a group sign
// in: a group is what chapters grants, and having an account is not
// permission to write.
$writeRights = [
	'edit', 'createpage', 'createtalk', 'minoredit', 'move', 'move-subpages',
	'move-rootuserpages', 'move-categorypages', 'movefile', 'upload', 'reupload',
	'reupload-shared', 'applychangetags', 'changetags', 'editcontentmodel',
];
foreach ( $writeRights as $right ) {
	$wgGroupPermissions['user'][$right] = false;
	$wgGroupPermissions['editor'][$right] = true;
	// A sysop's writing came from being a user, so it is given back directly.
	$wgGroupPermissions['sysop'][$right] = true;
}

// -- Signing in ----------------------------------------------------------------
//
// Through chapters, as an OpenID Connect client (docs/auth.md in
// apps/chapters), and no other way: no passwords, no sign-up. Chapters only
// lets in people it gives rights here. Locally, with no chapters to sign in
// through, the install's administrator logs in with a password instead.
$wgPluggableAuth_EnableLocalLogin = $deployment === 'local';
$wgPluggableAuth_EnableAutoLogin = false;
// A login's groups are synced as it happens. When chapters takes something
// away it ends the person's sessions here by back-channel logout, which
// PluggableAuth answers at rest.php/pluggableauth/v1/logout and the OpenID
// Connect extension carries out; the next sign-in asks chapters again. No
// "keep me logged in", which would keep a session going for a month without
// asking: should a logout not arrive, a session still ends after an idle hour
// ($wgObjectCacheSessionExpiry).
$wgRememberMe = 'never';
// Both, or nobody signs in. A deploy that runs ahead of its secret leaves the
// wiki readable rather than failing every page, as chapters, without its own
// half, has no client.
$oidcIssuer = wikiEnv( 'WIKI_OIDC_ISSUER', $deployment === 'local' ? '' : null );
$oidcClientSecret = wikiEnv( 'WIKI_OIDC_CLIENT_SECRET', '' );
if ( $oidcIssuer !== '' && $oidcClientSecret !== '' ) {
	$wgPluggableAuth_Config['Log in with your Sortition USA account'] = [
		'plugin' => 'OpenIDConnect',
		'data' => [
			'providerURL' => $oidcIssuer,
			// Chapters' WIKI_CLIENT_ID (src/lib/oidc/clients.ts).
			'clientID' => 'wiki',
			'clientsecret' => $oidcClientSecret,
			'codeChallengeMethod' => 'S256',
			'scope' => [ 'openid', 'profile', 'email' ],
		],
		'groupsyncs' => [
			'chapters' => [
				'type' => 'syncall',
				'groupAttributeName' => 'wiki_groups',
				// Every group is chapters' to give and take away, sysop
				// included, so none is kept back from the sync.
				'locallyManaged' => [],
				'onlySyncExisting' => true,
			],
		],
	];
}

// Usernames are public — they sign every edit in the page history — so they
// are only ever the name chapters sends, which is the person's display name
// or a neutral stand-in. One MediaWiki can't use as a username becomes the
// stand-in too — the one chapters makes, in src/lib/oidc/provider.ts — rather
// than whatever name the extension would make up.
$wgOpenIDConnect_PreferredUsernameProcessor = static function ( $preferred, array $attributes ) {
	$usable = MediaWiki\MediaWikiServices::getInstance()->getUserNameUtils()
		->getCanonical( (string)$preferred, MediaWiki\User\UserNameUtils::RIGOR_CREATABLE );
	return $usable !== false ? $usable : 'Member ' . substr( (string)( $attributes['sub'] ?? '' ), 0, 8 );
};
