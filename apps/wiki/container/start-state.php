<?php
// What container/start.sh must do to the database before this image's wiki
// can use it, printed as one word: `install` (it's empty), `update` (this
// image hasn't brought it up to date yet) or `current`. One MediaWiki start
// rather than one per question, since it runs beside a cold container's first
// pages. A database it can't reach fails the script, for start.sh to retry.
//
//   php maintenance/run.php /usr/local/lib/wiki/start-state.php <stamp>

require_once '/var/www/html/maintenance/Maintenance.php';

class WikiStartState extends Maintenance {
	public function __construct() {
		parent::__construct();
		$this->addArg( 'stamp', "This image's key in the updatelog table" );
	}

	public function execute() {
		$db = $this->getDB( DB_PRIMARY );
		if ( !$db->tableExists( 'page', __METHOD__ ) ) {
			$this->output( "install\n" );
			return;
		}
		$updated = $db->newSelectQueryBuilder()
			->select( '1' )
			->from( 'updatelog' )
			->where( [ 'ul_key' => $this->getArg( 0 ) ] )
			->caller( __METHOD__ )
			->fetchField();
		$this->output( $updated ? "current\n" : "update\n" );
	}
}

$maintClass = WikiStartState::class;
require_once RUN_MAINTENANCE_IF_MAIN;
