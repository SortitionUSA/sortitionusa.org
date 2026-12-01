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

// Anyone may read; only accounts may edit, and only an administrator makes
// accounts. An open sign-up on a public wiki is a spam target from day one.
$wgGroupPermissions['*']['edit'] = false;
$wgGroupPermissions['*']['createaccount'] = false;

$wgDefaultSkin = 'vector-2022';
wfLoadSkin( 'Vector' );

wfLoadExtensions( [
	'Cite',
	'CategoryTree',
	'ParserFunctions',
	'WikiEditor',
	'VisualEditor',
] );
