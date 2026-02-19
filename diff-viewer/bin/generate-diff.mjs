#!/usr/bin/env node

/**
 * Generates a pre-computed diff JSON from two phpdoc-parser export files.
 *
 * Usage: node bin/generate-diff.mjs <old-export.json> <new-export.json> [output.json]
 *
 * Output defaults to temp/diff-data.json.
 */

import { readFileSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import * as jsondiffpatch from 'jsondiffpatch';
import { diff_match_patch } from '@dmsnell/diff-match-patch';
import baselineCategories, { categoryLabels } from './baseline-categories.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));

// --- CLI args ---
const args = process.argv.slice(2);
if (args.length < 2) {
	console.error('Usage: node bin/generate-diff.mjs <old-export.json> <new-export.json> [output.json]');
	process.exit(1);
}
const oldFile = args[0];
const newFile = args[1];
const outFile = args[2] || resolve(__dirname, '..', 'temp', 'diff-data.json');

// --- Load data ---
console.log('Loading old export:', oldFile);
const oldData = JSON.parse(readFileSync(oldFile, 'utf-8'));
console.log('Loading new export:', newFile);
const newData = JSON.parse(readFileSync(newFile, 'utf-8'));

// --- Index by path ---
function indexByPath(arr) {
	const map = {};
	for (const entry of arr) {
		if (entry.path) {
			map[entry.path] = entry;
		}
	}
	return map;
}

const oldIndex = indexByPath(oldData);
const newIndex = indexByPath(newData);

// --- jsondiffpatch instance ---
const diffInstance = jsondiffpatch.create({
	objectHash(obj, index) {
		if (obj.name && typeof obj.name === 'string') return obj.name;
		if (obj.name && typeof obj.name === 'object') return JSON.stringify(obj.name) + ':' + index;
		return '$$index:' + index;
	},
	arrays: {
		detectMove: true,
		includeValueOnMove: false,
	},
	textDiff: {
		diffMatchPatch: diff_match_patch,
		minLength: 60,
	},
	cloneDiffValues: false,
	omitRemovedValues: false,
});

// --- Helpers ---

/** Check if a text diff delta is whitespace-only. */
function isWhitespaceOnlyTextDiff(textDelta) {
	// jsondiffpatch text diffs are [oldVal, newVal, 0] for text, or [text, 0, 2] for text diff
	if (!Array.isArray(textDelta)) return false;

	let oldVal, newVal;
	if (textDelta.length === 2) {
		// Simple replacement: [oldVal, newVal]
		oldVal = textDelta[0];
		newVal = textDelta[1];
	} else if (textDelta.length === 3 && textDelta[2] === 2) {
		// Text diff format — parse the diff-match-patch output
		// Can't easily determine whitespace-only from the patch text, so compare normalized
		return false;
	} else {
		return false;
	}

	if (typeof oldVal !== 'string' || typeof newVal !== 'string') return false;
	return oldVal.replace(/\s+/g, ' ').trim() === newVal.replace(/\s+/g, ' ').trim();
}

/** Build a human-readable context label from a path array. */
function buildContextLabel(filePath, contextPath) {
	const parts = [filePath];
	for (const seg of contextPath) {
		if (seg === 'file' || seg === 'root') continue;
		parts.push(seg);
	}
	return parts.join(' → ');
}

/**
 * Leaf-level arrays whose changes should be grouped under a single entry.
 * These are "detail" arrays within an entity (tags within a doc, arguments
 * within a function, etc.).
 */
/**
 * Leaf-level arrays whose changes should be grouped under a single entry.
 * These are "detail" arrays within an entity (tags within a doc, arguments
 * within a function, etc.).
 */
const LEAF_GROUPABLE_KEYS = new Set([
	'includes', 'constants',
]);

/**
 * Entity arrays that should be walked into *as groups* by element.
 * Each element gets its own card showing the full object delta.
 */
const ENTITY_ARRAY_WALK_KEYS = new Set([
	'tags', 'arguments',
]);

/**
 * Entity-container arrays. These hold top-level entities (classes, functions,
 * methods, hooks) and should be walked into individually, NOT grouped.
 * Exception: when under `uses` (e.g. uses.functions, uses.methods),
 * they become leaf-level and should be grouped.
 */
const ENTITY_CONTAINER_KEYS = new Set([
	'classes', 'functions', 'methods', 'hooks', 'properties',
]);

/**
 * Try to extract line/end_line from an object (entity like function, class, method, hook).
 * Returns { line, endLine } or null.
 */
function getLineInfo(obj) {
	if (obj && typeof obj === 'object' && !Array.isArray(obj) && typeof obj.line === 'number') {
		return { line: obj.line, endLine: obj.end_line || obj.line };
	}
	return null;
}

/**
 * Scan an array of objects for the first element with line info.
 * Returns { line, endLine } covering the min line to max endLine, or null.
 */
function getLineInfoFromArray(arr) {
	if (!Array.isArray(arr)) return null;
	let minLine = Infinity, maxEnd = 0;
	for (const item of arr) {
		const info = getLineInfo(item);
		if (info) {
			if (info.line < minLine) minLine = info.line;
			if (info.endLine > maxEnd) maxEnd = info.endLine;
		}
	}
	return minLine < Infinity ? { line: minLine, endLine: maxEnd } : null;
}

/**
 * Walk a jsondiffpatch delta and collect changes with context.
 *
 * @param {object} delta - The jsondiffpatch delta.
 * @param {*} oldObj - The old value at this path.
 * @param {*} newObj - The new value at this path.
 * @param {string} filePath - The file path this change belongs to.
 * @param {string[]} context - Breadcrumb path segments.
 * @param {object[]} changes - Output array to push changes into.
 * @param {string} entityType - Current entity type (file/class/method/function/hook).
 * @param {{ line: number, endLine: number }|null} enclosingLineInfo - Line info from nearest ancestor entity.
 */
function walkDelta(delta, oldObj, newObj, filePath, context, changes, entityType, enclosingLineInfo) {
	if (delta === undefined) return;

	// Update enclosing line info if the current old or new object has line numbers.
	const currentLineInfo = getLineInfo(newObj) || getLineInfo(oldObj) || enclosingLineInfo;

	// Array delta — has _t: 'a'
	if (delta._t === 'a') {
		const lastKey = context[context.length - 1];
		const parentKey = context.length >= 2 ? context[context.length - 2] : null;

		// Leaf-level arrays (includes, constants) are always grouped.
		const isLeafGroupable = LEAF_GROUPABLE_KEYS.has(lastKey);
		// Entity containers (classes, functions, methods, hooks) are grouped
		// ONLY when under `uses` (e.g. uses.functions, uses.methods).
		const isEntityUnderUses = ENTITY_CONTAINER_KEYS.has(lastKey) && parentKey === 'uses';

		if (isLeafGroupable || isEntityUnderUses) {
			const arrayLineInfo = getLineInfoFromArray(newObj) || getLineInfoFromArray(oldObj) || currentLineInfo;
			emitChange(delta, oldObj, newObj, filePath, context, entityType, arrayLineInfo);
			return;
		}

		// Tags and arguments are walked into individually, but each element shows its full delta
		const isEntityArrayWalk = ENTITY_ARRAY_WALK_KEYS.has(lastKey);

		// Otherwise walk individual array elements
		for (const key of Object.keys(delta)) {
			if (key === '_t') continue;

			const isIndex = key.startsWith('_') ? key.slice(1) : key;
			const idx = parseInt(isIndex, 10);
			if (isNaN(idx)) continue;

			const isRemoved = key.startsWith('_');
			const childOld = Array.isArray(oldObj) ? oldObj[idx] : undefined;
			const childNew = Array.isArray(newObj) ? newObj[idx] : undefined;

			// Determine entity name for context
			let childContext = [...context, `[${idx}]`];
			const nameSource = childOld || childNew;
			if (nameSource && typeof nameSource === 'object' && typeof nameSource.name === 'string') {
				childContext = [...context, nameSource.name];
			}

			// Determine entity type for child
			let childEntityType = entityType;
			if (lastKey === 'classes') childEntityType = 'class';
			else if (lastKey === 'methods') childEntityType = 'method';
			else if (lastKey === 'functions') childEntityType = 'function';
			else if (lastKey === 'hooks') childEntityType = 'hook';
			else if (lastKey === 'properties') childEntityType = 'property';
			else if (lastKey === 'tags') childEntityType = 'tag';
			else if (lastKey === 'arguments') childEntityType = 'argument';

			if (isEntityArrayWalk) {
				// For tags/arguments: emit the whole element delta (showing all fields)
				emitChange(delta[key], childOld, childNew, filePath, childContext, childEntityType, getLineInfo(childOld) || getLineInfo(childNew) || currentLineInfo);
			} else if (isRemoved) {
				emitChange(delta[key], childOld, undefined, filePath, childContext, childEntityType, getLineInfo(childOld) || currentLineInfo);
			} else if (Array.isArray(delta[key])) {
				emitChange(delta[key], childOld, childNew, filePath, childContext, childEntityType, getLineInfo(childNew) || getLineInfo(childOld) || currentLineInfo);
			} else if (typeof delta[key] === 'object' && delta[key] !== null) {
				walkDelta(delta[key], childOld, childNew, filePath, childContext, changes, childEntityType, getLineInfo(childNew) || getLineInfo(childOld) || currentLineInfo);
			}
		}
		return;
	}

	// Leaf delta: array of [newVal] (add), [oldVal, newVal] (modify), [oldVal, 0, 0] (remove)
	if (Array.isArray(delta)) {
		emitChange(delta, oldObj, newObj, filePath, context, entityType, currentLineInfo);
		return;
	}

	// Object delta — recurse into properties
	if (typeof delta === 'object' && delta !== null) {
		for (const key of Object.keys(delta)) {
			const childOld = oldObj != null ? oldObj[key] : undefined;
			const childNew = newObj != null ? newObj[key] : undefined;

			let childEntityType = entityType;
			if (key === 'classes') childEntityType = 'class';
			else if (key === 'methods') childEntityType = 'method';
			else if (key === 'functions') childEntityType = 'function';
			else if (key === 'hooks') childEntityType = 'hook';
			else if (key === 'properties') childEntityType = 'property';
			else if (key === 'tags') childEntityType = 'tag';
			else if (key === 'arguments') childEntityType = 'argument';

			walkDelta(delta[key], childOld, childNew, filePath, [...context, key], changes, childEntityType, currentLineInfo);
		}
	}

	function emitChange(d, left, right, fp, ctx, et, lineInfo) {
		const baselineMatch = matchBaseline(ctx, d, left, right);
		// Use the baseline matcher's whitespace analysis (it inspects actual values),
		// falling back to the simple delta-level check.
		const wsOnly = baselineMatch?.whitespaceOnly || detectWhitespaceOnly(d, left, right);

		// Use lineInfo from the nearest entity, falling back to direct extraction.
		// For additions (delta = [value]), try to get line info from the added value.
		const directInfo = extractSourceInfo(left, right, fp);
		let addedLineInfo = null;
		if (Array.isArray(d) && d.length === 1 && d[0] && typeof d[0] === 'object') {
			addedLineInfo = getLineInfo(d[0]);
			if (!addedLineInfo && Array.isArray(d[0])) {
				addedLineInfo = getLineInfoFromArray(d[0]);
			}
		}
		const sourceInfo = (directInfo.line != null)
			? directInfo
			: addedLineInfo
				? { file: fp, line: addedLineInfo.line, endLine: addedLineInfo.endLine }
				: lineInfo
					? { file: fp, line: lineInfo.line, endLine: lineInfo.endLine }
					// File-level changes: default to line 1
					: { file: fp, line: 1, endLine: 1 };

		changes.push({
			context: ctx,
			contextLabel: buildContextLabel(fp, ctx),
			baselineId: baselineMatch?.id || null,
			baselineLabel: baselineMatch?.label || null,
			category: baselineMatch?.category || null,
			whitespaceOnly: wsOnly,
			delta: d,
			left: left !== undefined ? left : null,
			right: right !== undefined ? right : null,
			entityType: et || 'file',
			sourceInfo,
		});
	}
}

/** Detect if a change is whitespace-only by comparing normalized values. */
function detectWhitespaceOnly(delta, left, right) {
	if (Array.isArray(delta) && delta.length === 2) {
		return isWhitespaceOnlyTextDiff(delta);
	}
	// For object diffs, check if all leaf changes are whitespace-only
	if (typeof delta === 'object' && delta !== null && !Array.isArray(delta)) {
		return checkAllLeavesWhitespace(delta);
	}
	return false;
}

function checkAllLeavesWhitespace(obj) {
	if (Array.isArray(obj)) {
		return isWhitespaceOnlyTextDiff(obj);
	}
	if (typeof obj !== 'object' || obj === null) return false;
	for (const key of Object.keys(obj)) {
		if (key === '_t') continue;
		if (!checkAllLeavesWhitespace(obj[key])) return false;
	}
	return true;
}

// --- Baseline matching via value inspection ---

const TYPE_ALIASES = {
	'integer': 'int', 'boolean': 'bool', 'double': 'float',
	'real': 'float', 'mixed[]': 'array',
};

const KEYWORD_RE = /^\\\\?\??(?:string|class-string|interface-string|html-escaped-string|lowercase-string|non-empty-lowercase-string|non-empty-string|numeric-string|numeric|trait-string|int|integer|positive-int|negative-int|bool|boolean|real|float|double|object|mixed|array|array-key|non-empty-array|resource|void|null|scalar|callback|callable|callable-string|false|true|literal-string|self|\$this|static|parent|iterable|never|list|non-empty-list)(?:$|<|\{|:)/;

const INVALID_TYPE_RE = /(?:array<[^>]+$|array\{[^}]+$|^\\(?:[a-zA-Z_][a-zA-Z0-9_]*\\)+\??(?:string|int|integer|bool|boolean|float|double|array|mixed|null|void|callable|object|scalar|false|true|self|static|parent|iterable|never|list|resource)(?:$|<|\{|\()|callable\((?![^)]*\))|int-mask-of<[^>]*::[^>]*>)/;

/**
 * Collect all leaf string pairs [oldVal, newVal] from a delta,
 * including the delta-path where they occur.
 */
function collectLeafChanges(delta, path) {
	const leaves = [];
	if (!delta || typeof delta !== 'object') return leaves;

	if (Array.isArray(delta)) {
		if (delta.length === 2 && typeof delta[0] === 'string' && typeof delta[1] === 'string') {
			leaves.push({ old: delta[0], new: delta[1], path });
		} else if (delta.length === 2 && (typeof delta[0] === 'number' || typeof delta[0] === 'boolean')) {
			leaves.push({ old: delta[0], new: delta[1], path });
		} else if (delta.length === 3 && delta[2] === 3) {
			// Array move — treat as known
			leaves.push({ moved: true, path });
		} else if (delta.length === 3 && delta[2] === 2) {
			// Text diff — we don't have easy old/new but flag it
			leaves.push({ textDiff: delta[0], path });
		} else if (delta.length === 1) {
			// Addition
			leaves.push({ added: delta[0], path });
		} else if (delta.length === 3 && delta[2] === 0) {
			// Removal
			leaves.push({ removed: delta[0], path });
		}
		return leaves;
	}

	for (const key of Object.keys(delta)) {
		if (key === '_t') continue;
		// Array delta removal keys like _0, _1
		if (key.startsWith('_') && Array.isArray(delta[key]) && delta[key].length === 3 && delta[key][2] === 0) {
			leaves.push({ removed: delta[key][0], path: path + '.' + key });
			continue;
		}
		leaves.push(...collectLeafChanges(delta[key], path + '.' + key));
	}
	return leaves;
}

/**
 * Attempt to categorize a change by inspecting its delta values.
 * Returns { id, label, category } or null.
 */
function matchBaseline(contextPath, delta, left, right) {
	const pathStr = contextPath.join('.');
	const leaves = collectLeafChanges(delta, '');

	// --- 0. Pure line-number changes (class/method start line shifted due to attributes) ---
	if (Array.isArray(delta) && delta.length === 2 && typeof delta[0] === 'number' && typeof delta[1] === 'number') {
		if (pathStr.endsWith('line') || pathStr.endsWith('end_line')) {
			return baselineCategories['class-start-line-changed-due-to-attributes']
				|| { id: 'line-number-change', label: 'Start line changed (attributes)', category: 'parser-quirk' };
		}
	}

	// --- 0b. Array moves (jsondiffpatch move delta: ["", idx, 3]) ---
	if (Array.isArray(delta) && delta.length === 3 && delta[2] === 3) {
		return { id: 'entity-moved', label: 'Entity moved in array', category: 'ordering' };
	}

	// --- 1. Numeric notation (octal/hex → decimal) ---
	for (const leaf of leaves) {
		if (leaf.old != null && leaf.new != null) {
			// Old is decimal, new is octal/hex (or vice versa)
			if (/\b0[0-7]+\b/.test(leaf.new) || /\b0x[0-9a-fA-F]+\b/.test(leaf.new)) {
				const converted = leaf.new.replace(/\b0[0-7]+\b/g, m => parseInt(m, 8).toString())
					.replace(/\b0x[0-9a-fA-F]+\b/gi, m => parseInt(m, 16).toString());
				if (converted === leaf.old) {
					return baselineCategories['old-parser-converts-octalhex-notation-to-decimal']
						|| { id: 'numeric-notation', label: 'Numeric notation conversion', category: 'numeric-notation' };
				}
			}
		}
	}

	// --- 2. Missing docblock: old has empty doc, new has content ---
	if (pathStr.includes('doc') || pathStr.includes('file')) {
		if (isEmptyDoc(left) && !isEmptyDoc(right)) {
			return { id: 'missing-docblock', label: 'Old parser did not parse docblock', category: 'missing-docblock' };
		}
		// Reverse: old had doc that was incorrectly associated
		if (!isEmptyDoc(left) && isEmptyDoc(right) && pathStr.includes('doc')) {
			return { id: 'incorrect-doc-association', label: 'Old parser incorrectly associated doc', category: 'missing-docblock' };
		}
	}

	// --- 3. File description: old empty, new populated (or vice versa) ---
	if (Array.isArray(delta) && delta.length === 2 && pathStr.match(/description$/)) {
		const oldStr = delta[0], newStr = delta[1];
		if (typeof oldStr === 'string' && typeof newStr === 'string') {
			if (oldStr === '' && newStr !== '') {
				return { id: 'old-parser-did-not-parse-file-level-docblock-in-template-files', label: 'Old parser did not parse file-level docblock', category: 'missing-docblock' };
			}
			if (oldStr !== '' && newStr === '') {
				return { id: 'old-parser-did-not-parse-file-level-docblock-it-belongs-to-function', label: 'File docblock belongs to function', category: 'missing-docblock' };
			}
		}
	}

	// --- 4. Additions/removals of whole entities (uses, classes, functions, etc.) ---
	if (Array.isArray(delta) && delta.length === 1 && !delta._t) {
		if (pathStr.includes('uses') || pathStr === 'uses') {
			return { id: 'old-parses-omits-uses', label: 'Old parser omits uses', category: 'parser-quirk' };
		}
		// Whole entity addition (e.g. new class/function found by new parser)
		return { id: 'entity-added', label: 'Entity added by new parser', category: 'parser-quirk' };
	}
	if (Array.isArray(delta) && delta.length === 3 && delta[2] === 0) {
		// Whole entity removal
		return { id: 'entity-removed', label: 'Entity removed by new parser', category: 'parser-quirk' };
	}

	// --- 5. Tag additions/removals at file level ---
	if (pathStr.includes('tags') && Array.isArray(delta) && delta._t === undefined) {
		if (delta.length === 1) return { id: 'tag-added', label: 'Tag added by new parser', category: 'parser-quirk' };
		if (delta.length === 3 && delta[2] === 0) return { id: 'tag-removed', label: 'Tag removed by new parser', category: 'parser-quirk' };
	}

	// --- 6. uses.methods class resolution changes ---
	if (pathStr.includes('uses') && pathStr.includes('methods')) {
		return { id: 'uses-method-class-resolution', label: 'Uses method class resolution', category: 'parser-quirk' };
	}

	// --- Check leaf-level patterns ---
	let typeNorm = 0, whitespace = 0, leadingBs = 0, htmlFmt = 0, miscKnown = 0, other = 0;

	for (const leaf of leaves) {
		if (leaf.old == null || leaf.new == null) {
			if (leaf.textDiff) { whitespace++; continue; }
			if (leaf.added != null || leaf.removed != null) { miscKnown++; continue; }
			continue;
		}

		const o = leaf.old;
		const n = leaf.new;
		const leafPath = leaf.path;

		// Non-string leaf changes (numbers like line diffs, booleans)
		if (typeof o !== 'string' || typeof n !== 'string') {
			// Line number difference (class-start-line-changed-due-to-attributes)
			if (typeof o === 'number' && typeof n === 'number' && leafPath.includes('line')) {
				miscKnown++;
			} else {
				other++;
			}
			continue;
		}

		// Type aliases: integer→int, boolean→bool, etc.
		if (TYPE_ALIASES[o] === n) { typeNorm++; continue; }
		// Capitalization: Array→array, String→string
		if (o.toLowerCase() === n && o !== n) { typeNorm++; continue; }
		// Generic array shorthand: array<Type> → Type[]
		if (/^\\?array<(.+)>$/.test(o)) { typeNorm++; continue; }
		// Parentheses removal: (Type)[] → Type[]
		if (o.replace(/\(([^)]+)\)/g, '$1') === n) { typeNorm++; continue; }
		// Comma spacing in generics: array<string,bool> → array<string, bool>
		if (o.replace(/,\s+/g, ',') === n.replace(/,\s+/g, ',') && o !== n) { typeNorm++; continue; }
		// Quote normalization: 'V' → "V"
		if (/^\\?'(.+)'$/.test(o) && o.replace(/^\\?'(.+)'$/, '"$1"') === n) { typeNorm++; continue; }
		// Invalid type syntax
		if (INVALID_TYPE_RE.test(o) || INVALID_TYPE_RE.test(n)) { typeNorm++; continue; }

		// Leading backslash: \Foo → Foo
		if (o.startsWith('\\') && o.slice(1) === n) { leadingBs++; continue; }
		// Leading backslash in defaults/class refs
		if (typeof o === 'string' && typeof n === 'string' && o.replace(/\\([A-Z][a-zA-Z0-9_]*::)/g, '$1') === n) { leadingBs++; continue; }
		// Keyword with leading backslash
		if (KEYWORD_RE.test(o) && o.startsWith('\\')) { leadingBs++; continue; }
		// Leading backslash in new expressions
		if (/\bnew\s+\\/.test(o) && o.replace(/\bnew\s+\\/g, 'new ') === n) { leadingBs++; continue; }
		// Fully qualified function names
		if (o.startsWith('\\') && !o.includes(' ') && o.replace(/^\\+/, '') === n) { leadingBs++; continue; }

		// HTML formatting: <em> vs *, <pre><code> vs <p>
		if (/<em>/.test(o) && /\*/.test(n) && o.replace(/<\/?em>/g, '*') === n) { htmlFmt++; continue; }
		if (o.startsWith('<p>') && n.startsWith('<pre><code>')) { htmlFmt++; continue; }
		// {} escaping
		if (o.includes('{}') && o.replace(/\{\}/g, '}') === n) { htmlFmt++; continue; }

		// Double-escaped backslashes
		if (o.includes('\\\\') && o.replace(/\\\\/g, '\\') === n) { other++; continue; } // parser-quirk

		// Variable extraction: old parser had empty variable, new parser extracted it
		if (leafPath.includes('variable') && o === '' && n.startsWith('$')) { miscKnown++; continue; }

		// Whitespace-only: normalize and compare (also strip spaces after <br>)
		const wsNorm = s => s.replace(/\s+/g, ' ').replace(/<br>\s*/g, '<br>').trim();
		if (wsNorm(o) === wsNorm(n)) { whitespace++; continue; }

		// Description text where one side is empty → missing docblock
		if ((o === '' || n === '') && (leafPath.includes('description') || leafPath.includes('long_description'))) {
			miscKnown++; continue;
		}

		// refers changes (tag references)
		if (leafPath.includes('refers')) { miscKnown++; continue; }

		// Description where old is a prefix/substring of new (truncation by old parser)
		if ((leafPath.includes('description') || pathStr.includes('description')) && n.startsWith(o.slice(0, Math.min(o.length, 20)))) { miscKnown++; continue; }

		// Mixed description differences (inline tag whitespace, formatting)
		if (leafPath.includes('content') || leafPath.includes('description')) {
			// Inline tag whitespace: {@tag content } vs {@tag content}
			const normInline = s => s.replace(/\{@(\w+)\s*(.*?)\s*\}/g, (_, tag, c) => `{@${tag}${c.trim() ? ' ' + c.trim() : ''}}`);
			if (normInline(o) === normInline(n)) { whitespace++; continue; }
			// If it's a description/content change, classify as miscKnown
			miscKnown++; continue;
		}

		other++;
	}

	// Also count text diffs as whitespace candidates
	for (const leaf of leaves) {
		if (leaf.textDiff) whitespace++;
	}

	const matched = typeNorm + whitespace + leadingBs + htmlFmt + miscKnown;
	const total = matched + other;

	// Whitespace-only: ALL leaf changes are whitespace (no other types at all)
	const isWsOnly = whitespace > 0 && other === 0 && typeNorm === 0 && leadingBs === 0 && htmlFmt === 0 && miscKnown === 0;

	if (total === 0) {
		// No leaf string changes — check for array-level patterns
		if (delta && delta._t === 'a') {
			return { id: 'structural-change', label: 'Structural change', category: 'parser-quirk', whitespaceOnly: false };
		}
		return null;
	}

	// Return the dominant *known* category if any patterns matched.
	// "other" doesn't prevent categorization — a change with 5 whitespace
	// diffs and 2 unrecognized diffs is still primarily whitespace.
	const cats = [
		[typeNorm, 'type-normalization', 'Type normalization', 'type-differences'],
		[whitespace, 'whitespace-formatting', 'Whitespace formatting', 'whitespace-differences'],
		[leadingBs, 'leading-backslash', 'Leading backslash', 'leading-backslash-differences'],
		[htmlFmt, 'html-formatting', 'HTML formatting', 'html-formatting-differences'],
		[miscKnown, 'parser-quirk', 'Parser quirk', 'misc-known-differences'],
	].filter(c => c[0] > 0).sort((a, b) => b[0] - a[0]);

	if (cats.length > 0) {
		if (cats.length > 1 && cats[1][0] > 0) {
			return { id: 'mixed-baseline', label: 'Mixed: ' + cats.map(c => c[2]).join(' + '), category: cats[0][1], whitespaceOnly: isWsOnly };
		}
		return { id: cats[0][3], label: cats[0][2], category: cats[0][1], whitespaceOnly: isWsOnly };
	}

	return null;
}

function isEmptyDoc(doc) {
	if (doc == null) return true;
	if (typeof doc !== 'object') return false;
	if ((doc.description || '') !== '' || (doc.long_description || '') !== '') return false;
	const tags = doc.tags || [];
	return tags.every(tag => {
		if (!tag || typeof tag !== 'object') return true;
		return Object.values(tag).every(v => v === null || (Array.isArray(v) && v.every(x => x === null)));
	});
}

/** Extract source file/line info from old or new value. */
function extractSourceInfo(left, right, filePath) {
	const obj = right || left;
	if (obj && typeof obj === 'object') {
		if (obj.line != null) {
			return {
				file: filePath,
				line: obj.line,
				endLine: obj.end_line || obj.line,
			};
		}
	}
	return { file: filePath, line: null, endLine: null };
}

// --- Main processing ---
console.log('Computing diffs...');

const allPaths = new Set([...Object.keys(oldIndex), ...Object.keys(newIndex)]);
const filesOutput = {};
const categoryCounts = {};
let totalChanges = 0;
let whitespaceOnlyCount = 0;
let baselineMatchedCount = 0;

for (const path of allPaths) {
	const oldEntry = oldIndex[path];
	const newEntry = newIndex[path];

	if (!oldEntry && !newEntry) continue;

	// Compute delta
	const delta = diffInstance.diff(oldEntry, newEntry);
	if (!delta) continue; // No differences

	const changes = [];
	walkDelta(delta, oldEntry, newEntry, path, [], changes, 'file', null);

	if (changes.length === 0) continue;

	// Group changes by groupable key paths
	const grouped = groupChanges(changes);

	filesOutput[path] = { changes: grouped };

	for (const change of grouped) {
		totalChanges++;
		if (change.whitespaceOnly) whitespaceOnlyCount++;
		if (change.category) {
			baselineMatchedCount++;
			categoryCounts[change.category] = (categoryCounts[change.category] || 0) + 1;
		}
	}
}

/** Group changes that share the same groupable parent path. */
function groupChanges(changes) {
	const groups = new Map();
	const ungrouped = [];

	for (const change of changes) {
		// Find if this change is inside a groupable array
		const groupKey = findGroupKey(change.context);
		if (groupKey) {
			if (!groups.has(groupKey)) {
				groups.set(groupKey, {
					context: change.context.slice(0, findGroupIndex(change.context) + 1),
					contextLabel: buildContextLabel(
						change.sourceInfo.file,
						change.context.slice(0, findGroupIndex(change.context) + 1)
					),
					baselineId: change.baselineId,
					baselineLabel: change.baselineLabel,
					category: change.category,
					whitespaceOnly: change.whitespaceOnly,
					delta: change.delta,
					left: change.left,
					right: change.right,
					entityType: change.entityType,
					sourceInfo: change.sourceInfo,
					children: [],
				});
			}
			groups.get(groupKey).children.push(change);
		} else {
			ungrouped.push(change);
		}
	}

	return [...ungrouped, ...groups.values()];
}

function isGroupableAt(context, i) {
	if (LEAF_GROUPABLE_KEYS.has(context[i])) return true;
	if (ENTITY_CONTAINER_KEYS.has(context[i]) && i > 0 && context[i - 1] === 'uses') return true;
	return false;
}

function findGroupKey(context) {
	for (let i = 0; i < context.length; i++) {
		if (isGroupableAt(context, i) && i < context.length - 1) {
			return context.slice(0, i + 2).join('.');
		}
	}
	return null;
}

function findGroupIndex(context) {
	for (let i = 0; i < context.length; i++) {
		if (isGroupableAt(context, i)) {
			return i;
		}
	}
	return context.length - 1;
}

// Build categories output
const categories = {};
for (const [cat, count] of Object.entries(categoryCounts)) {
	categories[cat] = {
		label: categoryLabels[cat] || cat,
		count,
	};
}

const output = {
	files: filesOutput,
	categories,
	stats: {
		total: totalChanges,
		whitespaceOnly: whitespaceOnlyCount,
		baselineMatched: baselineMatchedCount,
	},
};

console.log(`Writing output to ${outFile}...`);
writeFileSync(outFile, JSON.stringify(output, null, 2));

console.log(`Done. ${totalChanges} changes across ${Object.keys(filesOutput).length} files.`);
console.log(`  Whitespace-only: ${whitespaceOnlyCount}`);
console.log(`  Baseline-matched: ${baselineMatchedCount}`);
console.log(`  Categories:`, Object.entries(categories).map(([k, v]) => `${k}: ${v.count}`).join(', '));
