#!/usr/bin/env php
<?php
/**
 * Extracts relevant source code snippets with docblocks using php-parser.
 *
 * Usage: php bin/generate-source-map.php <wordpress-source-dir> <diff-data.json> [output.json]
 *
 * Output defaults to source-map.json.
 */

set_error_handler( static fn( int $errno ) => $errno === E_DEPRECATED, E_DEPRECATED );
require_once __DIR__ . '/../vendor/autoload.php';

use PhpParser\NodeTraverser;
use PhpParser\NodeVisitorAbstract;
use PhpParser\Node;
use PhpParser\ParserFactory;

if ( $argc < 3 ) {
	fwrite( STDERR, "Usage: php bin/generate-source-map.php <wordpress-source-dir> <diff-data.json> [output.json]\n" );
	exit( 1 );
}

$wpDir    = rtrim( $argv[1], '/' );
$diffFile = $argv[2];
$outFile  = $argv[3] ?? __DIR__ . '/../source-map.json';

// --- Load diff data ---
$diffData = json_decode( file_get_contents( $diffFile ), true );
if ( ! $diffData || ! isset( $diffData['files'] ) ) {
	fwrite( STDERR, "Error: Could not parse diff-data.json\n" );
	exit( 1 );
}

// --- Collect needed file/line ranges ---
$neededRanges = []; // file => [ [line, endLine], ... ]

foreach ( $diffData['files'] as $path => $fileData ) {
	foreach ( $fileData['changes'] as $change ) {
		$info = $change['sourceInfo'] ?? null;
		if ( ! $info || ! $info['line'] ) {
			continue;
		}
		$file = $info['file'];
		if ( ! isset( $neededRanges[ $file ] ) ) {
			$neededRanges[ $file ] = [];
		}
		$neededRanges[ $file ][] = [ $info['line'], $info['endLine'] ?? $info['line'] ];

		// Also check children (grouped changes).
		if ( isset( $change['children'] ) ) {
			foreach ( $change['children'] as $child ) {
				$childInfo = $child['sourceInfo'] ?? null;
				if ( $childInfo && $childInfo['line'] ) {
					$neededRanges[ $childInfo['file'] ][] = [ $childInfo['line'], $childInfo['endLine'] ?? $childInfo['line'] ];
				}
			}
		}
	}
}

fprintf( STDERR, "Need source from %d files\n", count( $neededRanges ) );

// --- Parse and extract ---
$parser    = ( new ParserFactory() )->createForHostVersion();
$sourceMap = [];

foreach ( $neededRanges as $relPath => $ranges ) {
	$absPath = $wpDir . '/' . $relPath;
	if ( ! file_exists( $absPath ) ) {
		fprintf( STDERR, "Warning: Source file not found: %s\n", $absPath );
		continue;
	}

	$code = file_get_contents( $absPath );
	if ( $code === false ) {
		continue;
	}

	$lines = explode( "\n", $code );

	try {
		$stmts = $parser->parse( $code );
	} catch ( \Throwable $e ) {
		fprintf( STDERR, "Warning: Parse error in %s: %s\n", $relPath, $e->getMessage() );
		$stmts = null;
	}

	// Collect all nodes with their line ranges and docblocks.
	$nodes = [];
	if ( $stmts ) {
		$traverser = new NodeTraverser();
		$traverser->addVisitor( new class( $nodes ) extends NodeVisitorAbstract {
			private array $nodes;

			public function __construct( array &$nodes ) {
				$this->nodes = &$nodes;
			}

			public function enterNode( Node $node ): ?int {
				if (
					$node instanceof Node\Stmt\Function_
					|| $node instanceof Node\Stmt\ClassMethod
					|| $node instanceof Node\Stmt\Class_
					|| $node instanceof Node\Stmt\Interface_
					|| $node instanceof Node\Stmt\Trait_
					|| $node instanceof Node\Stmt\Property
					|| $node instanceof Node\Stmt\ClassConst
					|| $node instanceof Node\Stmt\Enum_
				) {
					$docComment = $node->getDocComment();
					$startLine  = $docComment ? $docComment->getStartLine() : $node->getStartLine();
					$endLine    = $node->getEndLine();

					$this->nodes[] = [
						'startLine'  => $startLine,
						'endLine'    => $endLine,
						'nodeLine'   => $node->getStartLine(),
						'docComment' => $docComment ? $docComment->getText() : null,
						'type'       => $node->getType(),
						'name'       => $node instanceof Node\Stmt\Property
							? '$' . $node->props[0]->name->toString()
							: ( method_exists( $node, 'getName' ) ? $node->getName() : ( isset( $node->name ) ? (string) $node->name : '(anonymous)' ) ),
					];
				}

				return null;
			}
		} );
		$traverser->traverse( $stmts );
	}

	$fileMap = [];

	foreach ( $ranges as [ $line, $endLine ] ) {
		$key = "{$line}-{$endLine}";
		if ( isset( $fileMap[ $key ] ) ) {
			continue;
		}

		// Find the best enclosing node.
		$bestNode = null;
		foreach ( $nodes as $n ) {
			if ( $n['startLine'] <= $line && $n['endLine'] >= $line ) {
				if ( ! $bestNode || ( $n['startLine'] >= $bestNode['startLine'] && $n['endLine'] <= $bestNode['endLine'] ) ) {
					$bestNode = $n;
				}
			}
		}

		// Extract source lines.
		$extractStart = $bestNode ? $bestNode['startLine'] : max( 1, $line - 5 );
		$extractEnd   = min( count( $lines ), $bestNode ? min( $bestNode['endLine'], $bestNode['nodeLine'] + 20 ) : $endLine + 5 );

		// Limit to 50 lines to keep the source map manageable.
		if ( $extractEnd - $extractStart > 50 ) {
			$extractEnd = $extractStart + 50;
		}

		$sourceLines = array_slice( $lines, $extractStart - 1, $extractEnd - $extractStart + 1 );

		$fileMap[ $key ] = [
			'docblock' => $bestNode['docComment'] ?? null,
			'source'   => implode( "\n", $sourceLines ),
			'startLine' => $extractStart,
			'endLine'   => $extractEnd,
			'nodeName'  => $bestNode['name'] ?? null,
			'nodeType'  => $bestNode['type'] ?? null,
		];
	}

	if ( ! empty( $fileMap ) ) {
		$sourceMap[ $relPath ] = $fileMap;
	}
}

fprintf( STDERR, "Extracted source from %d files\n", count( $sourceMap ) );

file_put_contents( $outFile, json_encode( $sourceMap, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES ) );
fprintf( STDERR, "Written to %s\n", $outFile );
