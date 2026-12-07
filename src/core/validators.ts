import type {
	CaptureArtifact,
	CaptureBox,
	CaptureCollectionReceipt,
	CaptureDeclaration,
	CaptureDestination,
	CaptureDigest,
	CaptureDigestReference,
	CaptureEntry,
	CaptureExpandedManifest,
	CaptureIdentity,
	CaptureLookup,
	CaptureLookupJournal,
	CaptureManifest,
	CaptureManifestDocument,
	CaptureReceipt,
	CaptureRegistry,
	CaptureRequest,
	CaptureRun,
	CaptureSources,
	CaptureStamp,
	CaptureViewport,
} from './types.js'
import {
	arrayOf,
	holds,
	isBoolean,
	isFiniteNumber,
	isNonEmptyString,
	isRecord,
	isSafeInteger,
	isString,
	literalOf,
	objectOf,
	recordOf,
	whereOf,
} from '@orkestrel/contract'
import { CAPTURE_VERSION } from './constants.js'

/**
 * Checks whether a serialized path stays within the portable relative-path vocabulary.
 *
 * @param value - The serialized file or directory path
 * @returns True if every segment is portable and relative; false otherwise
 *
 * @example
 * ```ts
 * isCapturePath('tmp/captures/states/pages/mail--inbox.png') // true
 * isCapturePath('../escape.png') // false
 * ```
 */
export function isCapturePath(value: unknown): value is string {
	return (
		typeof value === 'string' &&
		value.length > 0 &&
		[...value].every((character) => character.charCodeAt(0) > 0x1f) &&
		value
			.split('/')
			.every(
				(segment) =>
					segment !== '' &&
					segment !== '.' &&
					segment !== '..' &&
					!/[<>:"\\|?*]/u.test(segment) &&
					!/[. ]$/u.test(segment) &&
					!/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu.test(segment),
			)
	)
}

/**
 * Checks whether a native glob declaration uses relative portable path segments.
 *
 * @param value - A source attribution pattern
 * @returns True if the pattern has no path traversal or host-specific spelling; false otherwise
 *
 * @example
 * ```ts
 * isCapturePattern('src/**') // true
 * isCapturePattern('src\\**') // false
 * ```
 */
export function isCapturePattern(value: unknown): value is string {
	return (
		typeof value === 'string' &&
		value.length > 0 &&
		[...value].every((character) => character.charCodeAt(0) > 0x1f) &&
		value
			.split('/')
			.every(
				(segment) =>
					segment !== '' &&
					segment !== '.' &&
					segment !== '..' &&
					!/[<>:"\\|]/u.test(segment) &&
					!/[. ]$/u.test(segment) &&
					!/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu.test(segment),
			)
	)
}

/**
 * Checks whether a protocol identity can occupy one portable path segment.
 *
 * @param value - The identity segment
 * @returns True if the segment is safe and nonempty; false otherwise
 *
 * @example
 * ```ts
 * isCaptureSegment('light-390') // true
 * isCaptureSegment('light 390') // false
 * ```
 */
export function isCaptureSegment(value: unknown): value is string {
	return isCapturePath(value) && /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/u.test(value)
}

/**
 * Checks whether an owner selector uses canonical colon-separated segments.
 *
 * @param value - The owner selector
 * @returns True if every owner segment is canonical; false otherwise
 *
 * @example
 * ```ts
 * isCaptureSelector('pages:mail') // true
 * isCaptureSelector('pages::mail') // false
 * ```
 */
export function isCaptureSelector(value: unknown): value is string {
	return typeof value === 'string' && value.split(':').every(isCaptureSegment)
}

/**
 * Checks whether a value is a SHA-256 hexadecimal digest.
 *
 * @param value - The digest
 * @returns True if the digest has the expected hexadecimal width; false otherwise
 *
 * @example
 * ```ts
 * isCaptureHash('a'.repeat(64)) // true
 * isCaptureHash('abc') // false
 * ```
 */
export function isCaptureHash(value: unknown): value is string {
	return typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value)
}

/**
 * Checks whether a file-hash map has portable keys and valid digests.
 *
 * @param value - The hash map
 * @returns True if every key and digest is valid and no two keys differ only by case; false otherwise
 *
 * @example
 * ```ts
 * isCaptureHashes({ 'src/index.ts': 'a'.repeat(64) }) // true
 * isCaptureHashes({ 'src/index.ts': 'x' }) // false
 * ```
 */
export function isCaptureHashes(value: unknown): value is Readonly<Record<string, string>> {
	return holds(() => {
		if (!isRecord(value)) return false
		const files = Object.getOwnPropertyNames(value)
		return (
			files.every((file) => isCapturePath(file) && isCaptureHash(value[file])) &&
			new Set(files.map((file) => file.toLowerCase())).size === files.length
		)
	})
}

/**
 * Checks whether source attribution separates own, shared, and behavioral patterns.
 *
 * @param value - The attribution
 * @returns True if every declared pattern is valid; false otherwise
 *
 * @example
 * ```ts
 * isCaptureSources({ own: ['src/mail/**'], shared: [], tests: [] }) // true
 * isCaptureSources({ own: ['../x'], shared: [], tests: [] }) // false
 * ```
 */
export function isCaptureSources(value: unknown): value is CaptureSources {
	return recordOf({
		own: arrayOf(isCapturePattern),
		shared: arrayOf(isCapturePattern),
		tests: arrayOf(isCapturePattern),
	})(value)
}

/**
 * Checks whether an execution identity carries its required authorization fields.
 *
 * @param value - The identity
 * @returns True if the identity is valid; false otherwise
 *
 * @example
 * ```ts
 * isCaptureIdentity({ id: 'run-1', stage: 'selected', pid: 4242, config: 'configs/journey.ts' }) // true
 * isCaptureIdentity({ id: 'run-1', stage: 'selected', pid: 0, config: 'configs/journey.ts' }) // false
 * ```
 */
export function isCaptureIdentity(value: unknown): value is CaptureIdentity {
	return recordOf({
		id: isCaptureSegment,
		stage: isCaptureSegment,
		pid: whereOf(isSafeInteger, (pid) => pid > 0),
		config: isCapturePath,
	})(value)
}

/**
 * Checks whether a request has the supported version and complete execution identity.
 *
 * @param value - The transported request
 * @returns True if every request field has its protocol shape; false otherwise
 *
 * @example
 * ```ts
 * isCaptureRequest(JSON.parse(text)) // true for a well-formed runner request
 * isCaptureRequest({ version: 1 }) // false
 * ```
 */
export function isCaptureRequest(value: unknown): value is CaptureRequest {
	return whereOf(
		recordOf(
			{
				id: isCaptureSegment,
				stage: isCaptureSegment,
				pid: whereOf(isSafeInteger, (pid) => pid > 0),
				config: isCapturePath,
				version: literalOf(CAPTURE_VERSION),
				command: literalOf('journey', 'capture'),
				mode: whereOf(isString, (mode) => mode.trim() !== ''),
				selector: isCaptureSelector,
				variants: whereOf(arrayOf(isCaptureSegment), (variants) => variants.length > 0),
				args: arrayOf(isString),
				case: whereOf(isString, (name) => name.trim() !== ''),
				state: isCaptureSegment,
			},
			['mode', 'case', 'state'],
		),
		(request) => request.state === undefined || request.command === 'capture',
	)(value)
}

/**
 * Checks whether a collected declaration preserves its full owner and state population.
 *
 * @param value - The declaration
 * @returns True if the declaration has its supported shape; false otherwise
 *
 * @example
 * ```ts
 * isCaptureDeclaration({
 * 	case: 'mail shows the inbox',
 * 	owner: 'pages:mail',
 * 	variant: 'light-390',
 * 	eligible: true,
 * 	states: ['inbox'],
 * }) // true
 * ```
 */
export function isCaptureDeclaration(value: unknown): value is CaptureDeclaration {
	return recordOf({
		case: whereOf(isString, (name) => name.trim() !== ''),
		owner: isCaptureSelector,
		variant: isCaptureSegment,
		eligible: isBoolean,
		states: arrayOf(isCaptureSegment),
	})(value)
}

/**
 * Checks whether a destination supplies canonical identity and source attribution fields.
 *
 * @param value - The destination
 * @returns True if the destination has its supported shape; false otherwise
 *
 * @example
 * ```ts
 * isCaptureDestination(JSON.parse(text)) // true for a registry destination row
 * isCaptureDestination({}) // false
 * ```
 */
export function isCaptureDestination(value: unknown): value is CaptureDestination {
	return recordOf(
		{
			portfolio: isCaptureSegment,
			state: isCaptureSegment,
			scope: isCaptureSegment,
			part: isCaptureSegment,
			section: isCaptureSegment,
			variant: isCaptureSegment,
			project: isNonEmptyString,
			file: isCapturePath,
			case: whereOf(isString, (name) => name.trim() !== ''),
			sources: isCaptureSources,
		},
		['section'],
	)(value)
}

/**
 * Checks whether an emitted entry includes a finite nonnegative case duration.
 *
 * @param value - The emitted entry
 * @returns True if the entry is valid; false otherwise
 *
 * @example
 * ```ts
 * isCaptureEntry({ ...destination, duration: 812 }) // true
 * isCaptureEntry({ ...destination, duration: -1 }) // false
 * ```
 */
export function isCaptureEntry(value: unknown): value is CaptureEntry {
	return recordOf(
		{
			portfolio: isCaptureSegment,
			state: isCaptureSegment,
			scope: isCaptureSegment,
			part: isCaptureSegment,
			section: isCaptureSegment,
			variant: isCaptureSegment,
			project: isNonEmptyString,
			file: isCapturePath,
			case: whereOf(isString, (name) => name.trim() !== ''),
			sources: isCaptureSources,
			duration: whereOf(isFiniteNumber, (duration) => duration >= 0),
		},
		['section'],
	)(value)
}

/**
 * Checks whether a record names its journey artifact by portable path and SHA-256 digest.
 *
 * @param value - The decoded artifact reference
 * @returns True if the reference has its supported shape; false otherwise
 *
 * @example
 * ```ts
 * isCaptureArtifact({ file: 'tmp/runs/a/light-390.txt', digest: 'a'.repeat(64) }) // true
 * isCaptureArtifact({ file: '/abs.txt', digest: 'a'.repeat(64) }) // false
 * ```
 */
export function isCaptureArtifact(value: unknown): value is CaptureArtifact {
	return recordOf({
		file: isCapturePath,
		digest: isCaptureHash,
	})(value)
}

/**
 * Checks whether a final record preserves declarations, observations, and output separately.
 *
 * @param value - The decoded run record
 * @returns True if the record has the supported protocol shape; false otherwise
 *
 * @example
 * ```ts
 * isCaptureRun(JSON.parse(text)) // true for a final run record
 * isCaptureRun(null) // false
 * ```
 */
export function isCaptureRun(value: unknown): value is CaptureRun {
	return whereOf(
		recordOf(
			{
				version: literalOf(CAPTURE_VERSION),
				identity: isCaptureIdentity,
				request: isCaptureRequest,
				variant: isCaptureSegment,
				time: whereOf(isString, (time) => Number.isFinite(Date.parse(time))),
				complete: isBoolean,
				reference: isBoolean,
				artifact: isCaptureArtifact,
				declarations: arrayOf(isCaptureDeclaration),
				registry: arrayOf(isCaptureDestination),
				passed: arrayOf(isString),
				observed: arrayOf(isCaptureSegment),
				entries: arrayOf(isCaptureEntry),
			},
			['identity', 'request', 'artifact'],
		),
		(run) => (run.identity === undefined) === (run.request === undefined),
	)(value)
}

/**
 * Checks whether a shared-source digest retains both patterns and expanded file hashes.
 *
 * @param value - The digest reading
 * @returns True if the digest reading has its supported shape; false otherwise
 *
 * @example
 * ```ts
 * isCaptureDigest({ patterns: ['src/**'], files: {}, digest: 'a'.repeat(64) }) // true
 * isCaptureDigest({ patterns: [], files: {} }) // false
 * ```
 */
export function isCaptureDigest(value: unknown): value is CaptureDigest {
	return recordOf({
		patterns: arrayOf(isCapturePattern),
		files: isCaptureHashes,
		digest: isCaptureHash,
	})(value)
}

/**
 * Checks whether a complete-run receipt binds the report, inputs, and declaration registry.
 *
 * @param value - The receipt
 * @returns True if the receipt has its supported shape; false otherwise
 *
 * @example
 * ```ts
 * isCaptureReceipt(JSON.parse(text)) // true for a complete-run receipt
 * isCaptureReceipt({}) // false
 * ```
 */
export function isCaptureReceipt(value: unknown): value is CaptureReceipt {
	return recordOf({
		version: literalOf(CAPTURE_VERSION),
		variant: isCaptureSegment,
		time: whereOf(isString, (time) => Number.isFinite(Date.parse(time))),
		report: recordOf({ file: isCapturePath, digest: isCaptureHash }),
		inputs: isCaptureHashes,
		declarations: arrayOf(isCaptureDeclaration),
		registry: arrayOf(isCaptureDestination),
		complete: isBoolean,
	})(value)
}

/**
 * Checks whether a registry document retains its receipts and required output pairs.
 *
 * @param value - The registry document
 * @returns True if the registry has the supported shape; false otherwise
 *
 * @example
 * ```ts
 * isCaptureRegistry(JSON.parse(text)) // true for a published registry.json
 * isCaptureRegistry([]) // false
 * ```
 */
export function isCaptureRegistry(value: unknown): value is CaptureRegistry {
	return recordOf({
		version: literalOf(CAPTURE_VERSION),
		receipts: arrayOf(isCaptureReceipt),
		entries: arrayOf(isCaptureDestination),
		digest: isCaptureHash,
	})(value)
}

/**
 * Checks whether a lookup binds a passing case to its full run record and input hashes.
 *
 * @param value - The lookup receipt
 * @returns True if the receipt has its supported shape; false otherwise
 *
 * @example
 * ```ts
 * isCaptureLookup(JSON.parse(text)) // true for a lookup row
 * isCaptureLookup(undefined) // false
 * ```
 */
export function isCaptureLookup(value: unknown): value is CaptureLookup {
	return recordOf({
		registry: isCaptureHash,
		variant: isCaptureSegment,
		case: whereOf(isString, (name) => name.trim() !== ''),
		owner: isCaptureSelector,
		states: arrayOf(isCaptureSegment),
		inputs: isCaptureHashes,
		run: recordOf({ file: isCapturePath, digest: isCaptureHash }),
	})(value)
}

/**
 * Checks the separate lookup journal and its optional predecessor manifest digest.
 *
 * @param value - The decoded journal
 * @returns True if the journal has its supported shape; false otherwise
 * @remarks Input-map digests and reference existence are verified when the journal is read.
 *
 * @example
 * ```ts
 * isCaptureLookupJournal({ version: 2, populations: {}, lookups: [] }) // true
 * isCaptureLookupJournal({ version: 1, populations: {}, lookups: [] }) // false
 * ```
 */
export function isCaptureLookupJournal(value: unknown): value is CaptureLookupJournal {
	return recordOf(
		{
			collections: arrayOf(isCaptureCollection),
			version: literalOf(CAPTURE_VERSION),
			manifest: isCaptureHash,
			populations: (
				populations: unknown,
			): populations is Readonly<Record<string, Readonly<Record<string, string>>>> =>
				isRecord(populations) &&
				Object.getOwnPropertyNames(populations).every(
					(digest) => isCaptureHash(digest) && isCaptureHashes(populations[digest]),
				),
			lookups: arrayOf(
				recordOf({
					registry: isCaptureHash,
					variant: isCaptureSegment,
					case: whereOf(isString, (name) => name.trim() !== ''),
					owner: isCaptureSelector,
					states: arrayOf(isCaptureSegment),
					inputs: isCaptureHash,
					run: recordOf({ file: isCapturePath, digest: isCaptureHash }),
				}),
			),
		},
		['collections', 'manifest'],
	)(value)
}

/**
 * Checks whether a stamp binds an emitted image to source and execution provenance.
 *
 * @param value - The stamp
 * @returns True if the stamp has its supported shape; false otherwise
 *
 * @example
 * ```ts
 * isCaptureStamp(manifest.entries['pages/mail--inbox.png']) // true for a stamped frame
 * isCaptureStamp({}) // false
 * ```
 */
export function isCaptureStamp(value: unknown): value is CaptureStamp {
	return recordOf(
		{
			portfolio: isCaptureSegment,
			state: isCaptureSegment,
			scope: isCaptureSegment,
			part: isCaptureSegment,
			section: isCaptureSegment,
			variant: isCaptureSegment,
			project: isNonEmptyString,
			file: isCapturePath,
			case: whereOf(isString, (name) => name.trim() !== ''),
			sources: isCaptureSources,
			duration: whereOf(isFiniteNumber, (duration) => duration >= 0),
			identity: isCaptureIdentity,
			time: whereOf(isString, (time) => Number.isFinite(Date.parse(time))),
			commit: whereOf(isString, (commit) => /^[a-f0-9]{40,64}$/u.test(commit)),
			dirty: arrayOf(isCapturePath),
			own: isCaptureHashes,
			shared: isCaptureDigest,
			tests: isCaptureHashes,
			registry: isCaptureHash,
			image: recordOf({
				digest: isCaptureHash,
				size: whereOf(isSafeInteger, (size) => size > 0),
				modified: whereOf(isFiniteNumber, (modified) => modified >= 0),
			}),
		},
		['section'],
	)(value)
}

/**
 * Checks whether an expanded manifest has the supported schema without discarding malformed rows.
 *
 * @param value - The manifest
 * @returns True if every inherited member validates; false otherwise
 *
 * @example
 * ```ts
 * isCaptureManifest({ version: 2, registry, entries: {}, lookups: [] }) // true for a bare manifest
 * isCaptureManifest('manifest') // false
 * ```
 */
export function isCaptureManifest(value: unknown): value is CaptureManifest {
	return recordOf({
		version: literalOf(CAPTURE_VERSION),
		registry: isCaptureRegistry,
		entries: (entries: unknown): entries is Readonly<Record<string, CaptureStamp>> =>
			isRecord(entries) &&
			Object.getOwnPropertyNames(entries).every(
				(key) => isCapturePath(key) && isCaptureStamp(entries[key]),
			),
		lookups: arrayOf(isCaptureLookup),
	})(value)
}

/**
 * Checks whether collection evidence pins complete input membership and both external artifacts.
 *
 * @param value - The collection receipt
 * @returns True if every field has the supported shape; false otherwise
 *
 * @example
 * ```ts
 * isCaptureCollection(manifest.collections?.[0]) // true for a collection receipt
 * isCaptureCollection({}) // false
 * ```
 */
export function isCaptureCollection(value: unknown): value is CaptureCollectionReceipt {
	return recordOf({
		project: whereOf(isString, (project) => project.trim() !== ''),
		registry: isCaptureHash,
		variant: isCaptureSegment,
		inputs: isCaptureDigest,
		run: recordOf({ file: isCapturePath, digest: isCaptureHash }),
		report: recordOf({ file: isCapturePath, digest: isCaptureHash }),
	})(value)
}

/**
 * Checks whether an expanded manifest and its optional collection receipts have the supported schema.
 *
 * @param value - The expanded manifest
 * @returns True if the manifest and any collection receipts are valid; false otherwise
 *
 * @example
 * ```ts
 * isCaptureExpandedManifest(readCaptureManifest(JSON.parse(text), file)) // true with or without collections
 * isCaptureExpandedManifest(null) // false
 * ```
 */
export function isCaptureExpandedManifest(value: unknown): value is CaptureExpandedManifest {
	return recordOf(
		{
			version: literalOf(CAPTURE_VERSION),
			registry: isCaptureRegistry,
			entries: (entries: unknown): entries is Readonly<Record<string, CaptureStamp>> =>
				isRecord(entries) &&
				Object.getOwnPropertyNames(entries).every(
					(key) => isCapturePath(key) && isCaptureStamp(entries[key]),
				),
			lookups: arrayOf(isCaptureLookup),
			collections: arrayOf(isCaptureCollection),
		},
		['collections'],
	)(value)
}

/**
 * Checks whether a digest names its file map by a table key beside its patterns and combined digest.
 *
 * @param value - The stored digest reference
 * @returns True if the patterns are valid and both digests are SHA-256 hexadecimal; false otherwise
 *
 * @example
 * ```ts
 * isCaptureDigestReference({ patterns: ['src/**'], files: 'a'.repeat(64), digest: 'b'.repeat(64) }) // true
 * isCaptureDigestReference({ patterns: ['src/**'], files: {}, digest: 'b'.repeat(64) }) // false
 * ```
 */
export function isCaptureDigestReference(value: unknown): value is CaptureDigestReference {
	return recordOf({
		patterns: arrayOf(isCapturePattern),
		files: isCaptureHash,
		digest: isCaptureHash,
	})(value)
}

/**
 * Checks whether a stored manifest holds its population table and every member that names a table key.
 *
 * @param value - The decoded manifest file
 * @returns True if the version, table, registry, stamps, lookups, and collections are valid; false otherwise
 * @remarks Table digests and reference existence are verified when the document is read.
 *
 * @example
 * ```ts
 * isCaptureManifestDocument(JSON.parse(text)) // true for a written manifest.json
 * isCaptureManifestDocument({ version: 1, populations: {}, entries: {}, lookups: [] }) // false
 * ```
 */
export function isCaptureManifestDocument(value: unknown): value is CaptureManifestDocument {
	return recordOf(
		{
			version: literalOf(CAPTURE_VERSION),
			populations: (
				populations: unknown,
			): populations is Readonly<Record<string, Readonly<Record<string, string>>>> =>
				isRecord(populations) &&
				Object.getOwnPropertyNames(populations).every(
					(digest) => isCaptureHash(digest) && isCaptureHashes(populations[digest]),
				),
			registry: isCaptureRegistry,
			entries: (
				entries: unknown,
			): entries is Readonly<
				Record<string, Omit<CaptureStamp, 'shared'> & { readonly shared: CaptureDigestReference }>
			> =>
				isRecord(entries) &&
				Object.getOwnPropertyNames(entries).every(
					(key) =>
						isCapturePath(key) &&
						recordOf(
							{
								portfolio: isCaptureSegment,
								state: isCaptureSegment,
								scope: isCaptureSegment,
								part: isCaptureSegment,
								section: isCaptureSegment,
								variant: isCaptureSegment,
								project: isNonEmptyString,
								file: isCapturePath,
								case: whereOf(isString, (name) => name.trim() !== ''),
								sources: isCaptureSources,
								duration: whereOf(isFiniteNumber, (duration) => duration >= 0),
								identity: isCaptureIdentity,
								time: whereOf(isString, (time) => Number.isFinite(Date.parse(time))),
								commit: whereOf(isString, (commit) => /^[a-f0-9]{40,64}$/u.test(commit)),
								dirty: arrayOf(isCapturePath),
								own: isCaptureHashes,
								shared: isCaptureDigestReference,
								tests: isCaptureHashes,
								registry: isCaptureHash,
								image: recordOf({
									digest: isCaptureHash,
									size: whereOf(isSafeInteger, (size) => size > 0),
									modified: whereOf(isFiniteNumber, (modified) => modified >= 0),
								}),
							},
							['section'],
						)(entries[key]),
				),
			lookups: arrayOf(
				recordOf({
					registry: isCaptureHash,
					variant: isCaptureSegment,
					case: whereOf(isString, (name) => name.trim() !== ''),
					owner: isCaptureSelector,
					states: arrayOf(isCaptureSegment),
					inputs: isCaptureHash,
					run: recordOf({ file: isCapturePath, digest: isCaptureHash }),
				}),
			),
			collections: arrayOf(
				recordOf({
					project: whereOf(isString, (project) => project.trim() !== ''),
					registry: isCaptureHash,
					variant: isCaptureSegment,
					inputs: isCaptureDigestReference,
					run: recordOf({ file: isCapturePath, digest: isCaptureHash }),
					report: recordOf({ file: isCapturePath, digest: isCaptureHash }),
				}),
			),
		},
		['collections'],
	)(value)
}

/**
 * Checks the host's declared viewport without deriving geometry from an output name.
 *
 * @param value - The published viewport data
 * @returns True if the named viewport has usable dimensions; false otherwise
 *
 * @example
 * ```ts
 * isCaptureGeometry({ name: 'light-390', width: 390, height: 844 }) // true
 * isCaptureGeometry({ name: 'light-390', width: 0, height: 844 }) // false
 * ```
 */
export function isCaptureGeometry(value: unknown): value is CaptureViewport {
	return objectOf({
		name: isCaptureSegment,
		width: whereOf(isFiniteNumber, (width) => width > 0),
		height: whereOf(isFiniteNumber, (height) => height > 0),
	})(value)
}

/**
 * Checks a journey artifact's recorded sampling box.
 *
 * @param value - The recorded viewport box
 * @returns True if its coordinates and dimensions are finite; false otherwise
 *
 * @example
 * ```ts
 * isCaptureBox({ x: 0, y: 64, width: 390, height: 780 }) // true
 * isCaptureBox({ x: 0, y: 64, width: 0, height: 780 }) // false
 * ```
 */
export function isCaptureBox(value: unknown): value is CaptureBox {
	return recordOf({
		x: isFiniteNumber,
		y: isFiniteNumber,
		width: whereOf(isFiniteNumber, (width) => width > 0),
		height: whereOf(isFiniteNumber, (height) => height > 0),
	})(value)
}
