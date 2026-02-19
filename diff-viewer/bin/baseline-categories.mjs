/**
 * Baseline ID → category mapping.
 *
 * Derived from tests/phpunit/includes/baseline/baseline.php.
 * Each entry maps a baseline slug to a human-readable label and a broad category.
 */

const baselineCategories = {
	// --- Type normalization ---
	'invalid-type-syntax-in-typed-tags-unclosed-genericsshapes-namespaced-keywords-complex-arrays': {
		label: 'Invalid type syntax in typed tags (unclosed generics/shapes, namespaced keywords)',
		category: 'type-normalization',
	},
	'invalid-type-syntax-in-param-types': {
		label: 'Invalid type syntax in param types',
		category: 'type-normalization',
	},
	'phpdocumentor-normalizes-generic-array-syntax-to-shorthand-arraytype---type-arraymixed---array': {
		label: 'phpDocumentor normalizes generic array syntax to shorthand',
		category: 'type-normalization',
	},
	'phpdocumentor-removes-redundant-parentheses-from-types-type---type': {
		label: 'phpDocumentor removes redundant parentheses from types',
		category: 'type-normalization',
	},
	'phpdocumentor-adds-space-after-commas-in-generic-type-parameters': {
		label: 'phpDocumentor adds space after commas in generic type parameters',
		category: 'type-normalization',
	},
	'phpdocumentor-normalizes-single-quoted-string-literals-to-double-quoted-v---v': {
		label: 'phpDocumentor normalizes single-quoted string literals to double-quoted',
		category: 'type-normalization',
	},
	'phpdocumentor-normalizes-type-aliases-integer-int-boolean-bool-etc': {
		label: 'phpDocumentor normalizes type aliases (integer→int, boolean→bool)',
		category: 'type-normalization',
	},
	'phpdocumentor-normalizes-capitalized-builtin-php-types-to-lowercase-array-array-string-string-etc': {
		label: 'phpDocumentor normalizes capitalized types to lowercase',
		category: 'type-normalization',
	},
	'phpdocumentor-normalizes-type-aliases-in-properties': {
		label: 'phpDocumentor normalizes type aliases in properties',
		category: 'type-normalization',
	},
	'new-parser-defaults-to-mixed-when-param-has-no-type': {
		label: 'New parser defaults to mixed when param has no type',
		category: 'type-normalization',
	},
	'phpdocumentor-produces-invalidtag-for-malformed-param-tags': {
		label: 'phpDocumentor produces InvalidTag for malformed @param tags',
		category: 'type-syntax',
	},

	// --- Whitespace formatting ---
	'docblock-parser-removes-indentation-from-consecutive-lines': {
		label: 'Docblock parser removes indentation from consecutive lines',
		category: 'whitespace-formatting',
	},
	'inline-tag-whitespace-differs-between-old-and-new-parser': {
		label: 'Inline tag whitespace differs',
		category: 'whitespace-formatting',
	},
	'pretty-printer-whitespace-differs-in-hook-arguments': {
		label: 'Pretty printer whitespace differs in hook arguments',
		category: 'whitespace-formatting',
	},

	// --- HTML formatting ---
	'old-parser-flattens-indented-code-blocks-in-docblocks-to-p-new-parser-correctly-renders-as-precode': {
		label: 'Old parser flattens code blocks to <p>, new parser renders as <pre><code>',
		category: 'html-formatting',
	},
	'old-parser-converts-bullet-markers-to-em-emphasis-tags': {
		label: 'Old parser converts * bullet markers to <em> emphasis tags',
		category: 'html-formatting',
	},
	'phpdocumentor-replaces-with-to-avoid-issues-with-inline-tags': {
		label: 'phpDocumentor replaces {} with } to avoid issues with inline tags',
		category: 'html-formatting',
	},

	// --- Leading backslash ---
	'old-parser-keeps-leading-backslash-in-see-refers': {
		label: 'Old parser keeps leading backslash in @see refers',
		category: 'leading-backslash',
	},
	'old-parser-incorrectly-adds-leading-backslash-to-unqualified-class-names-in-new-expressions': {
		label: 'Old parser adds leading backslash to class names in new expressions',
		category: 'leading-backslash',
	},
	'old-parser-incorrectly-adds-leading-backslash-to-unqualified-class-names-in-hook-arguments': {
		label: 'Old parser adds leading backslash to class names in hook arguments',
		category: 'leading-backslash',
	},
	'old-parser-fully-qualifies-class-names-in-argument-defaults-adds-leading-backslash': {
		label: 'Old parser fully-qualifies class names in argument defaults',
		category: 'leading-backslash',
	},
	'old-parser-adds-leading-backslash-to-class-constant-references-in-param-defaults': {
		label: 'Old parser adds leading backslash to class constant references in defaults',
		category: 'leading-backslash',
	},
	'old-parser-adds-leading-backslash-to-class-constant-references': {
		label: 'Old parser adds leading backslash to class constant references',
		category: 'leading-backslash',
	},
	'keywords-are-incorrectly-prefixed-with-by-the-old-parser-in-param-types': {
		label: 'Keywords prefixed with \\ in param types',
		category: 'leading-backslash',
	},
	'keywords-are-incorrectly-prefixed-with-by-the-old-parser-in-doc-tag-types': {
		label: 'Keywords prefixed with \\ in doc tag types',
		category: 'leading-backslash',
	},
	'old-parser-keeps-fully-qualified-function-names': {
		label: 'Old parser keeps fully qualified function names',
		category: 'leading-backslash',
	},
	'names-in-global-tags-are-not-resolved-to-their-fqsen': {
		label: 'Names in @global tags are not resolved to FQSEN',
		category: 'leading-backslash',
	},

	// --- Missing docblock ---
	'old-parser-does-not-parse-class-docblock': {
		label: 'Old parser does not parse class docblock',
		category: 'missing-docblock',
	},
	'old-parser-did-not-parse-docblock-for-methods-with-attributes': {
		label: 'Old parser did not parse docblock for methods with attributes',
		category: 'missing-docblock',
	},
	'old-parser-did-not-parse-docblock-correctly': {
		label: 'Old parser did not parse docblock correctly',
		category: 'missing-docblock',
	},
	'old-parser-did-not-parse-docblock-due-to-inline-comment-between-docblock-and-function': {
		label: 'Old parser did not parse docblock due to inline comment',
		category: 'missing-docblock',
	},
	'old-parser-did-not-parse-file-level-docblock-it-belongs-to-function': {
		label: 'Old parser did not parse file-level docblock (belongs to function)',
		category: 'missing-docblock',
	},
	'old-parser-did-not-parse-file-level-docblock-in-template-files': {
		label: 'Old parser did not parse file-level docblock in template files',
		category: 'missing-docblock',
	},
	'old-parser-incorrectly-associated-distant-doc-comment-with-hook': {
		label: 'Old parser incorrectly associated distant doc comment with hook',
		category: 'missing-docblock',
	},
	'old-parser-incorrectly-splits-description-with-unclosed-quotes': {
		label: 'Old parser incorrectly splits description with unclosed quotes',
		category: 'missing-docblock',
	},

	// --- Ordering ---
	'uses-ordering-differs-between-old-and-new-parser': {
		label: 'Uses ordering differs',
		category: 'ordering',
	},

	// --- Numeric notation ---
	'old-parser-converts-octal-numbers-to-decimal': {
		label: 'Old parser converts octal numbers to decimal',
		category: 'numeric-notation',
	},
	'old-parser-converts-octalhex-notation-to-decimal': {
		label: 'Old parser converts octal/hex notation to decimal',
		category: 'numeric-notation',
	},

	// --- Parser quirks ---
	'class-start-line-changed-due-to-attributes': {
		label: 'Class start line changed due to attributes',
		category: 'parser-quirk',
	},
	'conditional-class-definition---parser-finds-first-declaration': {
		label: 'Conditional class definition — parser finds first declaration',
		category: 'parser-quirk',
	},
	'conditional-function-definition---parser-finds-first-declaration': {
		label: 'Conditional function definition — parser finds first declaration',
		category: 'parser-quirk',
	},
	'old-parser-double-escapes-backslashes-in-hook-arguments': {
		label: 'Old parser double-escapes backslashes in hook arguments',
		category: 'parser-quirk',
	},
	'old-parser-expanded-escape-sequences-in-double-quoted-strings-and-converted-to-single-quotes': {
		label: 'Old parser expanded escape sequences in double-quoted strings',
		category: 'parser-quirk',
	},
	'old-parser-strips-array-key-from-variable-function-calls-checks-vs-checkstype': {
		label: 'Old parser strips array key from variable function calls',
		category: 'parser-quirk',
	},
	'old-parser-sometimes-includes-deprecation-version-null-new-parser-omits-the-key': {
		label: 'Old parser includes deprecation_version: null, new parser omits',
		category: 'parser-quirk',
	},
	'old-parser-serializes-raw-ast-for-anonymous-class-constructor-new-parser-uses-extends-class-name': {
		label: 'Old parser serializes raw AST for anonymous class constructor',
		category: 'parser-quirk',
	},
	'this-name-produced-name-name': {
		label: '$this->$name produced nested name object',
		category: 'parser-quirk',
	},
	'old-parser-fails-to-extract-variable-name-from-pass-by-reference-parameters-var': {
		label: 'Old parser fails to extract variable name from &$var parameters',
		category: 'parser-quirk',
	},
	'null-default-value-represented-as-empty-string': {
		label: 'Null default value represented as empty string',
		category: 'parser-quirk',
	},
	'example-tags-not-parsed-properly': {
		label: 'Example tags not parsed properly',
		category: 'parser-quirk',
	},
	'extends-tag-content-differs-between-old-and-new-parser': {
		label: '@extends tag content differs',
		category: 'parser-quirk',
	},
	'new-parser-resolves-uses-references-differently': {
		label: 'New parser resolves @uses references differently',
		category: 'parser-quirk',
	},
	'new-parser-changes-template-tag-content-format': {
		label: 'New parser changes @template tag content format',
		category: 'parser-quirk',
	},
	'classmethod-produced-class': {
		label: '$class::method produced empty class',
		category: 'parser-quirk',
	},
	'old-parses-omits-uses': {
		label: 'Old parser omits uses for SimplePie files',
		category: 'parser-quirk',
	},
	'old-parser-inconsistent-in-leaving-out-empty-functions-classes': {
		label: 'Old parser inconsistent in leaving out empty functions/classes',
		category: 'parser-quirk',
	},
};

/** Human-readable category labels. */
export const categoryLabels = {
	'type-normalization': 'Type Normalization',
	'type-syntax': 'Type Syntax',
	'whitespace-formatting': 'Whitespace Formatting',
	'html-formatting': 'HTML Formatting',
	'leading-backslash': 'Leading Backslash',
	'missing-docblock': 'Missing Docblock',
	'ordering': 'Ordering',
	'numeric-notation': 'Numeric Notation',
	'parser-quirk': 'Parser Quirk',
};

/**
 * Look up baseline info for a given ID.
 *
 * @param {string} id - Baseline slug.
 * @returns {{ label: string, category: string } | undefined}
 */
export function getBaseline(id) {
	return baselineCategories[id];
}

/**
 * Get all baseline entries.
 *
 * @returns {Record<string, { label: string, category: string }>}
 */
export function getAllBaselines() {
	return baselineCategories;
}

export default baselineCategories;
