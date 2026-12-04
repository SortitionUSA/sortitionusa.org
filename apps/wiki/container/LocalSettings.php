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

// The main website's header band above every page, and Vector restyled in
// the default skin: what the Dockerfile builds with scripts/site-skin.mjs.
// Modules of the image's own rather than MediaWiki:Common.css and .js, so a
// deploy brings them, and they reach the sign-in pages, which MediaWiki keeps
// the wiki-editable ones off.
$siteSkin = '/var/www/site-skin';
$wgResourceModules['sortitionusa.styles'] = [
	'localBasePath' => $siteSkin,
	'styles' => [ 'site.css' ],
];
$wgResourceModules['sortitionusa.header'] = [
	'localBasePath' => $siteSkin,
	'scripts' => [ 'site.js' ],
];
$websiteOrigin = wikiEnv( 'WEBSITE_ORIGIN' );
// Chapters' global host, where the menu's Join signs someone up: the same
// host the wiki signs in at, below.
$chaptersOrigin = wikiEnv( 'WIKI_OIDC_ISSUER', '' );
$wgHooks['BeforePageDisplay'][] = static function ( OutputPage $out ) use ( $siteSkin, $websiteOrigin, $chaptersOrigin ) {
	$out->addLink( [ 'rel' => 'preconnect', 'href' => 'https://fonts.gstatic.com', 'crossorigin' => '' ] );
	$out->addLink( [ 'rel' => 'stylesheet', 'href' => trim( file_get_contents( "$siteSkin/fonts-url" ) ) ] );
	$out->addModuleStyles( 'sortitionusa.styles' );
	$out->addModules( 'sortitionusa.header' );
	$out->addJsConfigVars( 'wgSortitionWebsite', $websiteOrigin );
	$out->addJsConfigVars( 'wgSortitionChapters', $chaptersOrigin );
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
// A login's groups are synced as it happens, and again while the session
// lasts (below), so what chapters revokes reaches an open session within ten
// minutes. No "keep me logged in", which would keep a session going for a
// month without asking: a session ends after an idle hour
// ($wgObjectCacheSessionExpiry), and the next one asks chapters again.
$wgRememberMe = 'never';
// Both, or nobody signs in. A deploy that runs ahead of its secret leaves the
// wiki readable rather than failing every page, as chapters, without its own
// half, has no client.
$oidcIssuer = wikiEnv( 'WIKI_OIDC_ISSUER', $deployment === 'local' ? '' : null );
$oidcClientSecret = wikiEnv( 'WIKI_OIDC_CLIENT_SECRET', '' );
// Chapters' WIKI_CLIENT_ID (src/lib/oidc/clients.ts).
$oidcClientId = 'wiki';
if ( $oidcIssuer !== '' && $oidcClientSecret !== '' ) {
	$chaptersGroupSync = [
		'type' => 'syncall',
		'groupAttributeName' => 'wiki_groups',
		// Every group is chapters' to give and take away, sysop included, so
		// none is kept back from the sync.
		'locallyManaged' => [],
		'onlySyncExisting' => true,
	];
	$wgPluggableAuth_Config['Log in with your Sortition USA account'] = [
		'plugin' => 'OpenIDConnect',
		'data' => [
			'providerURL' => $oidcIssuer,
			'clientID' => $oidcClientId,
			'clientsecret' => $oidcClientSecret,
			'codeChallengeMethod' => 'S256',
			'scope' => [ 'openid', 'profile', 'email' ],
		],
		'groupsyncs' => [ 'chapters' => $chaptersGroupSync ],
	];

	// Asking chapters again, at most every ten minutes a session: a login's
	// groups are synced once, and a session in use would otherwise keep them
	// as long as it lasts. Synced to the answer as a login syncs them; told
	// they may do nothing, the person loses every group and every session.
	// Unanswered — chapters down, or refusing the wiki's secret — a session
	// keeps its groups for a while, but not for good: one chapters hasn't
	// vouched for in half an hour ends, and signing in again asks chapters.
	// docs/auth.md in apps/chapters has the whole of it.
	$recheckKey = 'sortitionusa-chapters-recheck-at';
	$confirmedKey = 'sortitionusa-chapters-confirmed-at';
	$recheckEvery = 600;
	$retryAfter = 60;
	$unconfirmedFor = 1800;
	// Set once chapters has said, in this request, that they may do nothing.
	$accessEnded = false;
	$recheckChapters = static function ( MediaWiki\User\User $user, MediaWiki\Request\WebRequest $request ) use (
		$oidcIssuer, $oidcClientId, $oidcClientSecret, $chaptersGroupSync, $recheckKey, $confirmedKey,
		$recheckEvery, $retryAfter, $unconfirmedFor, &$accessEnded
	): void {
		if ( !$user->isRegistered() ) {
			return;
		}
		$session = $request->getSession();
		if ( (int)$session->get( $recheckKey, 0 ) > time() ) {
			return;
		}
		// Taken before asking, so the requests a page sends at once ask once.
		$session->set( $recheckKey, time() + $retryAfter );

		$services = MediaWiki\MediaWikiServices::getInstance();
		$subject = $services->getConnectionProvider()->getReplicaDatabase()
			->newSelectQueryBuilder()
			->select( 'oidc_subject' )
			->from( 'openid_connect' )
			->where( [ 'oidc_user' => $user->getId() ] )
			->caller( __METHOD__ )
			->fetchField();
		if ( $subject === false ) {
			// Nobody chapters signed in, so nobody chapters can answer for.
			$session->set( $recheckKey, PHP_INT_MAX );
			return;
		}

		$http = $services->getHttpRequestFactory()->create( "$oidcIssuer/api/oidc/access", [
			'method' => 'POST',
			'postData' => [ 'sub' => (string)$subject ],
			'timeout' => 3,
		], __METHOD__ );
		// HTTP Basic as RFC 6749 §2.3.1 has it: each half form-urlencoded.
		$http->setHeader(
			'Authorization',
			'Basic ' . base64_encode( urlencode( $oidcClientId ) . ':' . urlencode( $oidcClientSecret ) )
		);
		$answer = $http->execute()->isOK() ? json_decode( $http->getContent(), true ) : null;
		if ( !is_array( $answer ) || !is_bool( $answer['active'] ?? null ) ) {
			MediaWiki\Logger\LoggerFactory::getInstance( 'sortitionusa' )->warning(
				'Chapters did not answer for {user}: {status}',
				[ 'user' => $user->getName(), 'status' => $http->getStatus() ]
			);
			// The lease above stands, so it asks again then — until the
			// session has gone unvouched for too long.
			if ( (int)$session->get( $confirmedKey, 0 ) < time() - $unconfirmedFor ) {
				$accessEnded = true;
				MediaWiki\Session\SessionManager::singleton()->invalidateSessionsForUser( $user );
			}
			return;
		}

		$services->getService( 'PluggableAuth.GroupProcessorFactory' )
			->getInstance( 'syncall' )
			->run(
				$user,
				$answer['active'] ? $answer : [ 'wiki_groups' => [] ],
				new MediaWiki\Extension\PluggableAuth\CaseInsensitiveHashConfig( $chaptersGroupSync )
			);
		if ( !$answer['active'] ) {
			$accessEnded = true;
			MediaWiki\Session\SessionManager::singleton()->invalidateSessionsForUser( $user );
			return;
		}
		$session->set( $recheckKey, time() + $recheckEvery );
		$session->set( $confirmedKey, time() );
	};
	// Pages and the action API ask as a request starts. rest.php, which edits
	// pages too (VisualEditor's among them), has no such hook, so a check of
	// what someone may do to a page asks as well, on every entry point; and
	// one that finds they may do nothing refuses whatever it was asked
	// besides reading.
	$wgHooks['BeforeInitialize'][] = static function ( $title, $unused, $output, $user, $request ) use ( $recheckChapters ) {
		$recheckChapters( $user, $request );
	};
	$wgHooks['ApiBeforeMain'][] = static function ( $main ) use ( $recheckChapters ) {
		$recheckChapters( $main->getUser(), $main->getRequest() );
	};
	$wgHooks['getUserPermissionsErrors'][] = static function ( $title, $user, $action, &$result ) use (
		$recheckChapters, &$accessEnded
	) {
		$context = MediaWiki\Context\RequestContext::getMain();
		if ( !$user->equals( $context->getUser() ) ) {
			return true;
		}
		$recheckChapters( $context->getUser(), $context->getRequest() );
		if ( $accessEnded && $action !== 'read' ) {
			$result = 'badaccess-group0';
			return false;
		}
		return true;
	};
	// A login has just synced, so the first ask is a full interval on.
	$wgHooks['UserLoggedIn'][] = static function ( $user ) use ( $recheckKey, $confirmedKey, $recheckEvery ) {
		$session = MediaWiki\Context\RequestContext::getMain()->getRequest()->getSession();
		$session->set( $recheckKey, time() + $recheckEvery );
		$session->set( $confirmedKey, time() );
	};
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
