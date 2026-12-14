<?php
// The `cdn-url-purges` relayer (LocalSettings.php): purges the URLs MediaWiki
// says have changed from the edge cache the Worker (src/index.ts) fills.
//
// Cloudflare's cache is per data center, and a Worker's cache.delete clears
// only its own, so the purge goes to the zone's purge-by-URL API, which
// clears every one, the Worker's cache.put copies included. A purge that
// fails is logged, and its pages wait out $wgCdnMaxAge, as does a page an
// anonymous read stored from before the change just after its purge.
// MediaWiki's answer to that, a second purge ($wgCdnReboundPurgeDelay), needs
// a job queue that can delay a job, which the database's can't.

use MediaWiki\MediaWikiServices;
use Wikimedia\EventRelayer\EventRelayer;

class WikiCdnPurge extends EventRelayer {
	// The most URLs one purge request takes on every plan.
	private const BATCH = 100;

	private string $url;
	private string $token;

	/**
	 * @param array $params `url`, the zone's purge_cache endpoint, and
	 *   `token`, an API token that may purge that zone's cache
	 */
	public function __construct( array $params ) {
		parent::__construct( $params );
		$this->url = $params['url'];
		$this->token = $params['token'];
	}

	// An editor's save waits for this: one round trip to Cloudflare, or ten
	// seconds at worst. (MediaWiki answers before its post-send work only with
	// a 200 or 404, and a save answers with a redirect, so deferring it to
	// after the response wouldn't spare the editor.)
	protected function doNotify( $channel, array $events ) {
		$batches = array_chunk( array_column( $events, 'url' ), self::BATCH );
		$requests = array_map( fn ( $batch ) => [
			'method' => 'POST',
			'url' => $this->url,
			'headers' => [
				'Authorization' => "Bearer {$this->token}",
				'Content-Type' => 'application/json',
			],
			'body' => json_encode( [ 'files' => $batch ] ),
		], $batches );
		$responses = MediaWikiServices::getInstance()->getHttpRequestFactory()
			->createMultiClient( [ 'reqTimeout' => 10 ] )
			->runMulti( $requests );
		$purged = true;
		foreach ( $responses as $i => $request ) {
			$response = $request['response'];
			$answer = json_decode( $response['body'] ?? '', true );
			if ( $response['code'] !== 200 || !( $answer['success'] ?? false ) ) {
				$purged = false;
				error_log( sprintf(
					'wiki-cdn-purge: %d URLs not purged (%s %s): %s',
					count( $batches[$i] ),
					$response['code'],
					$response['error'] ?: $response['reason'],
					substr( $response['body'] ?? '', 0, 500 )
				) );
			}
		}
		return $purged;
	}
}
