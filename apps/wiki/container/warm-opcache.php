<?php
// Compiles the wiki's PHP into opcache.file_cache (container/opcache.ini) as
// the image is built. Run by the Dockerfile; a file PHP can't compile (a
// library's code for another PHP version, say) is one the wiki never loads.

$root = '/var/www/html';
$compiled = 0;
$paths = glob( "$root/*.php" );
foreach ( [ 'includes', 'languages', 'extensions', 'skins', 'vendor', 'maintenance' ] as $dir ) {
	$files = new RecursiveIteratorIterator(
		new RecursiveDirectoryIterator( "$root/$dir", FilesystemIterator::SKIP_DOTS )
	);
	foreach ( $files as $file ) {
		$path = $file->getPathname();
		if ( str_ends_with( $path, '.php' ) && !preg_match( '#/tests?/#', $path ) ) {
			$paths[] = $path;
		}
	}
}
foreach ( $paths as $path ) {
	try {
		if ( opcache_compile_file( $path ) ) {
			$compiled++;
		}
	} catch ( Throwable ) {
	}
}
echo "warm-opcache: compiled $compiled of " . count( $paths ) . " files.\n";
if ( $compiled === 0 ) {
	exit( 1 );
}
