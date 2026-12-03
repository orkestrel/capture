import type { CapturePicture, CaptureProducer } from '@src/server'
import * as server from '@src/server'
import { captureError, captureProduction, createRecorder } from '@orkestrel/test'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
	existsSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	symlinkSync,
	truncateSync,
	utimesSync,
	writeFileSync,
} from 'node:fs'
import { dirname, matchesGlob, resolve, win32 } from 'node:path'
import { pathToFileURL } from 'node:url'
import { deflateSync, inflateSync } from 'node:zlib'
import { parseJSON, preview } from '@orkestrel/contract'
import { createProgressPlugin, createScratch, supportsDirectoryLinks } from '@orkestrel/test/server'
import {
	CAPTURE_ERROR_CODES,
	CAPTURE_VERSION,
	CaptureError,
	isCaptureError,
	isCaptureLookupJournal,
	isCaptureManifestDocument,
} from '@src/core'
import {
	CAPTURE_DEFAULTS,
	answerCaptureDiscovery,
	buildCaptureArguments,
	buildCaptureChangePlan,
	buildCaptureDigest,
	filterCaptureInputs,
	computeCaptureMatchKey,
	buildCaptureLookupJournal,
	buildCaptureManifestDocument,
	computeCaptureTableKey,
	buildCaptureTable,
	readCaptureManifest,
	readCaptureLookupJournal,
	readCaptureTable,
	requireCaptureTableEntry,
	requireCaptureVersion,
	matchesCaptureVersionRefusal,
	resolveCaptureRegistryFault,
	collectCaptureOwners,
	collectCaptureProducers,
	requireCaptureProducer,
	buildCaptureDiscoveryConfig,
	buildCaptureFilter,
	buildCaptureIntegrityOptions,
	buildCaptureRegistry,
	buildCaptureRequestRefusal,
	buildCaptureReaderReport,
	collectCaptureErrors,
	scanCaptureChunks,
	scanCaptureFrames,
	collectCaptureIdentical,
	composeCapturePictures,
	computeCaptureComposite,
	computeCaptureHash,
	computeRegistryDigest,
	decodeCapturePicture,
	describeCaptureChunk,
	describeCapturePortfolios,
	describeCaptureSelectorFault,
	encodeCaptureChunk,
	encodeCapturePicture,
	encodeCaptureWord,
	escapeCapturePattern,
	inflateCaptureStream,
	matchesCaptureSignature,
	normalizeSlashes,
	predictCaptureByte,
	readCaptureArguments,
	readCaptureChunks,
	readCaptureDescription,
	readCaptureEntry,
	readCaptureInputs,
	readCaptureLookups,
	readCapturePortfolios,
	readCaptureProject,
	readCaptureReaderArguments,
	readCaptureRegistryArguments,
	readCaptureRequest,
	readCaptureRequestOwner,
	readCaptureViewport,
	resolveCaptureWrapperProject,
	readCaptureOptions,
	CAPTURE_COMMAND_OPTIONS,
	requireCaptureProjects,
	resolveCaptureRelative,
	resolveCaptureRequests,
	resolveCaptureStages,
	resolveCaptureVariants,
	renderCaptureCommand,
	shrinkCapturePicture,
	sumCaptureBlock,
	sumCaptureRow,
	unfilterCaptureRow,
	writeCaptureDocument,
	resolveCaptureSheetIdentity,
	splitCapturePages,
	splitCaptureSheets,
	matchesCaptureFile,
	matchesCaptureLimits,
	mergeCaptureLookups,
	requireCaptureContained,
	requireCaptureArgument,
	matchesCaptureTransient,
	resolveCapturePhysical,
	readCaptureAncestor,
	resolveCaptureExit,
	describeCaptureFault,
	CAPTURE_PNG_LIMITS,
	CAPTURE_REFUSAL_LIMIT,
	readCaptureImage,
	requireCaptureImageSize,
	readCaptureSeparator,
	readCaptureTitles,
	readCaptureVariants,
	resolveCaptureStandalone,
	describeCaptureMembers,
	describeCaptureOutput,
	requireCaptureSelection,
	CAPTURE_MESSAGE_LIMIT,
	CAPTURE_FLAG,
	CAPTURE_REQUESTS_FLAG,
	buildCaptureOverride,
	buildCaptureWrapper,
	readCaptureFrames,
	readCaptureListing,
	describeCaptureHolders,
	readCaptureProgress,
	renderCaptureProgress,
} from '@src/server'
import { beforeAll, describe, expect, it } from 'vitest'
import {
	createCaptureSolidPicture,
	createCaptureImageFixture,
	createCaptureDigestImageFixture,
	readCapturePictureColumn,
	createCaptureDescriptionFixture,
	createCaptureDiscoveryRequest,
	readCaptureRejection,
	FIXTURE_HASH,
	CAPTURE_COLLECTION_FIXTURE,
	createDestinationFixture,
	createLookupFixture,
	createManifestFixture,
	createStampFixture,
	createReceiptFixture,
	createRegistryFixture,
	createRunFixture,
	createVitestFixture,
	createRequestFixture,
	CAPTURE_PROVIDED_FIXTURE,
} from '../../setup.js'
import {
	CAPTURE_PNG_REFUSALS,
	buildCaptureArgumentFaults,
	buildCaptureComposeRefusals,
	createCaptureCountedPicture,
	createCaptureGeometry,
	createCaptureImportInput,
	createPngBytes,
	ALPHA_PICTURE,
	ARGUMENT_REFUSALS,
	FILTERED_PICTURE,
	HASH_VECTORS,
	INPUTS,
	PNG,
	PREDICTOR_CASES,
	PROJECT_REFUSALS,
	REGISTRY_ARGUMENT_REFUSALS,
	RUNNER_FINAL,
	UNFILTER_CASES,
	WIRE_BYTES,
	WIRE_CONFIG,
	WIRE_REFUSALS,
	createProjectFixture,
	createWireOptions,
	createWireRequest,
	withEnvironment,
	THUMBNAIL_FEATURES,
	CaptureThumbnailSequence,
	createThumbnailPicture,
	averageThumbnailPicture,
	buildCaptureProgressLines,
	buildCaptureRacingScopes,
	FIXTURE_TIMEOUT,
} from '../../setupServer.js'
describe('H1 extracted pure leaves', () => {
	// H1w
	it('derives encoded PNG bytes from one immutable set of decoded bounds', () => {
		expect(CAPTURE_PNG_LIMITS.bytes).toBe(
			Math.ceil((4 * CAPTURE_PNG_LIMITS.pixels + CAPTURE_PNG_LIMITS.side) * 1.2),
		)
		expect(Object.isFrozen(CAPTURE_PNG_LIMITS)).toBe(true)
		expect(CAPTURE_PNG_LIMITS.bytes).toBe(100_820_583)
	})
	it('maps usage to 64 and every other refusal to 1', () => {
		for (const code of CAPTURE_ERROR_CODES)
			expect(resolveCaptureExit(new CaptureError('refused', { code }))).toBe(
				code === 'USAGE' ? 64 : 1,
			)
		expect(resolveCaptureExit(new Error('I/O failed'))).toBe(1)
	})
	it('describes member differences and bounded values directly', () => {
		const fault = describeCaptureFault(
			'root',
			{ unexpected: 'x'.repeat(200) },
			'{ required: string }',
			['required'],
			['required'],
		)
		expect(fault).toContain('root: received object')
		expect(fault).toContain(preview('x'.repeat(200)))
		expect(fault).toContain('missing: ["required"]')
		expect(fault).toContain('unexpected: ["unexpected"]')
	})
	it('groups sheet identity by portfolio, owner and state independently of variant', () => {
		const entry = createDestinationFixture()
		expect(resolveCaptureSheetIdentity(entry)).toBe('["states","pages:mail","inbox"]')
		expect(resolveCaptureSheetIdentity({ ...entry, variant: 'other' })).toBe(
			resolveCaptureSheetIdentity(entry),
		)
		expect(resolveCaptureSheetIdentity({ ...entry, state: 'other' })).not.toBe(
			resolveCaptureSheetIdentity(entry),
		)
	})
	it('partitions consecutive sheet pages without losing their order or members', () => {
		expect(splitCapturePages([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
		expect(splitCapturePages([], 2)).toEqual([])
	})
	it('merges lookup identities with incoming entries replacing the previous identity', () => {
		const previous = createLookupFixture()
		const incoming = { ...previous, time: '2026-10-28T00:00:00.000Z' }
		expect(mergeCaptureLookups([previous], [incoming])).toEqual([incoming])
		expect(mergeCaptureLookups([previous], [])).toEqual([previous])
		expect(() => mergeCaptureLookups([previous, previous], [])).toThrow(
			'inherited lookup identities',
		)
		expect(() => mergeCaptureLookups([], [incoming, incoming])).toThrow(
			'incoming lookup identities',
		)
	})
	it('compares every physical snapshot fact and refuses a missing current snapshot', () => {
		const previous = {
			file: 'a.png',
			image: { digest: FIXTURE_HASH, size: 10, modified: 20 },
			changed: 30,
		}
		expect(matchesCaptureFile(previous, previous)).toBe(true)
		expect(matchesCaptureFile(previous, undefined)).toBe(false)
		for (const image of [
			{ ...previous.image, digest: 'different' },
			{ ...previous.image, size: 11 },
			{ ...previous.image, modified: 21 },
		])
			expect(matchesCaptureFile(previous, { ...previous, image })).toBe(false)
		expect(matchesCaptureFile(previous, { ...previous, changed: 31 })).toBe(false)
	})
	it('resolves physical ancestors and refuses an escaped destination before any creation', () => {
		const scratch = createScratch({ prefix: 'capture-physical-' })
		try {
			const path = resolve(scratch.path, 'missing/new')
			expect(readCaptureAncestor(path)).toBe(scratch.path)
			expect(resolveCapturePhysical(path)).toBe(path)
			expect(requireCaptureContained(scratch.path, path)).toBe(path)
			expect(() =>
				requireCaptureContained(scratch.path, resolve(scratch.path, '../outside/new')),
			).toThrow('outside')
		} finally {
			scratch.destroy()
		}
	})
})

describe('H1 agent-facing refusals', () => {
	// H1r
	it('caps every listed population and gives the declared variant candidates', () => {
		const members = Object.fromEntries(
			Array.from({ length: 2000 }, (_, index) => [`key${String(index)}`, 'x'.repeat(200)]),
		)
		const fault = describeCaptureFault(
			'root',
			members,
			'a bounded record',
			Object.keys(members),
			Object.keys(members),
			[],
		)
		expect(fault.length).toBeLessThan(10_000)
		expect(fault).toContain('1984 more')
		const project = readCaptureProject(createProjectFixture())
		const unknown = captureError(() => resolveCaptureVariants(['absent'], [project]))
		expect(unknown).toMatchObject({
			message: expect.stringContaining(
				`valid candidates: [${project.variants.map(preview).join(',')}]`,
			),
		})
	})
	// H1r
	it('caps member lists directly at, below, and past their display limit', () => {
		expect(describeCaptureMembers([])).toBe('[]')
		expect(describeCaptureMembers(Array.from({ length: 15 }, () => 'a'))).not.toContain('more')
		expect(describeCaptureMembers(Array.from({ length: 16 }, () => 'a'))).not.toContain('more')
		expect(describeCaptureMembers(Array.from({ length: 17 }, () => 'a'))).toContain('1 more')
	})
	// H1r
	it('gives every same-class refusal a key, preview, shape, and candidates', () => {
		const variant = 'bad/name'
		const state = 'bad/state'
		const registry = captureError(() =>
			readCaptureRegistryArguments(['--variant', variant], process.cwd(), 'vite.config.ts'),
		)
		const selected = captureError(() =>
			readCaptureArguments(['all', '--state', state], 'capture', process.cwd(), 'vite.config.ts'),
		)
		const project = captureError(() =>
			readCaptureProject(createProjectFixture({ provide: { variants: [{ name: variant }] } })),
		)
		for (const [error, key, value] of [
			[registry, '--variant[0]', variant],
			[selected, '--state', state],
			[project, 'test.provide.variants[0].name', variant],
		] as const) {
			expect(error).toMatchObject({
				message: expect.stringContaining(`${key}: received ${preview(value)}`),
			})
			expect(error).toMatchObject({ message: expect.stringContaining('expected ') })
			expect(error).toMatchObject({
				message: expect.stringMatching(/valid candidates: \["|valid values come from/u),
			})
		}
	})
	it('names and caps the invalid variant value at its argument key', () => {
		const value = 'bad\n' + 'x'.repeat(200)
		const fault = captureError(() =>
			readCaptureArguments(['all', '--variant', value], 'journey', process.cwd(), 'vite.config.ts'),
		)
		expect(fault).toMatchObject({ code: 'USAGE' })
		if (!(fault instanceof Error)) throw new Error('Missing refusal')
		expect(fault.message).toContain('--variant[0]')
		expect(fault.message).toContain(preview(value))
		expect(fault.message).toContain('expected')
		expect(fault.message).toContain('valid candidates')
		expect(fault.message).not.toContain(value)
	})
	it('reports every missing and unexpected root member with the indexed key path', () => {
		const fault = captureError(() =>
			readCapturePortfolios([{ typo: true, extra: 42 }], 'portfolios'),
		)
		if (!(fault instanceof Error)) throw new Error('Missing refusal')
		for (const text of [
			'portfolios[0]',
			'received object',
			'expected',
			'valid candidates',
			'missing: ["portfolio","directory","scoped"]',
			'unexpected: ["typo","extra"]',
		])
			expect(fault.message).toContain(text)
	})
	it('reports all absent bounded host fields in one refusal', () => {
		const fault = captureError(() =>
			readCaptureProject(
				createProjectFixture({
					provide: { directory: undefined, record: undefined, inputs: undefined },
				}),
			),
		)
		if (!(fault instanceof Error)) throw new Error('Missing refusal')
		for (const text of [
			'test.provide',
			'directory',
			'record',
			'inputs',
			'received',
			'expected',
			'valid candidates',
			'missing:',
			'unexpected:',
		])
			expect(fault.message).toContain(text)
	})
	it('reports every missing and unexpected description field', () => {
		const fault = captureError(() =>
			readCaptureDescription(
				{ extra: true, typo: 42 },
				{ id: 'a', nonce: 'b', config: 'vite.config.ts', parent: 1, pid: 2 },
			),
		)
		if (!(fault instanceof Error)) throw new Error('Missing refusal')
		for (const text of [
			'description',
			'received object',
			'expected',
			'valid candidates',
			'missing: ["version","id","nonce","config","parent","pid","projects"]',
			'unexpected: ["extra","typo"]',
		])
			expect(fault.message).toContain(text)
	})
	it('caps unknown selectors and names every declared candidate', () => {
		const selector = 'pages:' + 'bad\n'.repeat(100)
		const fault = describeCaptureSelectorFault(selector, ['pages', 'pages:mail']) ?? ''
		expect(fault).toContain('selector')
		expect(fault).toContain(preview(selector))
		expect(fault).toContain('valid candidates: ["all","pages","pages:mail"]')
		expect(fault).not.toContain(selector)
	})
})

describe('computeCaptureHash', () => {
	it.each(HASH_VECTORS)('matches the published SHA-256 digest of $text', ({ text, digest }) => {
		expect(computeCaptureHash(text)).toBe(digest)
		expect(computeCaptureHash(new TextEncoder().encode(text))).toBe(digest)
	})

	it('differs for a one-byte change', () => {
		expect(computeCaptureHash(Uint8Array.from([1, 2, 3]))).not.toBe(
			computeCaptureHash(Uint8Array.from([1, 2, 4])),
		)
	})
})

describe('normalizeSlashes', () => {
	it('replaces every backslash and leaves a portable path unchanged', () => {
		expect(normalizeSlashes('tmp\\captures\\states\\a.png')).toBe('tmp/captures/states/a.png')
		expect(normalizeSlashes('tmp/captures\\a.png')).toBe('tmp/captures/a.png')
		expect(normalizeSlashes('tmp/captures/a.png')).toBe('tmp/captures/a.png')
		expect(normalizeSlashes('')).toBe('')
	})
})

describe('readCaptureOptions', () => {
	it('retains repeated variants, standard equals values, and flag positions', () => {
		const parsed = readCaptureOptions(
			['--variant=wide', 'app', '--variant', 'phone', '--case=-draft'],
			CAPTURE_COMMAND_OPTIONS.journey,
			'Usage: capture journey <selector>',
		)
		expect(parsed.values).toEqual({ variant: ['wide', 'phone'], case: '-draft', bail: true })
		expect(parsed.positionals).toEqual(['app'])
		expect(
			parsed.tokens.filter((token) => token.kind === 'option').map((token) => token.name),
		).toEqual(['variant', 'variant', 'case'])
	})

	it('reads --no-bail as a false bail and its absence as the default true one', () => {
		const usage = 'Usage: capture journey <selector>'
		expect(
			readCaptureOptions(['app', '--no-bail'], CAPTURE_COMMAND_OPTIONS.journey, usage).values.bail,
		).toBe(false)
		expect(readCaptureOptions(['app'], CAPTURE_COMMAND_OPTIONS.journey, usage).values.bail).toBe(
			true,
		)
	})

	it.each([
		['journey', ['pages:mail', '--bail']],
		['capture', ['pages:mail', '--bail']],
		['registry', ['--bail']],
	] as const)('refuses the positive --bail form under %s, naming --no-bail', (command, argv) => {
		const error = captureError(() =>
			readCaptureOptions(argv, CAPTURE_COMMAND_OPTIONS[command], 'Usage: capture'),
		)
		expect(error).toMatchObject({
			code: 'USAGE',
			message: expect.stringContaining("'--bail'"),
		})
		expect(String(error)).toContain('--no-bail')
	})

	it.each([
		['--plan', '--plan'],
		['--plan=true'],
		['--case=', 'app'],
		['--config', ''],
		['--case', '-draft'],
		['--case=a', '--case', 'b'],
		['--', 'app'],
		['app', '--'],
		['--unknown=value'],
		['app', '--no-plan'],
		['app', '--no-case'],
		['app', '--bail', '--no-bail'],
		['app', '--no-bail', '--no-bail'],
		['app', '--no-bail=1'],
		['app', '--bail=1'],
	])('refuses ambiguous or malformed options %j with command usage', (...argv) => {
		const error = captureError(() =>
			readCaptureOptions(
				argv,
				CAPTURE_COMMAND_OPTIONS.journey,
				'Usage: capture journey <selector>',
			),
		)
		expect(error).toMatchObject({
			code: 'USAGE',
			message: expect.stringContaining('Usage: capture journey <selector>'),
		})
	})
})

describe('buildCaptureDigest', () => {
	it('sorts patterns and files and ignores the order they arrive in', () => {
		const first = buildCaptureDigest(['b/**', 'a/**'], {
			'b.ts': FIXTURE_HASH,
			'a.ts': 'c'.repeat(64),
		})
		const second = buildCaptureDigest(['a/**', 'b/**'], {
			'a.ts': 'c'.repeat(64),
			'b.ts': FIXTURE_HASH,
		})
		expect(first.patterns).toEqual(['a/**', 'b/**'])
		expect(Object.keys(first.files)).toEqual(['a.ts', 'b.ts'])
		expect(first).toEqual(second)
		expect(first.digest).toMatch(/^[a-f0-9]{64}$/u)
	})

	it('changes when a pattern, a path, or a hash changes', () => {
		const base = buildCaptureDigest(['a/**'], { 'a.ts': FIXTURE_HASH }).digest
		expect(buildCaptureDigest(['b/**'], { 'a.ts': FIXTURE_HASH }).digest).not.toBe(base)
		expect(buildCaptureDigest(['a/**'], { 'b.ts': FIXTURE_HASH }).digest).not.toBe(base)
		expect(buildCaptureDigest(['a/**'], { 'a.ts': 'c'.repeat(64) }).digest).not.toBe(base)
		expect(buildCaptureDigest(['a/**'], {}).digest).not.toBe(base)
	})

	it('digests an empty population', () => {
		expect(buildCaptureDigest([], {})).toMatchObject({ patterns: [], files: {} })
	})
})

describe('filterCaptureInputs and computeCaptureMatchKey', () => {
	// The cost map's population: 131 owners, each attributed to its own file, one shared file,
	// and one test glob, over 310 input files.
	const parts = Array.from({ length: 131 }, (_, index) => `src/parts/part-${index}.ts`)
	const population = buildCaptureDigest(
		INPUTS,
		Object.fromEntries(
			[
				...parts,
				...Array.from({ length: 174 }, (_, index) => `src/filler/file-${index}.ts`),
				'src/mail/view.ts',
				'src/board/view.ts',
				'src/shared/theme.ts',
				'behavior/journeys.ts',
				'fixture with spaces.config.ts',
			].map((path) => [path, FIXTURE_HASH]),
		),
	)
	const edges = buildCaptureDigest(
		['**'],
		Object.fromEntries(
			[
				'src/a.ts',
				'src/b.md',
				'src/c.ts',
				'src/d.ts',
				'src/a1.ts',
				'src/.hidden.ts',
				'src/.dir/a.ts',
				'src/x/y/a.ts',
				'src/',
				'src/a.ts/',
				'src//a.ts',
				'./src/a.ts',
				'src/x/../a.ts',
				'SRC/A.TS',
				'a.ts',
				'.git/x',
				'src/parts/part-1.ts',
				win32.join('src', 'a.ts'),
				win32.join('src', 'x', 'a.ts'),
			].map((path) => [path, FIXTURE_HASH]),
		),
	)
	const lists = [
		...parts.map((part) => [part]),
		['src/shared/theme.ts'],
		['behavior/**'],
		INPUTS,
		...[
			'**',
			'src/**',
			'src/*.ts',
			'src/**/a.ts',
			'**/*.ts',
			'*.ts',
			'src/a.ts',
			'src/a.ts/',
			'src/{a,b}.ts',
			'src/a{1..3}.ts',
			'src/[a-c].ts',
			'src/[!a-c].ts',
			'src/+(a|b).ts',
			'src/.*',
		].map((pattern) => [pattern]),
		['src/{a,b}.ts', '**/*.ts'],
	]
	const wide = buildCaptureDigest(['src/**'], {
		'src/a.ts': FIXTURE_HASH,
		'src/b.ts': FIXTURE_HASH,
	})
	const narrow = buildCaptureDigest(['src/**'], { 'src/b.ts': FIXTURE_HASH })

	it('answers as matchesGlob over the cost map population and edge paths, leaving its arguments unchanged', () => {
		const before = JSON.stringify([population, edges, lists])
		const answers = [population, edges].flatMap((inputs) =>
			lists.map((patterns) => ({
				actual: [...filterCaptureInputs(inputs, patterns)],
				expected: Object.keys(inputs.files).filter((path) =>
					patterns.some((pattern) => matchesGlob(path, pattern)),
				),
			})),
		)
		expect(answers.map(({ actual }) => actual)).toEqual(answers.map(({ expected }) => expected))
		expect(answers.filter(({ expected }) => expected.length > 0).length).toBeGreaterThan(
			lists.length,
		)
		expect(JSON.stringify([population, edges, lists])).toBe(before)
		expect([...filterCaptureInputs(wide, ['src/**'])]).toEqual(['src/a.ts', 'src/b.ts'])
		expect([...filterCaptureInputs(narrow, ['src/**'])]).toEqual(['src/b.ts'])
		expect([...filterCaptureInputs(narrow, ['src/a.ts'])]).toEqual([])
		expect([...filterCaptureInputs(wide, [])]).toEqual([])
	})

	it('keys a list in any order alike within one population and apart across populations', () => {
		const keys = [population, edges].flatMap((inputs) =>
			lists.map((patterns) => ({
				first: computeCaptureMatchKey(inputs, patterns),
				second: computeCaptureMatchKey(inputs, patterns.toReversed()),
			})),
		)
		expect(keys.every(({ first, second }) => first === second)).toBe(true)
		expect(new Set(keys.map(({ first }) => first)).size).toBe(
			2 * new Set(lists.map((list) => list.toSorted().join('\n'))).size,
		)
		expect(computeCaptureMatchKey(wide, ['src/**'])).not.toBe(
			computeCaptureMatchKey(narrow, ['src/**']),
		)
		expect(computeCaptureMatchKey(wide, ['src/a.ts', 'src/b.ts'])).toBe(
			computeCaptureMatchKey(wide, ['src/b.ts', 'src/a.ts']),
		)
	})
})

describe('buildCaptureLookupJournal and readCaptureLookups', () => {
	const file = 'tmp/captures/states/lookups.json'

	it('stores a shared input map once and reads every lookup back from serialized bytes', () => {
		const inputs = Object.fromEntries(
			Array.from({ length: 309 }, (_, index) => [`src/input-${index}.ts`, FIXTURE_HASH]),
		)
		const lookups = Array.from({ length: 1400 }, (_, index) =>
			createLookupFixture({ case: `case ${index}`, inputs }),
		)
		const journal = buildCaptureLookupJournal(lookups, [], FIXTURE_HASH)
		const text = JSON.stringify(journal)
		const decoded: unknown = parseJSON(text)
		if (!isCaptureLookupJournal(decoded)) throw new Error('Invalid serialized lookup journal')
		expect(Object.values(decoded.populations)).toEqual([inputs])
		expect(text.match(/"src\/input-0.ts"/gu)).toHaveLength(1)
		expect(decoded.lookups).toHaveLength(lookups.length)
		expect(new Set(decoded.lookups.map((entry) => entry.inputs)).size).toBe(1)
		expect(decoded.manifest).toBe(FIXTURE_HASH)
		const expanded = readCaptureLookups(decoded, file)
		expect(expanded).toEqual(lookups)
		expect(expanded.every((entry) => entry.inputs === expanded[0]?.inputs)).toBe(true)
	})

	it('deduplicates equal maps in different orders and retains genuinely different populations', () => {
		const inputs = { 'src/a.ts': FIXTURE_HASH, 'src/b.ts': 'b'.repeat(64) }
		const lookups = [
			createLookupFixture({ case: 'first', inputs }),
			createLookupFixture({
				case: 'second',
				inputs: Object.fromEntries(Object.entries(inputs).reverse()),
			}),
			createLookupFixture({ case: 'changed', inputs: { ...inputs, 'src/a.ts': 'c'.repeat(64) } }),
			createLookupFixture({ case: 'removed', inputs: { 'src/a.ts': FIXTURE_HASH } }),
		]
		const journal = buildCaptureLookupJournal(lookups, [])
		expect(Object.keys(journal.populations)).toHaveLength(3)
		expect(readCaptureLookups(journal, file)).toEqual(lookups)
		expect(journal.manifest).toBeUndefined()
	})

	it('preserves empty lookup collections without inventing an input population', () => {
		const journal = buildCaptureLookupJournal([], [])
		expect(journal).toEqual({
			version: CAPTURE_VERSION,
			populations: {},
			lookups: [],
			collections: [],
		})
		expect(isCaptureLookupJournal(journal)).toBe(true)
		expect(readCaptureLookups(journal, file)).toEqual([])
	})

	it('refuses an unknown input reference with the journal path and the digest named', () => {
		const journal = buildCaptureLookupJournal([createLookupFixture()], [])
		const unknown = { ...journal, populations: {} }
		expect(isCaptureLookupJournal(unknown)).toBe(true)
		expect(() => readCaptureLookups(unknown, file)).toThrow(
			`Lookup journal at ${file} names an unknown inputs digest: ${journal.lookups[0]?.inputs}`,
		)
	})

	it('refuses a stored map whose bytes no longer match its digest, naming the journal path', () => {
		const journal = buildCaptureLookupJournal([createLookupFixture()], [])
		const altered = {
			...journal,
			populations: Object.fromEntries(
				Object.keys(journal.populations).map((digest) => [
					digest,
					{ 'src/altered.ts': FIXTURE_HASH },
				]),
			),
		}
		expect(isCaptureLookupJournal(altered)).toBe(true)
		expect(() => readCaptureLookups(altered, file)).toThrow(
			`Lookup journal at ${file} stores a population that does not hash to its key`,
		)
	})
})

describe('readCaptureLookupJournal', () => {
	const file = 'tmp/captures/states/lookups.json'
	const journal = buildCaptureLookupJournal([createLookupFixture()], [], FIXTURE_HASH)

	it('admits a journal of this version unchanged', () => {
		expect(readCaptureLookupJournal(journal, file)).toBe(journal)
	})

	it.each([
		[
			'the version-1 journal capture 0.0.9 wrote',
			1,
			{ ...journal, version: 1, populations: undefined, inputs: journal.populations },
		],
		['a later version', 3, { ...journal, version: 3 }],
	])(
		'refuses %s with the removal and the refresh commands before its schema',
		(_title, version, value) => {
			const error = captureError(() => readCaptureLookupJournal(value, file))
			expect(isCaptureError(error) && error.code).toBe('EVIDENCE')
			expect(error).toHaveProperty(
				'message',
				`Lookup journal version ${String(version)} at ${file} is not version ${String(CAPTURE_VERSION)}, and no other version is converted. Remove ${file}, then refresh explicitly with: capture registry, then capture frames all`,
			)
		},
	)

	it.each([
		['no version', { ...journal, version: undefined }],
		['a text version', { ...journal, version: String(CAPTURE_VERSION) }],
		['no population table', { ...journal, populations: undefined }],
		['no document', null],
	])('refuses %s as an invalid schema naming the file', (_title, value) => {
		const error = captureError(() => readCaptureLookupJournal(value, file))
		expect(isCaptureError(error) && error.code).toBe('EVIDENCE')
		expect(error).toHaveProperty('message', `Invalid lookup journal schema: ${file}`)
	})
})

describe('requireCaptureVersion', () => {
	const file = 'tmp/captures/states/registry.json'
	const removal = [file, 'tmp/captures/states/manifest.json', 'tmp/captures/states/lookups.json']

	it.each([
		['this version', { version: CAPTURE_VERSION }],
		['no version', {}],
		['a text version', { version: '1' }],
		['no record', [1]],
		['no document', undefined],
	])('passes %s, leaving the schema check to name it', (_title, value) => {
		expect(requireCaptureVersion(value, 'Registry', file, removal)).toBeUndefined()
	})

	it.each([0, 1, 3, 2.5])(
		'refuses version %j with every removal and the refresh commands',
		(version) => {
			const error = captureError(() =>
				requireCaptureVersion({ version }, 'Registry', file, removal),
			)
			expect(isCaptureError(error) && error.code).toBe('EVIDENCE')
			expect(isCaptureError(error) && error.context).toEqual({ file, version })
			expect(error).toHaveProperty(
				'message',
				`Registry version ${String(version)} at ${file} is not version ${String(CAPTURE_VERSION)}, and no other version is converted. Remove ${file}, tmp/captures/states/manifest.json, and tmp/captures/states/lookups.json, then refresh explicitly with: capture registry, then capture frames all`,
			)
		},
	)

	it('recognizes its own refusal and no other error', () => {
		const refusal = captureError(() =>
			requireCaptureVersion({ version: 1 }, 'Registry', file, [file]),
		)
		expect(matchesCaptureVersionRefusal(refusal)).toBe(true)
		expect(
			matchesCaptureVersionRefusal(
				new CaptureError('Invalid', { code: 'EVIDENCE', context: { file } }),
			),
		).toBe(false)
		expect(
			matchesCaptureVersionRefusal(
				new CaptureError('Invalid', { code: 'HOST', context: { file, version: 1 } }),
			),
		).toBe(false)
		expect(
			matchesCaptureVersionRefusal(
				new CaptureError('Invalid', { code: 'EVIDENCE', context: { version: 1 } }),
			),
		).toBe(false)
		expect(matchesCaptureVersionRefusal(new CaptureError('Invalid', { code: 'EVIDENCE' }))).toBe(
			false,
		)
		expect(matchesCaptureVersionRefusal(Object.assign(new Error('x'), { code: 'EVIDENCE' }))).toBe(
			false,
		)
		expect(matchesCaptureVersionRefusal(undefined)).toBe(false)
	})

	it('classifies a registry read failure as REGISTRY and passes a version refusal and every other condition through', () => {
		const version = captureError(() =>
			requireCaptureVersion({ version: 1 }, 'Registry', file, [file]),
		)
		const selection = new CaptureError('Unknown portfolio: x', { code: 'SELECTION' })
		const containment = new CaptureError('outside', { code: 'CONTAINMENT' })
		expect([version, selection, containment].map(resolveCaptureRegistryFault)).toEqual([
			version,
			selection,
			containment,
		])
		const evidence = new CaptureError('Invalid accepted registry schema or digest', {
			code: 'EVIDENCE',
		})
		const io = new Error('EACCES: permission denied')
		const resolved = [evidence, io, 'unreadable'].map(resolveCaptureRegistryFault)
		expect(
			resolved.map((error) =>
				isCaptureError(error) ? [error.code, error.message, error.cause] : undefined,
			),
		).toEqual([
			['REGISTRY', 'Invalid accepted registry schema or digest', evidence],
			['REGISTRY', 'EACCES: permission denied', io],
			['REGISTRY', 'unreadable', 'unreadable'],
		])
	})

	it('joins two removals with and and one alone', () => {
		expect(() =>
			requireCaptureVersion({ version: 1 }, 'Manifest', file, [file, 'its lookup journal']),
		).toThrow(`Remove ${file} and its lookup journal, then refresh`)
		expect(() => requireCaptureVersion({ version: 1 }, 'Manifest', file, [file])).toThrow(
			`Remove ${file}, then refresh`,
		)
	})
})

describe('collectCaptureProducers and requireCaptureProducer', () => {
	const inbox = createDestinationFixture()
	const board = createDestinationFixture({
		state: 'board',
		variant: 'dark-390',
		file: 'tmp/captures/states/pages/board--dark-390.png',
	})
	const snapshot = {
		file: 'tmp/captures/states/runs/run-1/selected/dark-390.json',
		image: { digest: FIXTURE_HASH, size: 1, modified: 0 },
		changed: 0,
	}
	const registry = createRegistryFixture({
		receipts: [createReceiptFixture({ variant: 'light-390', registry: [inbox] })],
	})
	const runs = [
		{ file: snapshot, run: createRunFixture({ variant: 'dark-390', registry: [board] }) },
		{ file: snapshot, run: createRunFixture({ variant: 'light-390', registry: [inbox] }) },
	]

	it('maps each destination to its distinct producing variants across receipts and runs', () => {
		const producers = collectCaptureProducers({ registry, runs })
		expect([...producers.values()]).toEqual([['light-390'], ['dark-390']])
		expect(requireCaptureProducer(inbox, producers)).toBe('light-390')
		expect(requireCaptureProducer(board, producers)).toBe('dark-390')
		expect(
			collectCaptureProducers({ registry: { ...registry, receipts: [] }, runs: [] }).size,
		).toBe(0)
	})

	it.each([
		[
			'a destination two variants produce',
			[
				...runs,
				{ file: snapshot, run: createRunFixture({ variant: 'light-1280', registry: [board] }) },
			],
		],
		['a destination no variant produces', runs.slice(1)],
	])('refuses %s', (_title, entries) => {
		const error = captureError(() =>
			requireCaptureProducer(board, collectCaptureProducers({ registry, runs: entries })),
		)
		expect(isCaptureError(error) && error.code).toBe('EVIDENCE')
		expect(error).toHaveProperty('message', 'Destination has no unique producing variant')
	})
})

describe('computeCaptureTableKey, buildCaptureTable, readCaptureTable, and requireCaptureTableEntry', () => {
	const files = { 'src/table/b.ts': 'b'.repeat(64), 'src/table/a.ts': FIXTURE_HASH }
	const subject = 'Manifest at tmp/captures/states/manifest.json'

	it('keys a map by its digest over no patterns, once per map, and shares the key of an equal map', () => {
		const memo = new Map()
		const key = computeCaptureTableKey(files, memo)
		expect(key).toBe(buildCaptureDigest([], files).digest)
		expect(computeCaptureTableKey(files, memo)).toBe(key)
		expect(memo.size).toBe(1)
		expect(computeCaptureTableKey(Object.fromEntries(Object.entries(files).reverse()), memo)).toBe(
			key,
		)
		expect(computeCaptureTableKey({ 'src/table/a.ts': FIXTURE_HASH }, memo)).not.toBe(key)
		expect(computeCaptureTableKey({}, memo)).toBe(buildCaptureDigest([], {}).digest)
	})

	it('builds the table of each distinct ordered map under its key, in first-seen order', () => {
		const memo = new Map()
		const first = computeCaptureTableKey(files, memo)
		const empty = computeCaptureTableKey({}, memo)
		computeCaptureTableKey(Object.fromEntries(Object.entries(files).reverse()), memo)
		const table = buildCaptureTable(memo)
		expect(Object.keys(table)).toEqual([first, empty])
		expect(Object.keys(table[first] ?? {})).toEqual(['src/table/a.ts', 'src/table/b.ts'])
		expect(table[empty]).toEqual({})
		expect(readCaptureTable(table, subject)).toEqual(
			new Map([
				[first, buildCaptureDigest([], files).files],
				[empty, {}],
			]),
		)
		expect(buildCaptureTable(new Map())).toEqual({})
	})

	it('reads a table whose maps hash to their keys and refuses an altered map with its key named', () => {
		const key = buildCaptureDigest([], files).digest
		expect(readCaptureTable({ [key]: files }, subject)).toEqual(new Map([[key, files]]))
		expect(readCaptureTable({}, subject).size).toBe(0)
		expect(() => readCaptureTable({ [key]: { 'src/table/a.ts': FIXTURE_HASH } }, subject)).toThrow(
			`${subject} stores a population that does not hash to its key: ${key}`,
		)
		const first = { 'src/table/c.ts': FIXTURE_HASH }
		const later = buildCaptureDigest([], first).digest
		expect(() =>
			readCaptureTable({ [later]: first, [key]: { 'src/table/a.ts': FIXTURE_HASH } }, subject),
		).toThrow(`${subject} stores a population that does not hash to its key: ${key}`)
	})

	it('returns the map a key names and refuses a key the table does not hold', () => {
		const key = buildCaptureDigest([], files).digest
		const table = new Map([[key, files]])
		expect(requireCaptureTableEntry(table, key, subject, 'inputs')).toBe(files)
		const error = captureError(() =>
			requireCaptureTableEntry(table, 'd'.repeat(64), subject, 'inputs'),
		)
		expect(isCaptureError(error) && error.code).toBe('EVIDENCE')
		expect(error).toHaveProperty(
			'message',
			`${subject} names an unknown inputs digest: ${'d'.repeat(64)}`,
		)
	})
})

describe('buildCaptureManifestDocument and readCaptureManifest', () => {
	const file = 'tmp/captures/states/manifest.json'
	const shared = { 'src/shared/theme.ts': 'b'.repeat(64), 'src/shared/index.ts': FIXTURE_HASH }
	const inputs = { 'src/input/view.ts': FIXTURE_HASH, 'src/input/list.ts': 'c'.repeat(64) }
	const manifest = {
		...createManifestFixture(),
		entries: Object.fromEntries(
			['inbox', 'reader', 'details'].map((state) => [
				`pages/${state}--light-390.png`,
				createStampFixture({
					state,
					file: `tmp/captures/states/pages/${state}--light-390.png`,
					// Each stamp holds its own copy, as a manifest parsed from JSON does.
					shared: { patterns: ['src/shared/**'], files: { ...shared }, digest: FIXTURE_HASH },
				}),
			]),
		),
		lookups: ['first', 'second'].map((name) =>
			createLookupFixture({ case: name, inputs: { ...inputs } }),
		),
		collections: [
			{
				...CAPTURE_COLLECTION_FIXTURE,
				inputs: { patterns: ['src/**'], files: { ...inputs }, digest: FIXTURE_HASH },
			},
		],
	}
	const document = buildCaptureManifestDocument(manifest)
	const unknown = 'd'.repeat(64)

	it('stores each distinct map once under its digest and reads back the manifest it was built from', () => {
		const text = JSON.stringify(document)
		const decoded: unknown = parseJSON(text)
		if (!isCaptureManifestDocument(decoded)) throw new Error('Invalid serialized manifest document')
		expect(Object.keys(decoded.populations).toSorted()).toEqual(
			[buildCaptureDigest([], shared).digest, buildCaptureDigest([], inputs).digest].toSorted(),
		)
		expect(text.match(/"src\/shared\/theme.ts"/gu)).toHaveLength(1)
		expect(text.match(/"src\/input\/view.ts"/gu)).toHaveLength(1)
		expect(Object.values(decoded.entries).map((stamp) => stamp.shared.files)).toEqual(
			Array.from({ length: 3 }, () => buildCaptureDigest([], shared).digest),
		)
		const expanded = readCaptureManifest(decoded, file)
		expect(expanded).toEqual(manifest)
		const stamps = Object.values(expanded.entries)
		expect(stamps.every((stamp) => stamp.shared.files === stamps[0]?.shared.files)).toBe(true)
		expect(expanded.lookups[1]?.inputs).toBe(expanded.lookups[0]?.inputs)
		expect(expanded.collections?.[0]?.inputs.files).toBe(expanded.lookups[0]?.inputs)
	})

	it('keeps an absent collection list absent and an empty manifest empty', () => {
		const { collections: _collections, ...bare } = manifest
		const stored = buildCaptureManifestDocument(bare)
		expect(stored).not.toHaveProperty('collections')
		expect(readCaptureManifest(stored, file)).toEqual(bare)
		const empty = { ...bare, entries: {}, lookups: [] }
		expect(buildCaptureManifestDocument(empty)).toEqual({ ...empty, populations: {} })
		expect(readCaptureManifest(buildCaptureManifestDocument(empty), file)).toEqual(empty)
	})

	it.each([
		['the shared map', shared],
		['the input map', inputs],
	])(
		'refuses a table entry whose content does not hash to its key, naming the manifest path: %s',
		(_title, files) => {
			const key = buildCaptureDigest([], files).digest
			const altered = {
				...document,
				populations: {
					...document.populations,
					[key]: { ...files, 'src/table/added.ts': FIXTURE_HASH },
				},
			}
			expect(isCaptureManifestDocument(altered)).toBe(true)
			expect(() => readCaptureManifest(altered, file)).toThrow(
				`Manifest at ${file} stores a population that does not hash to its key: ${key}`,
			)
		},
	)

	it.each([
		[
			'a stamp shared map',
			'shared.files',
			{
				...document,
				entries: Object.fromEntries(
					Object.entries(document.entries).map(([key, stamp]) => [
						key,
						{ ...stamp, shared: { ...stamp.shared, files: unknown } },
					]),
				),
			},
		],
		[
			'a lookup input map',
			'inputs',
			{ ...document, lookups: document.lookups.map((lookup) => ({ ...lookup, inputs: unknown })) },
		],
		[
			'a collection input map',
			'inputs.files',
			{
				...document,
				collections: document.collections?.map((receipt) => ({
					...receipt,
					inputs: { ...receipt.inputs, files: unknown },
				})),
			},
		],
	])(
		'refuses %s that names an unknown digest, naming the manifest path, the field, and the digest',
		(_title, field, value) => {
			expect(isCaptureManifestDocument(value)).toBe(true)
			const error = captureError(() => readCaptureManifest(value, file))
			expect(isCaptureError(error) && error.code).toBe('EVIDENCE')
			expect(error).toHaveProperty(
				'message',
				`Manifest at ${file} names an unknown ${field} digest: ${unknown}`,
			)
		},
	)

	it.each([
		['the expanded manifest an earlier release wrote', { ...createManifestFixture(), version: 1 }],
		['a version-1 document', { ...document, version: 1 }],
		['a later version', { ...document, version: 3 }],
	])('refuses %s with the refresh commands', (_title, value) => {
		const error = captureError(() => readCaptureManifest(value, file))
		expect(isCaptureError(error) && error.code).toBe('EVIDENCE')
		expect(error).toHaveProperty(
			'message',
			`Manifest version ${String(value.version)} at ${file} is not version ${String(CAPTURE_VERSION)}, and no other version is converted. Remove ${file} and its lookup journal, then refresh explicitly with: capture registry, then capture frames all`,
		)
	})

	it.each([
		['an empty record', {}],
		['an expanded manifest of the current version', createManifestFixture()],
		['a document with no table', { ...document, populations: undefined }],
		[
			'a document with the table under its earlier name',
			{ ...document, populations: undefined, files: document.populations },
		],
		['a text version', { ...document, version: '2' }],
	])('refuses %s as an invalid schema', (_title, value) => {
		expect(() => readCaptureManifest(value, file)).toThrow(
			`Invalid inherited manifest schema: ${file}`,
		)
	})
})

describe('computeRegistryDigest', () => {
	const receipt = createReceiptFixture()
	const entries = receipt.registry
	const version = CAPTURE_VERSION
	const base = computeRegistryDigest({ version, receipts: [receipt], entries })

	it('is a SHA-256 identity that ignores the order of receipts and entries', () => {
		const other = createReceiptFixture({ variant: 'dark-390' })
		expect(base).toMatch(/^[a-f0-9]{64}$/u)
		expect(computeRegistryDigest({ version, receipts: [receipt, other], entries })).toBe(
			computeRegistryDigest({ version, receipts: [other, receipt], entries }),
		)
	})

	it('changes with a receipt field and the entry population', () => {
		expect(
			computeRegistryDigest({
				version,
				receipts: [createReceiptFixture({ time: '2026-10-29T09:00:00.000Z' })],
				entries,
			}),
		).not.toBe(base)
		expect(
			computeRegistryDigest({
				version,
				receipts: [createReceiptFixture({ inputs: { 'src/mail/view.ts': 'c'.repeat(64) } })],
				entries,
			}),
		).not.toBe(base)
		expect(computeRegistryDigest({ version, receipts: [receipt], entries: [] })).not.toBe(base)
	})
})

describe('buildCaptureRegistry', () => {
	it('imports an uncapped successful receipt with an unchanged report', () => {
		const input = createCaptureImportInput(createReceiptFixture(), createVitestFixture())
		const registry = buildCaptureRegistry([input])
		expect(registry.receipts).toEqual([input.receipt])
		expect(registry.entries).toEqual(input.receipt.registry)
		expect(registry.version).toBe(CAPTURE_VERSION)
		expect(registry.digest).toBe(
			computeRegistryDigest({
				version: registry.version,
				receipts: registry.receipts,
				entries: registry.entries,
			}),
		)
	})

	it.each([
		['a cap', { capped: true }],
		['a nonzero exit', { outcome: { code: 7, signal: null } }],
		['a signal', { outcome: { code: null, signal: 'SIGTERM' } }],
		['an incomplete receipt', { receipt: createReceiptFixture({ complete: false }) }],
	] as const)('refuses %s before importing', (_name, overrides) => {
		const failure = captureError(() =>
			buildCaptureRegistry([
				createCaptureImportInput(createReceiptFixture(), createVitestFixture(), overrides),
			]),
		)
		expect(failure).toMatchObject({
			message: 'Registry receipt requires an uncapped successful exit and unchanged report',
			code: 'EVIDENCE',
		})
		expect(isCaptureError(failure)).toBe(true)
	})

	it('refuses a report whose bytes changed after the receipt pinned them', () => {
		const input = createCaptureImportInput(createReceiptFixture(), createVitestFixture())
		expect(() => buildCaptureRegistry([{ ...input, report: `${input.report} ` }])).toThrow(
			'Registry receipt requires an uncapped successful exit and unchanged report',
		)
	})

	it('refuses an empty import, a repeated variant, and an unparsable report', () => {
		const input = createCaptureImportInput(createReceiptFixture(), createVitestFixture())
		expect(() => buildCaptureRegistry([])).toThrow('A registry requires complete-run receipts')
		expect(() => buildCaptureRegistry([input, input])).toThrow(
			'Duplicate complete receipt variants',
		)
		const broken = '{'
		expect(() =>
			buildCaptureRegistry([
				createCaptureImportInput(createReceiptFixture(), createVitestFixture(), {
					report: broken,
					receipt: createReceiptFixture({
						report: { file: 'tmp/report.json', digest: computeCaptureHash(broken) },
					}),
				}),
			]),
		).toThrow('Invalid or unsuccessful Vitest JSON report')
	})
})

describe('matchesCaptureSignature', () => {
	it('accepts the PNG signature and refuses a short or altered one', () => {
		expect(matchesCaptureSignature(PNG)).toBe(true)
		expect(matchesCaptureSignature(PNG.subarray(0, 8))).toBe(true)
		expect(matchesCaptureSignature(PNG.subarray(0, 7))).toBe(false)
		expect(matchesCaptureSignature(Buffer.concat([Buffer.from([0]), PNG.subarray(1)]))).toBe(false)
		expect(matchesCaptureSignature(new Uint8Array())).toBe(false)
	})
})

describe('predictCaptureByte', () => {
	it.each(PREDICTOR_CASES)(
		'selects $expected for left $left, up $up, corner $corner',
		({ left, up, corner, expected }) => {
			expect(predictCaptureByte(left, up, corner)).toBe(expected)
		},
	)
})

describe('unfilterCaptureRow', () => {
	it.each(UNFILTER_CASES)(
		'reconstructs filter $filter at $channels channels',
		({ filter, line, above, channels, expected }) => {
			expect([
				...unfilterCaptureRow(
					filter,
					Uint8Array.from(line),
					above === undefined ? undefined : Uint8Array.from(above),
					channels,
				),
			]).toEqual(expected)
		},
	)

	it('leaves its inputs unchanged', () => {
		const line = Uint8Array.from([1, 1, 1])
		const above = Uint8Array.from([5, 5, 5])
		unfilterCaptureRow(2, line, above, 1)
		expect([...line]).toEqual([1, 1, 1])
		expect([...above]).toEqual([5, 5, 5])
	})
})

describe('encodeCaptureWord', () => {
	it('encodes an unsigned integer as four big-endian bytes', () => {
		expect([...encodeCaptureWord(0)]).toEqual([0, 0, 0, 0])
		expect([...encodeCaptureWord(258)]).toEqual([0, 0, 1, 2])
		expect([...encodeCaptureWord(4294967295)]).toEqual([255, 255, 255, 255])
	})
})

describe('encodeCaptureChunk', () => {
	it('frames the closing chunk with the specification checksum', () => {
		expect([...encodeCaptureChunk('IEND', Buffer.alloc(0))]).toEqual([
			0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
		])
	})

	it('carries its payload between the length and the checksum', () => {
		const chunk = encodeCaptureChunk('IDAT', Buffer.from([1, 2, 3]))
		expect(chunk.readUInt32BE(0)).toBe(3)
		expect(chunk.toString('latin1', 4, 8)).toBe('IDAT')
		expect([...chunk.subarray(8, 11)]).toEqual([1, 2, 3])
		expect(chunk).toHaveLength(15)
	})
})

describe('readCaptureChunks', () => {
	it('returns the compressed-data chunks in order and skips every other chunk', () => {
		const chunks = readCaptureChunks(createPngBytes({ ...FILTERED_PICTURE, split: true }))
		expect(chunks).toHaveLength(2)
		expect([...inflateSync(Buffer.concat(chunks))]).toEqual(FILTERED_PICTURE.rows.flat())
	})

	it('refuses truncated, corrupt, and unterminated bytes', () => {
		const png = createPngBytes(FILTERED_PICTURE)
		expect(() => readCaptureChunks(png.subarray(0, 40))).toThrow('Truncated capture PNG')
		expect(() => readCaptureChunks(png.subarray(0, 46))).toThrow('Truncated capture PNG chunk')
		const corrupt = Buffer.from(png)
		corrupt[41] = (corrupt[41] ?? 0) ^ 1
		expect(() => readCaptureChunks(corrupt)).toThrow('Capture PNG checksum differs')
		expect(() => readCaptureChunks(Buffer.concat([png, Buffer.from([0])]))).toThrow(
			'Invalid capture PNG closing chunk',
		)
	})

	it('reads a chain of more chunks than a call stack holds frames', () => {
		const payload = Buffer.from([7, 8, 9])
		const bytes = Buffer.concat([
			Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
			encodeCaptureChunk('IHDR', Buffer.alloc(13)),
			...Array.from({ length: 100_000 }, (_, index) =>
				encodeCaptureChunk(
					index < 50_000 ? 'tEXt' : 'IDAT',
					index < 50_000 ? Buffer.alloc(0) : payload,
				),
			),
			encodeCaptureChunk('IEND', Buffer.alloc(0)),
		])
		const chunks = readCaptureChunks(bytes)
		expect(chunks).toHaveLength(50_000)
		expect(chunks.every((chunk) => chunk.equals(payload))).toBe(true)
	})
})

describe('scanCaptureChunks', () => {
	// The header offsets follow from the chunk lengths: 8, then 8 + 12 + 13, then 33 + 12 + 5, then 50 + 12.
	const bytes = Buffer.concat([
		Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
		encodeCaptureChunk('IHDR', Buffer.alloc(13)),
		encodeCaptureChunk('tEXt', Buffer.alloc(5)),
		encodeCaptureChunk('IDAT', Buffer.alloc(0)),
		encodeCaptureChunk('IEND', Buffer.alloc(0)),
	])

	it('returns each checked header offset in order and stops after the closing chunk', () => {
		expect(scanCaptureChunks(bytes, 8, 4)).toEqual([8, 33, 50, 62])
		expect(scanCaptureChunks(bytes, 33, 4)).toEqual([33, 50, 62])
		// The encoder writes a 13-byte header chunk and a 12-byte compressed stream for one pixel.
		expect(
			scanCaptureChunks(
				encodeCapturePicture({ width: 1, height: 1, pixels: Uint8Array.from([1, 2, 3]) }),
				8,
				Infinity,
			),
		).toEqual([8, 33, 57])
	})

	it('reads at most the count it is given', () => {
		expect(scanCaptureChunks(bytes, 8, 2)).toEqual([8, 33])
		expect(scanCaptureChunks(bytes, 8, 3.5)).toEqual([8, 33, 50])
		expect([0, -1, Number.NaN].map((count) => scanCaptureChunks(bytes, 8, count))).toEqual([
			[],
			[],
			[],
		])
	})

	it('ends an infinite or a very large count at the closing chunk', () => {
		expect(scanCaptureChunks(bytes, 8, Infinity)).toEqual([8, 33, 50, 62])
		expect(scanCaptureChunks(bytes, 8, 2 ** 40)).toEqual([8, 33, 50, 62])
	})

	it('refuses a chain that runs past its bytes, a bad checksum, and a bad closing chunk', () => {
		const corrupt = Buffer.from(bytes)
		// The text chunk's last type byte flips from `t` to `u`, so its stored checksum is stale.
		corrupt[40] = (corrupt[40] ?? 0) ^ 1
		expect(
			(
				[
					[bytes.subarray(0, 62), 8, Infinity],
					[bytes, Number.NaN, 1],
					[bytes.subarray(0, 48), 8, Infinity],
					[corrupt, 8, Infinity],
					[Buffer.concat([bytes, Buffer.from([0])]), 8, Infinity],
				] as const
			).map(([input, position, count]) => {
				const failure = captureError(() => scanCaptureChunks(input, position, count))
				return isCaptureError(failure) ? [failure.code, failure.message] : failure
			}),
		).toEqual([
			[
				'EVIDENCE',
				'Truncated capture PNG: no 12-byte chunk frame fits at offset 62 in 62 bytes; expected a whole offset from 8 with 12 bytes after it',
			],
			[
				'EVIDENCE',
				'Truncated capture PNG: no 12-byte chunk frame fits at offset NaN in 74 bytes; expected a whole offset from 8 with 12 bytes after it',
			],
			[
				'EVIDENCE',
				'Truncated capture PNG chunk: "tEXt" at offset 33 with length 5 ends at byte 50; expected it to end within the file\'s 48 bytes',
			],
			[
				'EVIDENCE',
				'Capture PNG checksum differs: "tEXu" at offset 33 with length 5 stores aab2a2f9; expected 61ee715c',
			],
			[
				'EVIDENCE',
				'Invalid capture PNG closing chunk: "IEND" at offset 62 with length 0 ends at byte 74 of 75; expected an empty IEND chunk that ends the file',
			],
		])
	})
})

describe('decodeCapturePicture', () => {
	// H1t
	it('bounds physical input at the RGBA encoding allowance before joining compressed chunks', () => {
		const maximum = 4 * CAPTURE_PNG_LIMITS.pixels + CAPTURE_PNG_LIMITS.side
		expect(CAPTURE_PNG_LIMITS.bytes).toBeGreaterThan(maximum)
		expect(CAPTURE_PNG_LIMITS.bytes).toBeLessThan(maximum * 1.25)
		const scratch = createScratch({ prefix: 'capture-h1t-byte-bound-' })
		try {
			const png = createPngBytes({ width: 1, height: 1, rows: [[0, 1, 2, 3]] })
			const padding = encodeCaptureChunk(
				'tEXt',
				Buffer.alloc(CAPTURE_PNG_LIMITS.bytes - png.length - 12),
			)
			writeFileSync(
				resolve(scratch.path, 'boundary.png'),
				Buffer.concat([png.subarray(0, 33), padding, png.subarray(33)]),
			)
			const bytes = readCaptureImage(resolve(scratch.path, 'boundary.png'))
			expect(bytes.length).toBe(CAPTURE_PNG_LIMITS.bytes)
			expect([...decodeCapturePicture(bytes).pixels]).toEqual([1, 2, 3])
			truncateSync(resolve(scratch.path, 'boundary.png'), CAPTURE_PNG_LIMITS.bytes + 1)
			expect(() => readCaptureImage(resolve(scratch.path, 'boundary.png'))).toThrow('file budget')
			const oversized = Buffer.alloc(CAPTURE_PNG_LIMITS.bytes + 1)
			expect(() => decodeCapturePicture(oversized)).toThrow('file budget')
		} finally {
			scratch.destroy()
		}
	})
	// H1s
	it('admits the pixel boundary and refuses a frame one pixel over', () => {
		expect(() =>
			decodeCapturePicture(createPngBytes({ width: 32768, height: 640, rows: [[0, 1, 2, 3]] })),
		).toThrow('scanline length differs')
		expect(() =>
			decodeCapturePicture(createPngBytes({ width: 2781, height: 7541, rows: [[0, 1, 2, 3]] })),
		).toThrow('pixel budget')
	})
	// H1s
	it('refuses the high-ratio full RGBA stream before inflation', () => {
		const width = 11585
		const height = 11585
		const png = Buffer.concat([
			Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
			encodeCaptureChunk(
				'IHDR',
				Buffer.concat([
					encodeCaptureWord(width),
					encodeCaptureWord(height),
					Buffer.from([8, 6, 0, 0, 0]),
				]),
			),
			encodeCaptureChunk('IDAT', deflateSync(Buffer.alloc((width * 4 + 1) * height))),
			encodeCaptureChunk('IEND', Buffer.alloc(0)),
		])
		expect(png.length).toBeLessThan(1024 * 1024)
		const started = performance.now()
		expect(() => decodeCapturePicture(png)).toThrow('pixel budget')
		expect(performance.now() - started).toBeLessThan(1000)
	}, 60_000)
	// H1r
	it('admits high-density full-page frames and many data chunks', () => {
		for (const [width, height] of [
			[2880, 6000],
			[1170, 15000],
		] as const) {
			const raw = Buffer.alloc((width * 4 + 1) * height)
			const png = Buffer.concat([
				Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
				encodeCaptureChunk(
					'IHDR',
					Buffer.concat([
						encodeCaptureWord(width),
						encodeCaptureWord(height),
						Buffer.from([8, 6, 0, 0, 0]),
					]),
				),
				encodeCaptureChunk('IDAT', deflateSync(raw)),
				encodeCaptureChunk('IEND', Buffer.alloc(0)),
			])
			expect(decodeCapturePicture(png)).toMatchObject({ width, height })
		}
	}, 60_000)
	// H1r
	it('admits a valid encoder stream split across many nonempty data chunks', () => {
		const png = encodeCapturePicture(createCaptureSolidPicture(128, 128, 42), false)
		const payload = png.subarray(41, png.length - 16)
		const chunks = Array.from({ length: Math.ceil(payload.length / 16) }, (_, index) =>
			encodeCaptureChunk('IDAT', payload.subarray(index * 16, (index + 1) * 16)),
		)
		expect(chunks.length).toBeGreaterThan(1024)
		expect(
			decodeCapturePicture(
				Buffer.concat([
					png.subarray(0, 33),
					...chunks,
					encodeCaptureChunk('IEND', Buffer.alloc(0)),
				]),
			),
		).toEqual(createCaptureSolidPicture(128, 128, 42))
	})
	it('refuses dimensions above the independent pixel budget before inflation', () => {
		const png = createPngBytes({ width: 32768, height: 641, rows: [[0, 1, 2, 3]] })
		expect(captureError(() => decodeCapturePicture(png))).toMatchObject({
			code: 'EVIDENCE',
			message:
				'Capture PNG exceeds the pixel budget: 32768 × 641 is 21004288 pixels; expected at most 20971520 pixels',
		})
		for (const height of [639, 640])
			expect(() =>
				decodeCapturePicture(createPngBytes({ width: 32768, height, rows: [[0, 1, 2, 3]] })),
			).toThrow('scanline length differs')
		const narrow = createPngBytes({ width: 1, height: 131_073, rows: [[0, 1, 2, 3]] })
		expect(captureError(() => decodeCapturePicture(narrow))).toMatchObject({
			code: 'EVIDENCE',
			message:
				'Capture PNG exceeds the dimension budget: 1 × 131073; expected at most 131072 pixels per side',
		})
		for (const height of [131_071, 131_072])
			expect(() =>
				decodeCapturePicture(createPngBytes({ width: 1, height, rows: [[0, 1, 2, 3]] })),
			).toThrow('scanline length differs')
	})

	it('admits valid PNGs with many ancillary chunks', () => {
		const png = createPngBytes({ width: 1, height: 1, rows: [[0, 1, 2, 3]] })
		const chunks = Array.from({ length: 1024 }, () => encodeCaptureChunk('tEXt', Buffer.alloc(0)))
		expect([
			...decodeCapturePicture(Buffer.concat([png.subarray(0, 33), ...chunks, png.subarray(33)]))
				.pixels,
		]).toEqual([1, 2, 3])
		const bounded = Buffer.concat([png.subarray(0, 33), ...chunks.slice(0, 1021), png.subarray(33)])
		expect([...decodeCapturePicture(bounded).pixels]).toEqual([1, 2, 3])
	})
	// H1r
	it('bounds file bytes before reading a sparse oversized image', () => {
		for (const size of [CAPTURE_PNG_LIMITS.bytes - 1, CAPTURE_PNG_LIMITS.bytes])
			expect(() => requireCaptureImageSize(size)).not.toThrow()
		expect(
			[CAPTURE_PNG_LIMITS.bytes + 1, -1, 0.5, Number.NaN].map((size) => {
				const failure = captureError(() => requireCaptureImageSize(size))
				return isCaptureError(failure) ? [failure.code, failure.message] : failure
			}),
		).toEqual(
			['100820584', '-1', '0.5', 'NaN'].map((size) => [
				'EVIDENCE',
				`Capture PNG size is outside the file budget: ${size} bytes; expected a whole number of bytes from 0 to 100820583`,
			]),
		)
		const scratch = createScratch({ prefix: 'capture-image-bound-' })
		try {
			scratch.write('huge.png', '')
			truncateSync(resolve(scratch.path, 'huge.png'), CAPTURE_PNG_LIMITS.bytes + 1)
			expect(() => readCaptureImage(resolve(scratch.path, 'huge.png'))).toThrow('file budget')
			scratch.write('small.png', 'small physical image bytes')
			expect(readCaptureImage(resolve(scratch.path, 'small.png')).toString('utf8')).toBe(
				'small physical image bytes',
			)
		} finally {
			scratch.destroy()
		}
	})
	it('reconstructs every filter type to the hand-worked pixels', () => {
		const picture = decodeCapturePicture(createPngBytes(FILTERED_PICTURE))
		expect([picture.width, picture.height]).toEqual([2, 4])
		expect([...picture.pixels]).toEqual(FILTERED_PICTURE.pixels)
	})

	it('joins a compressed stream split across several data chunks', () => {
		const picture = decodeCapturePicture(createPngBytes({ ...FILTERED_PICTURE, split: true }))
		expect([...picture.pixels]).toEqual(FILTERED_PICTURE.pixels)
	})

	it('drops the alpha channel of an RGBA image', () => {
		const picture = decodeCapturePicture(createPngBytes({ ...ALPHA_PICTURE, color: 6 }))
		expect([picture.width, picture.height]).toEqual([1, 2])
		expect([...picture.pixels]).toEqual(ALPHA_PICTURE.pixels)
	})

	it('fills all three channels from a grayscale sample, with or without alpha', () => {
		const gray = decodeCapturePicture(
			createPngBytes({ width: 2, height: 1, rows: [[0, 7, 9]], color: 0 }),
		)
		expect([gray.width, gray.height]).toEqual([2, 1])
		expect([...gray.pixels]).toEqual([7, 7, 7, 9, 9, 9])
		const alpha = decodeCapturePicture(
			createPngBytes({ width: 2, height: 1, rows: [[0, 7, 255, 9, 128]], color: 4 }),
		)
		expect([...alpha.pixels]).toEqual([7, 7, 7, 9, 9, 9])
		const filtered = decodeCapturePicture(
			createPngBytes({ width: 2, height: 1, rows: [[1, 7, 255, 2, 1]], color: 4 }),
		)
		expect([...filtered.pixels]).toEqual([7, 7, 7, 9, 9, 9])
	})

	it('reads a valid single-pixel grey-and-alpha file', () => {
		const picture = decodeCapturePicture(PNG)
		expect([picture.width, picture.height, picture.pixels.length]).toEqual([1, 1, 3])
	})

	it.each(CAPTURE_PNG_REFUSALS)('refuses %s', (_name, build, message) => {
		const failure = captureError(() => decodeCapturePicture(build()))
		expect(failure).toMatchObject({ message, code: 'EVIDENCE' })
	})

	it('refuses a stream that inflates past the declared length or is not deflate data', () => {
		const long = createPngBytes({ width: 1, height: 1, rows: [[0, 1, 2, 3, 4, 5, 6, 7]] })
		expect(captureError(() => decodeCapturePicture(long))).toMatchObject({
			message: expect.stringMatching(
				/^Capture PNG stream is corrupt or longer than declared: ".+" in \d+ compressed bytes; expected a zlib stream that inflates to at most 4 bytes$/u,
			),
			code: 'EVIDENCE',
		})
		const header = createPngBytes({ width: 1, height: 1, rows: [[0, 1, 2, 3]] }).subarray(0, 33)
		const garbage = Buffer.concat([
			header,
			encodeCaptureChunk('IDAT', Buffer.from([1, 2, 3, 4])),
			encodeCaptureChunk('IEND', Buffer.alloc(0)),
		])
		expect(captureError(() => decodeCapturePicture(garbage))).toMatchObject({
			code: 'EVIDENCE',
			cause: expect.any(Error),
		})
	})
})

describe('inflateCaptureStream', () => {
	it('inflates a stream within its declared length', () => {
		expect([...inflateCaptureStream(deflateSync(Buffer.from([1, 2, 3])), 3)]).toEqual([1, 2, 3])
	})

	it('refuses a longer stream and invalid data under one condition', () => {
		const streams = [deflateSync(Buffer.alloc(8)), Buffer.from([1, 2, 3])]
		// The zlib reason is the running Node's own text, so it is read from the same call here.
		const reasons = streams.map((stream) => {
			const failure = captureError(() => inflateSync(stream, { maxOutputLength: 3 }))
			return failure instanceof Error ? failure.message : String(failure)
		})
		expect(
			streams.map((stream) => {
				const failure = captureError(() => inflateCaptureStream(stream, 3))
				return isCaptureError(failure) ? [failure.code, failure.message] : failure
			}),
		).toEqual(
			streams.map((stream, index) => [
				'EVIDENCE',
				`Capture PNG stream is corrupt or longer than declared: ${preview(reasons[index])} in ${String(stream.length)} compressed bytes; expected a zlib stream that inflates to at most 3 bytes`,
			]),
		)
	})
})

describe('encodeCapturePicture', () => {
	const picture = {
		width: 3,
		height: 2,
		pixels: Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 250, 251, 252, 253, 254, 255, 0, 1, 2]),
	}

	it('round-trips through the decoder, compressed and stored', () => {
		for (const compressed of [true, false]) {
			const decoded = decodeCapturePicture(encodeCapturePicture(picture, compressed))
			expect([decoded.width, decoded.height]).toEqual([3, 2])
			expect([...decoded.pixels]).toEqual([...picture.pixels])
		}
	})

	it('opens with the signature and stores a flat picture larger than it compresses', () => {
		const flat = createCaptureSolidPicture(64, 64, 9)
		const compressed = encodeCapturePicture(flat)
		const stored = encodeCapturePicture(flat, false)
		expect(matchesCaptureSignature(compressed)).toBe(true)
		expect(compressed.length).toBeLessThan(stored.length)
	})

	it.each([
		['a zero width', { width: 0, height: 1, pixels: new Uint8Array() }],
		['a negative height', { width: 1, height: -1, pixels: new Uint8Array(3) }],
		['a fractional width', { width: 1.5, height: 1, pixels: new Uint8Array(3) }],
		['a pixel length that differs', { width: 2, height: 1, pixels: new Uint8Array(3) }],
	])('refuses %s', (_name, bad) => {
		expect(captureError(() => encodeCapturePicture(bad))).toMatchObject({
			message: 'Invalid capture picture dimensions',
			code: 'EVIDENCE',
		})
	})
})

describe('H1v ownership and path boundaries', () => {
	it('accepts contained supplied paths and refuses outside values as usage', () => {
		const scratch = createScratch({ prefix: 'capture-path-flag-' })
		try {
			expect(
				requireCaptureArgument(scratch.path, resolve(scratch.path, 'checks.ts'), '--checks'),
			).toBe(resolve(scratch.path, 'checks.ts'))
			expect(() =>
				requireCaptureArgument(scratch.path, resolve(scratch.path, '../checks.ts'), '--checks'),
			).toThrow(expect.objectContaining({ code: 'USAGE' }))
		} finally {
			scratch.destroy()
		}
	})
	it('recognizes each transient host error without treating permanent errors as contention', () => {
		for (const platform of ['win32', 'linux'] as const)
			for (const code of ['EPERM', 'EACCES', 'EBUSY', 'EMFILE'])
				expect(matchesCaptureTransient(Object.assign(new Error(code), { code }), platform)).toBe(
					platform === 'win32' || ['EBUSY', 'EMFILE'].includes(code),
				)
		for (const value of [
			new Error('no code'),
			Object.assign(new Error('unsupported'), { code: 'ENOTSUP' }),
			{ code: 'EBUSY' },
			null,
		])
			expect(matchesCaptureTransient(value)).toBe(false)
	})
	it('caps exact-case candidates and states the omitted count', () => {
		const text = describeCaptureFault(
			'--case',
			'unknown case',
			'a declared case',
			Array.from({ length: 200 }, (_, index) => `case-${String(index)}`),
		)
		expect(text).toContain('--case: received "unknown case"')
		expect(text).toContain('case-0')
		expect(text).not.toContain('case-199')
		expect(text).toMatch(/\d+ more/u)
	})
})

describe('sumCaptureRow', () => {
	// Sample `n` holds `n + 1`, and the bytes between samples hold 200, so a stray read shows.
	const pixels = Uint8Array.from({ length: 3 * 40 }, (_, index) =>
		index % 3 === 0 ? index / 3 + 1 : 200,
	)

	it.each(Array.from({ length: 40 }, (_, columns) => columns))(
		'sums %i samples three bytes apart, through every leaf width and split',
		(columns) => {
			expect(sumCaptureRow(pixels, 0, columns)).toBe((columns * (columns + 1)) / 2)
			expect(sumCaptureRow(pixels, 3, Math.max(0, columns - 1))).toBe(
				(columns * (columns + 1)) / 2 - (columns > 0 ? 1 : 0),
			)
		},
	)

	it('reads an index outside the bytes or a fractional index as 0', () => {
		expect(sumCaptureRow(Uint8Array.of(5, 0, 0, 7), 0, 3)).toBe(12)
		expect(sumCaptureRow(Uint8Array.of(5, 0, 0, 7), -3, 2)).toBe(5)
		expect(sumCaptureRow(pixels, 0.5, 12)).toBe(0)
		expect(sumCaptureRow(pixels, Number.NaN, 12)).toBe(0)
		// A count that passes both ends of the bytes reads every sample between them.
		expect(sumCaptureRow(Uint8Array.of(5, 0, 0, 7), -6, 9)).toBe(12)
		expect([Infinity, -Infinity].map((start) => sumCaptureRow(pixels, start, 12))).toEqual([0, 0])
	})

	it('sums nothing for a count of zero, a negative count, or NaN', () => {
		expect([0, -1, Number.NaN].map((columns) => sumCaptureRow(pixels, 0, columns))).toEqual([
			0, 0, 0,
		])
	})

	it('refuses an infinite count at any start', () => {
		const starts = [0, 3, -3, 0.5, Number.NaN, Infinity, -Infinity]
		const outcomes = [Uint8Array.of(1), pixels, Uint8Array.of(5, 0, 0, 7)].flatMap((bytes) =>
			starts.map((start) => {
				const error = captureError(() => sumCaptureRow(bytes, start, Infinity))
				return isCaptureError(error) ? [error.code, error.message] : error
			}),
		)
		expect(outcomes).toEqual(
			outcomes.map(() => [
				'EVIDENCE',
				'Capture sum columns must be a finite sample count, not Infinity',
			]),
		)
		expect(outcomes).toHaveLength(starts.length * 3)
	})
})

describe('sumCaptureBlock', () => {
	// A 13 × 11 picture of varied bytes, read against a direct sum over every row and column.
	const picture = {
		width: 13,
		height: 11,
		pixels: Uint8Array.from({ length: 13 * 11 * 3 }, (_, index) => (index * 7 + 3) % 251),
	}

	it.each(
		[0, 1, 2, 3, 5, 11].flatMap((rows) =>
			[0, 1, 4, 8, 9, 12].flatMap((columns) =>
				[
					{ top: 0, row: 0, left: 1 },
					{ top: 0, row: 0, left: 2 },
					{ top: 0, row: 1, left: 0 },
				].map(({ top, row, left }) => ({
					top,
					row,
					left,
					rows,
					columns,
					expected: Array.from({ length: rows }, (_, offset) => offset).reduce(
						(total, offset) =>
							Array.from({ length: columns }, (_, column) => column).reduce(
								(sum, column) =>
									sum +
									(picture.pixels[(top + row + offset) * picture.width * 3 + left + column * 3] ??
										0),
								total,
							),
						0,
					),
				})),
			),
		),
	)(
		'sums $rows rows of $columns samples from row $row at byte $left against a direct sum',
		({ top, row, left, rows, columns, expected }) => {
			expect(sumCaptureBlock(picture, top, left, row, rows, columns)).toBe(expected)
		},
	)

	it('counts the first row from top', () => {
		expect(sumCaptureBlock(picture, 2, 6, 2, 3, 2)).toBe(sumCaptureBlock(picture, 4, 6, 0, 3, 2))
		expect(sumCaptureBlock(picture, 2, 6, 2, 3, 2)).not.toBe(
			sumCaptureBlock(picture, 2, 6, 0, 3, 2),
		)
	})

	it('reads rows past the picture as 0 and a fractional row start as 0', () => {
		expect(sumCaptureBlock(picture, 10, 0, 0, 4, 1)).toBe(picture.pixels[10 * 13 * 3] ?? -1)
		expect(sumCaptureBlock(picture, 0.5, 0, 0, 2, 4)).toBe(0)
	})

	it('sums nothing for a NaN row count', () => {
		expect(sumCaptureBlock(picture, 0, 6, 0, Number.NaN, 2)).toBe(0)
	})

	it('sums exactly where the last row number is the largest safe integer', () => {
		const column = { width: 1, height: 3, pixels: Uint8Array.of(1, 0, 0, 10, 0, 0, 100, 0, 0) }
		const row = Number.MAX_SAFE_INTEGER - 2
		expect(sumCaptureBlock(column, -row, 0, row, 3, 1)).toBe(111)
		expect(sumCaptureBlock(column, 1 - row, 0, row, 2, 1)).toBe(110)
	})

	it('runs a sample count past the row across the following rows to the end of the bytes', () => {
		// Row `r` starts at byte `r * 39` and reads every third byte from there to the end.
		const suffixes = Array.from(new Array(11).keys(), (row) =>
			picture.pixels
				.subarray(row * 39)
				.filter((_, index) => index % 3 === 0)
				.reduce((sum, value) => sum + value, 0),
		)
		const [whole = -1] = suffixes
		// The picture holds 143 samples of each channel, so 200 samples pass the end of the bytes.
		expect(sumCaptureBlock(picture, 0, 0, 0, 1, 200)).toBe(whole)
		expect(sumCaptureBlock(picture, 0, 0, 0, 20, 200)).toBe(
			suffixes.reduce((sum, value) => sum + value),
		)
		// A row above the picture whose run reaches the bytes still counts what it reaches.
		expect(sumCaptureBlock(picture, -2, 0, 0, 3, 200)).toBe(whole * 3)
	})

	it('counts the one run of a zero-width picture once per row', () => {
		const flat = { width: 0, height: 0, pixels: Uint8Array.of(4, 0, 0, 5) }
		expect(sumCaptureBlock(flat, 0, 0, 0, 5, 2)).toBe(45)
	})

	it('sums more than 16 rows that start outside the bytes against a direct sum', () => {
		// A run of 1000 samples passes the end of the bytes from the lowest start, row -50 of width 13.
		const cases = [13, -13, 1, -1, 2.5, -2.5].flatMap((width) =>
			[-50, -4, 0, 5].flatMap((top) =>
				[17, 40.5].flatMap((rows) =>
					[1, 12, 40, 1000].map((columns) => ({
						picture: { ...picture, width },
						top,
						rows,
						columns,
					})),
				),
			),
		)
		expect(
			cases.map(({ picture: source, top, rows, columns }) =>
				sumCaptureBlock(source, top, 1, 0, rows, columns),
			),
		).toEqual(
			cases.map(({ picture: source, top, rows, columns }) =>
				Array.from(
					{ length: Math.ceil(rows) },
					(_, row) => (top + row) * (source.width * 3) + 1,
				).reduce(
					(total, start) =>
						Array.from(source.pixels.keys())
							.filter(
								(index) =>
									index >= start && (index - start) % 3 === 0 && (index - start) / 3 < columns,
							)
							.reduce((sum, index) => sum + (source.pixels[index] ?? 0), total),
					0,
				),
			),
		)
	})

	it('refuses an infinite row count', () => {
		const flat = { width: 0, height: 0, pixels: Uint8Array.of(4, 0, 0, 5) }
		const cases = [
			{ source: picture, top: 0, left: 6, row: 0, columns: 2 },
			{ source: picture, top: -4, left: 6, row: 1, columns: 2 },
			{ source: picture, top: Number.NaN, left: 6, row: 0, columns: 2 },
			{ source: picture, top: 0, left: 0, row: 0, columns: Infinity },
			{ source: flat, top: 0, left: 0, row: 0, columns: 2 },
			{ source: { ...flat, pixels: new Uint8Array(0) }, top: 0, left: 0, row: 0, columns: 2 },
			{
				source: { width: -2.5, height: 1, pixels: Uint8Array.of(0, 6, 0) },
				top: 0,
				left: 0,
				row: 0,
				columns: Infinity,
			},
		]
		expect(
			cases.map(({ source, top, left, row, columns }) => {
				const error = captureError(() => sumCaptureBlock(source, top, left, row, Infinity, columns))
				return isCaptureError(error) ? [error.code, error.message] : error
			}),
		).toEqual(
			cases.map(() => ['EVIDENCE', 'Capture sum rows must be a finite row count, not Infinity']),
		)
	})

	it('refuses an infinite sample count in a block of rows', () => {
		const top = -1501199875790166
		const fractional = { width: 1, height: 1, pixels: Uint8Array.of(7, 0, 0) }
		const negative = { width: -2.5, height: 1, pixels: Uint8Array.of(0, 6, 0) }
		const cases = [
			{ source: picture, top: 0, left: 0, row: 0, rows: 1 },
			{ source: picture, top: -2, left: 0, row: 0, rows: 3 },
			{
				source: { ...fractional, pixels: Uint8Array.of(1, 0, 0) },
				top: -(2 ** 40),
				left: 0,
				row: 0,
				rows: 2 ** 40,
			},
			...[0, 1, 2, 3].map((row) => ({ source: fractional, top, left: 0.5, row, rows: 1 })),
			{ source: fractional, top, left: 0.5, row: 0, rows: 4 },
			...[1, 2, 10, 1000].map((rows) => ({ source: negative, top: 0, left: 0, row: 0, rows })),
		]
		expect(
			cases.map(({ source, top: first, left, row, rows }) => {
				const error = captureError(() => sumCaptureBlock(source, first, left, row, rows, Infinity))
				return isCaptureError(error) ? [error.code, error.message] : error
			}),
		).toEqual(
			cases.map(() => [
				'EVIDENCE',
				'Capture sum columns must be a finite sample count, not Infinity',
			]),
		)
	})

	it('reads the same sum as a direct sum over the edge inputs', () => {
		// Width -2.5 is F2's picture. A run of 60 samples passes the end of the bytes from the lowest
		// start, row 18 of width -2.5.
		const cases = [
			{ width: 0, height: 0, pixels: Uint8Array.of(4, 0, 0, 5) },
			{ width: 2, height: 3, pixels: Uint8Array.from({ length: 18 }, (_, index) => index + 1) },
			{ width: -2, height: 3, pixels: Uint8Array.from({ length: 18 }, (_, index) => index + 1) },
			{ width: 2.5, height: 2, pixels: Uint8Array.from({ length: 15 }, (_, index) => index + 1) },
			{ width: -2.5, height: 1, pixels: Uint8Array.of(0, 6, 0) },
			{ width: Number.NaN, height: 1, pixels: Uint8Array.of(1, 2, 3, 4, 5, 6) },
			{ width: 2, height: 0, pixels: new Uint8Array(0) },
		].flatMap((source) =>
			[0, -4, 0.5, 3, Number.NaN].flatMap((top) =>
				[0, 1].flatMap((left) =>
					[-1, 0, Number.NaN, 0.5, 1, 2.5, 3, 16].flatMap((rows) =>
						[-1, 0, Number.NaN, 1, 2.5, 12, 60].map((columns) => ({
							source,
							top,
							left,
							rows,
							columns,
						})),
					),
				),
			),
		)
		const direct = cases.map(({ source, top, left, rows, columns }) =>
			Array.from(
				{ length: rows > 0 ? Math.ceil(rows) : 0 },
				(_, row) => (top + row) * (source.width * 3) + left,
			).reduce(
				(total, start) =>
					Array.from(source.pixels.keys())
						.filter(
							(index) =>
								index >= start && (index - start) % 3 === 0 && (index - start) / 3 < columns,
						)
						.reduce((sum, index) => sum + (source.pixels[index] ?? 0), total),
				0,
			),
		)
		expect(
			cases.map(({ source, top, left, rows, columns }) =>
				sumCaptureBlock(source, top, left, 0, rows, columns),
			),
		).toEqual(direct)
	})
})

describe('shrinkCapturePicture', () => {
	it('bounds offsets by the picture when the factor exceeds the native array length', () => {
		const source = { width: 1, height: 1, pixels: Uint8Array.of(5, 5, 5) }
		const result = shrinkCapturePicture(source, 4294967296, 1)
		expect([result.width, result.height]).toEqual([1, 1])
		expect([...result.pixels]).toEqual([5, 5, 5])
		expect(result.pixels).not.toBe(source.pixels)
	})

	// H1w
	it.each(THUMBNAIL_FEATURES)(
		'computes exact area averages for %s at factors 9 and 17',
		(feature) => {
			for (const factor of [9, 17]) {
				const source = createThumbnailPicture(feature, 643, 645)
				const actual = shrinkCapturePicture(source, factor, 400)
				const reference = averageThumbnailPicture(source, factor, 400)
				expect([actual.width, actual.height]).toEqual([reference.width, reference.height])
				expect(
					Math.max(
						...actual.pixels.map((value, index) =>
							Math.abs(value - (reference.pixels[index] ?? 0)),
						),
					),
				).toBeLessThanOrEqual(1)
				expect(reference.pixels.some((value) => value > 1)).toBe(true)
			}
		},
	)
	// H1w
	it('retains every pixel of a partial edge block with its true divisor', () => {
		const source = createCaptureSolidPicture(19, 19, 0)
		source.pixels.fill(255, (18 * 19 + 18) * 3)
		const actual = shrinkCapturePicture(source, 9, 400)
		expect([actual.width, actual.height]).toEqual([3, 3])
		expect([...actual.pixels.slice(-3)]).toEqual([255, 255, 255])
		expect([...actual.pixels.slice(0, -3)]).toEqual(new Array(24).fill(0))
	})
	// H1w
	it(
		'bounds the largest accepted frame thumbnail at 4000 ms under suite load',
		{ timeout: 15_000 },
		() => {
			const source = createThumbnailPicture('speckle', 5120, 4096)
			const started = performance.now()
			const thumbnail = shrinkCapturePicture(source, 16, 400)
			const elapsed = performance.now() - started
			process.stdout.write(`H1w 5120x4096 exact thumbnail durationMs=${elapsed.toFixed(2)}\n`)
			expect(elapsed).toBeLessThan(4000)
			expect([thumbnail.width, thumbnail.height]).toEqual([320, 256])
		},
	)
	// H1v
	it('preserves a thin bright edge above factor four', () => {
		const source = createCaptureSolidPicture(8, 8, 0)
		for (const row of new Array(8).keys()) source.pixels.fill(255, row * 24, row * 24 + 3)
		const [red] = shrinkCapturePicture(source, 8, 8).pixels
		expect(Math.abs((red ?? -1) - 32)).toBeLessThanOrEqual(8)
	})
	// H1v
	it('preserves solid strips shorter than the reduction factor', () => {
		const result = shrinkCapturePicture(createCaptureSolidPicture(400, 10, 85), 20, 400)
		expect([result.width, result.height]).toEqual([20, 1])
		expect(new Set(result.pixels)).toEqual(new Set([85]))
	})
	// H1t
	it(
		'bounds thumbnail work for the 131072 by 160 frame at 4000 ms under suite load',
		{ timeout: 15_000 },
		() => {
			const source = createCaptureSolidPicture(131072, 160, 85)
			const started = performance.now()
			const thumbnail = shrinkCapturePicture(source, 410, 400)
			expect(performance.now() - started).toBeLessThan(4000)
			expect([thumbnail.width, thumbnail.height]).toEqual([320, 1])
			expect([...thumbnail.pixels]).toEqual(new Array(320 * 3).fill(85))
		},
	)
	it('averages each whole-number block per channel and rounds half up', () => {
		const source = {
			width: 2,
			height: 2,
			pixels: Uint8Array.from([0, 0, 0, 10, 20, 30, 10, 20, 30, 10, 20, 30]),
		}
		const shrunk = shrinkCapturePicture(source, 2, 8)
		expect([shrunk.width, shrunk.height]).toEqual([1, 1])
		expect([...shrunk.pixels]).toEqual([8, 15, 23])
	})

	it('clips the displayed height and never reduces below one pixel', () => {
		expect(shrinkCapturePicture(createCaptureSolidPicture(2, 8, 5), 1, 3).height).toBe(3)
		const tiny = shrinkCapturePicture(createCaptureSolidPicture(1, 1, 5), 4, 8)
		expect([tiny.width, tiny.height, ...tiny.pixels]).toEqual([1, 1, 5, 5, 5])
	})

	it('returns a separately owned picture', () => {
		const source = createCaptureSolidPicture(2, 2, 5)
		const shrunk = shrinkCapturePicture(source, 1, 8)
		shrunk.pixels.fill(0)
		expect([...source.pixels]).toEqual(new Array(12).fill(5))
	})
})

describe('composeCapturePictures', () => {
	it('places cells side by side on the gray background with the default gap', () => {
		const pictures = [createCaptureSolidPicture(2, 1, 10), createCaptureSolidPicture(2, 1, 20)]
		const sheet = composeCapturePictures(pictures, false)
		expect([sheet.width, sheet.height]).toEqual([10, 1])
		const values = Array.from({ length: sheet.width }, (_, x) => sheet.pixels[x * 3])
		expect(values).toEqual([10, 10, 128, 128, 128, 128, 128, 128, 20, 20])
	})

	it('stacks rows and leaves gray where a narrower row ends', () => {
		const pictures = [createCaptureSolidPicture(2, 1, 10), createCaptureSolidPicture(3, 1, 20)]
		const sheet = composeCapturePictures(pictures, true, 2)
		expect([sheet.width, sheet.height]).toEqual([3, 4])
		expect(readCapturePictureColumn(sheet, 0)).toEqual([10, 128, 128, 20])
		expect(readCapturePictureColumn(sheet, 2)).toEqual([128, 128, 128, 20])
	})

	it('pads a shorter cell with gray below it', () => {
		const pictures = [createCaptureSolidPicture(1, 2, 10), createCaptureSolidPicture(1, 1, 20)]
		const sheet = composeCapturePictures(pictures, false, 1)
		expect([sheet.width, sheet.height]).toEqual([3, 2])
		expect(
			Array.from({ length: sheet.height }, (_, y) => sheet.pixels[(y * sheet.width + 2) * 3]),
		).toEqual([20, 128])
	})

	it('refuses an empty selection', () => {
		expect(captureError(() => composeCapturePictures([], false))).toMatchObject({
			message: 'Empty contact-sheet picture selection',
			code: 'USAGE',
		})
	})

	// C3
	it.each(buildCaptureComposeRefusals(CAPTURE_PNG_LIMITS))(
		'refuses %s with an EVIDENCE CaptureError naming the fault',
		(_name, pictures, vertical, gap, fault) => {
			const error = captureError(() => composeCapturePictures(pictures, vertical, gap))
			expect(error).toMatchObject({ name: 'CaptureError', code: 'EVIDENCE' })
			expect(String(error)).toContain('Contact-sheet geometry is out of range')
			expect(String(error)).toContain(fault)
		},
	)

	// C3
	it('names every geometry fault in one refusal, up to the refusal limit', () => {
		const pictures = Array.from({ length: CAPTURE_REFUSAL_LIMIT + 4 }, () =>
			createCaptureGeometry(0.5, 1),
		)
		const message = String(captureError(() => composeCapturePictures(pictures, false, -1)))
		const named = Array.from(
			{ length: CAPTURE_REFUSAL_LIMIT },
			(_entry, position) => `pictures[${String(position)}].width is 0.5`,
		)
		expect(message).toContain(`out of range: ${named.join('; ')}; … 5 more;`)
		expect(message).not.toContain(`pictures[${String(CAPTURE_REFUSAL_LIMIT)}]`)
		expect(message).not.toContain('gap is -1')
	})

	// C3
	it('composes whole-number geometry at the side limit, at zero, and with no gap', () => {
		const side = CAPTURE_PNG_LIMITS.side
		expect(composeCapturePictures([createCaptureGeometry(side, 1)], false)).toMatchObject({
			width: side,
			height: 1,
		})
		expect(
			composeCapturePictures([createCaptureGeometry(0, 0), createCaptureGeometry(2, 1)], true, 0),
		).toMatchObject({ width: 2, height: 1 })
		expect(
			composeCapturePictures(
				[createCaptureGeometry(side / 2, 1), createCaptureGeometry(side / 2, 1)],
				false,
				0,
			),
		).toMatchObject({ width: side, height: 1 })
	})

	// C3
	it.each([false, true])(
		'refuses a picture count whose composite passes the side before any pixel work (vertical %s)',
		{ timeout: 15_000 },
		(vertical) => {
			const reads = createRecorder<readonly [keyof CapturePicture]>()
			const picture = createCaptureCountedPicture(0, 0, reads.handler)
			// Eight times the side passes the argument count one spread call takes on Node's default stack.
			const count = CAPTURE_PNG_LIMITS.side * 8
			const error = captureError(() =>
				composeCapturePictures(new Array<CapturePicture>(count).fill(picture), vertical),
			)
			expect(error).toMatchObject({ name: 'CaptureError', code: 'EVIDENCE' })
			expect(String(error)).toContain(
				vertical
					? `composite is 0 × ${String(6 * (count - 1))}`
					: `composite is ${String(6 * (count - 1))} × 0`,
			)
			expect(reads.calls.filter(([member]) => member === 'pixels')).toEqual([])
			expect(reads.count).toBeGreaterThan(0)
		},
	)

	// F1
	it.each([false, true])(
		'reads each picture a bounded number of times, so doubling the count at most doubles the reads (vertical %s)',
		(vertical) => {
			const [small = 0, large = 0] = [512, 1024].map((count) => {
				const reads = createRecorder<readonly []>()
				composeCapturePictures(
					new Array<CapturePicture>(count).fill(createCaptureCountedPicture(1, 1, reads.handler)),
					vertical,
					0,
				)
				return reads.count
			})
			expect(small).toBeGreaterThan(0)
			expect(large).toBeLessThanOrEqual(2 * small)
		},
	)

	// F2
	it('reads the same count of empty pictures whatever the composite height', () => {
		const [short = 0, tall = 0] = [512, 1024].map((height) => {
			const reads = createRecorder<readonly []>()
			const sheet = composeCapturePictures(
				new Array<CapturePicture>(256).fill(createCaptureCountedPicture(0, height, reads.handler)),
				false,
				0,
			)
			expect([sheet.width, sheet.height, sheet.pixels.length]).toEqual([0, height, 0])
			return reads.count
		})
		expect(short).toBeGreaterThan(0)
		expect(tall).toBe(short)
	})
})

describe('computeCaptureComposite', () => {
	it('sums the axis it places pictures along with the gaps and takes the largest other side', () => {
		const sizes = [createCaptureGeometry(4, 2), createCaptureGeometry(3, 5)]
		expect(computeCaptureComposite(sizes, false)).toEqual({ width: 13, height: 5 })
		expect(computeCaptureComposite(sizes, true, 1)).toEqual({ width: 4, height: 8 })
		expect(computeCaptureComposite([], true)).toEqual({ width: 0, height: 0 })
	})

	it('gives the size composeCapturePictures builds for each axis and gap', () => {
		const pictures = [
			createCaptureSolidPicture(2, 3, 10),
			createCaptureSolidPicture(0, 1, 20),
			createCaptureSolidPicture(5, 0, 30),
		]
		for (const vertical of [false, true])
			for (const gap of [0, 1, 12]) {
				const sheet = composeCapturePictures(pictures, vertical, gap)
				expect(computeCaptureComposite(pictures, vertical, gap)).toEqual({
					width: sheet.width,
					height: sheet.height,
				})
			}
	})
})

describe('matchesCaptureLimits', () => {
	it.each([
		{ width: 0, height: 0, expected: true },
		{ width: CAPTURE_PNG_LIMITS.side, height: 160, expected: true },
		{ width: CAPTURE_PNG_LIMITS.side + 1, height: 1, expected: false },
		{ width: 1, height: CAPTURE_PNG_LIMITS.side + 1, expected: false },
		{ width: 13040, height: 1224, expected: true },
		{ width: 13040, height: 1636, expected: false },
	])('reads $width × $height as $expected', ({ width, height, expected }) => {
		expect(matchesCaptureLimits({ width, height })).toBe(expected)
	})
})

describe('splitCaptureSheets', () => {
	it('fills each page to its row count while the stacked rows fit', () => {
		const rows = Array.from({ length: 5 }, () => createCaptureGeometry(10, 10))
		expect(splitCaptureSheets(rows, 4, 12).map((page) => page.length)).toEqual([4, 1])
		expect(splitCaptureSheets(rows, 4, 12)[0]?.[0]).toBe(rows[0])
		expect(splitCaptureSheets([], 4, 12)).toEqual([])
	})

	it('closes a page before the row that would pass the pixel budget or a side', () => {
		const wide = Array.from({ length: 4 }, () => createCaptureGeometry(13040, 400))
		expect(splitCaptureSheets(wide, 4, 12).map((page) => page.length)).toEqual([3, 1])
		const tall = Array.from({ length: 3 }, () =>
			createCaptureGeometry(1, CAPTURE_PNG_LIMITS.side / 2),
		)
		expect(splitCaptureSheets(tall, 4, 0).map((page) => page.length)).toEqual([2, 1])
		expect(splitCaptureSheets(tall, 4, 1).map((page) => page.length)).toEqual([1, 1, 1])
	})

	it('refuses a row that alone does not fit, as usage naming its composite and the recovery', () => {
		expect(
			captureError(() =>
				splitCaptureSheets(
					[createCaptureGeometry(10, 10), createCaptureGeometry(52812, 400)],
					4,
					12,
				),
			),
		).toMatchObject({
			code: 'USAGE',
			message:
				'Contact-sheet row is out of range: composite is 52812 × 400; expected at most 131072 per side and 20971520 pixels; select fewer variants with --variant',
		})
	})
})

describe('describeCaptureChunk', () => {
	it('names a chunk by its encoded type, its offset, and its length', () => {
		const bytes = Buffer.concat([
			Buffer.alloc(8),
			encodeCaptureChunk('tEXt', Buffer.alloc(5)),
			encodeCaptureChunk('I\nD\u0000', Buffer.alloc(0)),
		])
		expect(describeCaptureChunk(bytes, 8)).toBe('"tEXt" at offset 8 with length 5')
		expect(describeCaptureChunk(bytes, 25)).toBe('"I\\nD\\u0000" at offset 25 with length 0')
	})
})

describe('pixel loops', () => {
	it('reproduces the bytes of revision 0fac494 and pins every refusal over a seeded population', async () => {
		const sequence = new CaptureThumbnailSequence()
		const pngs = [
			...[
				[0, 1],
				[2, 3],
				[4, 2],
				[6, 4],
			].flatMap(([color = 0, channels = 1]) =>
				[
					...[
						[1, 1],
						[2, 3],
						[7, 5],
						[33, 17],
						[390, 8],
					].flatMap((size) => [0, 1, 2, 3, 4, 5].map((scheme) => ({ size, scheme }))),
					...[
						[131_072, 1],
						[1, 131_072],
					].flatMap((size) => [1, 4, 5].map((scheme) => ({ size, scheme }))),
				].map(({ size: [width = 1, height = 1], scheme }) =>
					createPngBytes({
						width,
						height,
						color,
						rows: Array.from({ length: height }, (_, row) => [
							scheme === 5 ? (row + width) % 5 : scheme,
							...Array.from({ length: width * channels }, () => sequence.next().value >>> 24),
						]),
					}),
				),
			),
			...[1, 2, 4, 16].flatMap((depth) =>
				[0, 2].map((color) =>
					createPngBytes({ width: 2, height: 1, depth, color, rows: [[0, 1, 2, 3, 4, 5, 6]] }),
				),
			),
			createPngBytes({ width: 2, height: 1, color: 3, rows: [[0, 1, 2]] }),
			createPngBytes({ width: 2, height: 1, interlace: 1, rows: [[0, 1, 2, 3, 4, 5, 6]] }),
			...[5, 255].map((filter) =>
				createPngBytes({
					width: 2,
					height: 2,
					rows: [
						[0, 1, 2, 3, 4, 5, 6],
						[filter, 1, 2, 3, 4, 5, 6],
					],
				}),
			),
		]
		const lines = [0, 1, 2, 3, 4, 5, -1, 1.5, Number.NaN].flatMap((filter) =>
			[1, 2, 3, 4, 0, -1, 1.5, 6].flatMap((channels) =>
				[0, 1, 5, 16].flatMap((length) => {
					const line = Uint8Array.from({ length }, () => sequence.next().value >>> 24)
					return [undefined, length, Math.max(0, length - 1), length + 3].map((size) => ({
						filter,
						channels,
						line,
						above:
							size === undefined
								? undefined
								: Uint8Array.from({ length: size }, () => sequence.next().value >>> 24),
					}))
				}),
			),
		)
		const speckle = createThumbnailPicture('speckle', 643, 645)
		const shrinks = [
			...[
				[1, 1, 3],
				[2, 2, 12],
				[5, 3, 45],
				[19, 19, 1083],
				[64, 48, 9216],
				[2.5, 3, 30],
				[6, 4, 40],
				[3, 3, 40],
			].flatMap(([width = 1, height = 1, length = 3]) => {
				const picture = {
					width,
					height,
					pixels: Uint8Array.from({ length }, () => sequence.next().value >>> 24),
				}
				return [1, 2, 3, 4, 9, 17, 0.5, 1.5, 2.5, 0, -1, Number.NaN, Infinity, 4294967296].flatMap(
					(factor) =>
						[1, 3, 400, 0, -1, 2.5, Number.NaN, Infinity].map((limit) => ({
							picture,
							factor,
							limit,
						})),
				)
			}),
			...[1, 4, 9, 16, 17].flatMap((factor) =>
				[400, 100.5].map((limit) => ({ picture: speckle, factor, limit })),
			),
		]
		const composes = [false, true].flatMap((vertical) =>
			[0, 1, 6, 12, undefined].flatMap((gap) =>
				[1, 2, 3, 4].flatMap((count) =>
					[-3, 0, 5].map((excess) => ({
						vertical,
						gap,
						pictures: Array.from({ length: count }, () => {
							const width = sequence.next().value % 10
							const height = sequence.next().value % 10
							return {
								width,
								height,
								pixels: Uint8Array.from(
									{ length: Math.max(0, width * height * 3 + excess) },
									() => sequence.next().value >>> 24,
								),
							}
						}),
					})),
				),
			),
		)
		const entries = [
			...pngs.map((png) => ({ family: 'decode', run: () => decodeCapturePicture(png) })),
			...lines.map(({ filter, line, above, channels }) => ({
				family: 'unfilter',
				run: () => ({
					width: 0,
					height: 0,
					pixels: unfilterCaptureRow(filter, line, above, channels),
				}),
			})),
			...shrinks.map(({ picture, factor, limit }) => ({
				family: 'shrink',
				run: () => shrinkCapturePicture(picture, factor, limit),
			})),
			...[...composes, { vertical: false, gap: undefined, pictures: [] }].map(
				({ vertical, gap, pictures }) => ({
					family: 'compose',
					run: () => composeCapturePictures(pictures, vertical, gap),
				}),
			),
		]
		const settled = await Promise.all(entries.map((entry) => captureProduction(entry.run)))
		// A refusal other than a capture error matches by constructor; its message names the
		// expression that threw.
		const outcomes = settled.map((result) =>
			result.status === 'fulfilled'
				? `${String(result.value.width)}x${String(result.value.height)} ${result.value.pixels.constructor.name} ${createHash('sha256').update(result.value.pixels).digest('hex')}`
				: isCaptureError(result.reason)
					? `${result.reason.code} ${result.reason.message}`
					: result.reason instanceof Error
						? result.reason.name
						: typeof result.reason,
		)
		const families = ['decode', 'unfilter', 'shrink', 'compose'].map((family) => {
			const members = outcomes.filter((_, index) => entries[index]?.family === family)
			return {
				family,
				fulfilled: settled.filter(
					(result, index) => entries[index]?.family === family && result.status === 'fulfilled',
				).length,
				rejected: settled.filter(
					(result, index) => entries[index]?.family === family && result.status === 'rejected',
				).length,
				digest: createHash('sha256').update(members.join('\n')).digest('hex'),
			}
		})
		// The bytes are read from revision 0fac494, which wrote every output byte through a per-byte
		// callback; each decode refusal names its found and expected values.
		expect(families).toEqual([
			{
				family: 'decode',
				fulfilled: 144,
				rejected: 12,
				digest: '1bf6a87aed16261bfa1452c330a5437b31b9b047e75b3e6e88d03e4f28f1493b',
			},
			{
				family: 'unfilter',
				fulfilled: 1152,
				rejected: 0,
				digest: '67032e7542d61bf3228a6c32e111735a1a53375ccb50065111f95fd792207b93',
			},
			{
				family: 'shrink',
				fulfilled: 866,
				rejected: 40,
				digest: '3773181823e1b86df94c8709db65ec419a436c8960b590cfa73f9c68f53306e9',
			},
			{
				family: 'compose',
				fulfilled: 120,
				rejected: 1,
				digest: '624b31b16de4626fb6d90107bc7dcbf650827adc95b8bf2df72d303b3867336d',
			},
		])
	}, 120_000)
})

describe('readCaptureRequestOwner', () => {
	it.each([
		{ name: 'selection-4242.json', expected: 4242 },
		{ name: 'selection-4242.json.tmp', expected: 4242 },
		{ name: 'selection-1.json', expected: 1 },
		{ name: 'selection-0.json', expected: undefined },
		{ name: 'selection-00.json', expected: undefined },
		{ name: 'selection.json', expected: undefined },
		{ name: 'selection-abc.json', expected: undefined },
		{ name: 'selection-4242.json.bak', expected: undefined },
		{ name: 'prefix-selection-4242.json', expected: undefined },
		{ name: 'selection-99999999999999999999.json', expected: undefined },
		{ name: 'selection-2147483647.json', expected: 2_147_483_647 },
		{ name: 'selection-2147483648.json', expected: undefined },
		{ name: 'selection-4294967296.json.tmp', expected: undefined },
		{ name: '', expected: undefined },
	])('reads $name as $expected', ({ name, expected }) => {
		expect(readCaptureRequestOwner(name)).toBe(expected)
	})
})

describe('resolveCaptureRelative', () => {
	it('relates an absolute or a workspace-relative path to the root with slashes', () => {
		const root = resolve('workspace')
		expect(resolveCaptureRelative(root, resolve(root, 'tmp', 'units'))).toBe('tmp/units')
		expect(resolveCaptureRelative(root, 'tmp/units')).toBe('tmp/units')
		expect(resolveCaptureRelative(root, root)).toBe('')
		expect(resolveCaptureRelative(root, resolve(root, '..', 'elsewhere'))).toBe('../elsewhere')
	})
})

describe('escapeCapturePattern', () => {
	it('quotes every regular-expression metacharacter so the text matches only itself', () => {
		for (const character of '.*+?^${}()|[]\\') {
			const text = `a${character}b`
			const pattern = new RegExp(`^${escapeCapturePattern(text)}$`, 'u')
			expect(pattern.test(text), `${text} must match itself`).toBe(true)
			expect(pattern.test('axb'), `${text} must not match a stand-in`).toBe(false)
		}
		const punctuated = 'renders [a] (b) + c.d* | e^f$ {g} ? \\h'
		expect(new RegExp(`^${escapeCapturePattern(punctuated)}$`, 'u').test(punctuated)).toBe(true)
		expect(escapeCapturePattern('plain words')).toBe('plain words')
		expect(escapeCapturePattern('')).toBe('')
	})
})

describe('buildCaptureFilter', () => {
	const SELECTORS = ['app', 'app:mail', 'tools', 'tools:search']

	it.each([
		{ command: 'journey', selector: 'app', expected: 'owner:app' },
		{ command: 'journey', selector: 'tools:search', expected: 'owner:tools:search' },
		{ command: 'journey', selector: 'all', expected: '(owner:app || owner:tools)' },
		{ command: 'capture', selector: 'app', expected: 'owner:app && app' },
		{
			command: 'capture',
			selector: 'tools:search',
			expected: 'owner:tools:search && tools:search',
		},
		{
			command: 'capture',
			selector: 'a:b:c',
			expected: 'owner:a:b:c && a:b',
		},
		{
			command: 'capture',
			selector: 'all',
			expected: '(owner:app || owner:tools) && (app || tools)',
		},
	] as const)(
		'selects $selector under $command as $expected',
		({ command, selector, expected }) => {
			expect(buildCaptureFilter(command, selector, SELECTORS)).toBe(expected)
		},
	)
})

describe('resolveCaptureStages', () => {
	it('puts every journey variant in one explicitly named stage without adding the first variant', () => {
		expect(resolveCaptureStages(['wide', 'phone'], 'compact', 'journey')).toEqual([
			{ name: 'selected', variants: ['wide', 'phone'] },
		])
		expect(resolveCaptureStages([], 'compact', 'journey')).toEqual([])
	})
	it.each([
		{
			title: 'a first variant among others',
			variants: ['wide', 'compact', 'phone'],
			first: 'compact',
			expected: [
				{ name: 'narrow', variants: ['compact'] },
				{ name: 'rest', variants: ['wide', 'phone'] },
			],
		},
		{
			title: 'a first variant that leads',
			variants: ['compact', 'wide'],
			first: 'compact',
			expected: [
				{ name: 'narrow', variants: ['compact'] },
				{ name: 'rest', variants: ['wide'] },
			],
		},
		{
			title: 'only the first variant',
			variants: ['compact'],
			first: 'compact',
			expected: [{ name: 'narrow', variants: ['compact'] }],
		},
		{
			title: 'no first variant selected',
			variants: ['wide', 'phone'],
			first: 'compact',
			expected: [{ name: 'rest', variants: ['wide', 'phone'] }],
		},
		{ title: 'no variant', variants: [], first: 'compact', expected: [] },
	])('plans $title', ({ variants, first, expected }) => {
		expect(resolveCaptureStages(variants, first, 'capture')).toEqual(expected)
	})
})

describe('resolveCaptureVariants', () => {
	// H1s
	it('validates wrapper selections before evidence is needed', () => {
		const project = readCaptureProject(createProjectFixture())
		expect(() => requireCaptureSelection('app', [project.variant], [project])).not.toThrow()
		expect(() => requireCaptureSelection('all', [], [project])).not.toThrow()
		expect(() => requireCaptureSelection('all', [], [project], [], 'missing-portfolio')).toThrow(
			expect.objectContaining({ code: 'USAGE' }),
		)
		for (const selector of ['', 'missing'])
			expect(() => requireCaptureSelection(selector, [], [project])).toThrow(
				expect.objectContaining({ code: 'USAGE' }),
			)
		expect(() => requireCaptureSelection('app', ['missing'], [project])).toThrow(
			expect.objectContaining({ code: 'USAGE' }),
		)
		expect(() =>
			requireCaptureSelection('app', ['focused-output'], [project], ['focused-output']),
		).not.toThrow()
	})
	it('collects each tagged owner once, in tag order, and ignores a tag without the owner prefix', () => {
		const project = readCaptureProject(
			createProjectFixture({
				tags: [
					{ name: 'owner:pages' },
					{ name: 'app' },
					{ name: 'owner:pages:mail' },
					{ name: 'owner:pages' },
				],
			}),
		)
		expect(collectCaptureOwners([project, project])).toEqual(['pages', 'pages:mail'])
		expect(collectCaptureOwners([])).toEqual([])
	})
	it('picks the standalone root a selector or a portfolio names, and none for a primary selection', () => {
		const vue = { portfolio: 'vue', directory: 'tmp/captures/vue', scoped: false }
		expect(
			[
				['vue', undefined],
				['vue:home', undefined],
				['pages:mail', 'vue'],
				['pages:mail', undefined],
				['vuex', undefined],
				['vuex:home', undefined],
			].map(([selector, portfolio]) => resolveCaptureStandalone([vue], selector ?? '', portfolio)),
		).toEqual([vue, vue, vue, undefined, undefined, undefined])
		expect(resolveCaptureStandalone([], 'vue')).toBeUndefined()
	})
	// H1s
	it('reads only contained schema-valid output variant candidate hints', () => {
		const scratch = createScratch({ prefix: 'capture-variant-hints-' })
		try {
			const file = resolve(scratch.path, 'registry.json')
			expect(readCaptureVariants(scratch.path, file)).toEqual([])
			scratch.write('registry.json', 'invalid json')
			expect(readCaptureVariants(scratch.path, file)).toEqual([])
			scratch.write(
				'registry.json',
				JSON.stringify(
					createRegistryFixture({
						entries: [createDestinationFixture({ variant: 'focused-output' })],
					}),
				),
			)
			expect(readCaptureVariants(scratch.path, file)).toEqual(['focused-output'])
			expect(readCaptureVariants(resolve(scratch.path, 'child'), file)).toEqual([])
		} finally {
			scratch.destroy()
		}
	})
	// H1s
	it('caps external output at its boundary and counts omitted characters', () => {
		for (const size of [CAPTURE_MESSAGE_LIMIT - 1, CAPTURE_MESSAGE_LIMIT])
			expect(describeCaptureOutput('x'.repeat(size))).toBe('x'.repeat(size))
		expect(describeCaptureOutput('x'.repeat(CAPTURE_MESSAGE_LIMIT + 1))).toBe(
			`${'x'.repeat(CAPTURE_MESSAGE_LIMIT)}… 1 more characters`,
		)
	})
	it('keeps declaration order, narrows explicitly, and refuses unknown or unbacked variants', () => {
		const project = readCaptureProject(
			createProjectFixture({ provide: { variants: [{ name: 'wide' }], first: 'wide' } }),
		)
		expect(resolveCaptureVariants([], [project])).toEqual(project.variants)
		expect(resolveCaptureVariants([project.variant], [project])).toEqual([project.variant])
		expect(() => resolveCaptureVariants(['unknown'], [project])).toThrow('Unknown variant')
		expect(() => resolveCaptureVariants([], [{ ...project, variants: ['absent'] }])).toThrow(
			'no journey project',
		)
		expect(() => resolveCaptureVariants([], [])).toThrow('no journey variants')
	})
})

describe('buildCaptureChangePlan', () => {
	it('gives shared and test patterns precedence, preserves exact path ownership, and reduces at colon boundaries', () => {
		const entries = [
			createDestinationFixture({
				part: 'mail',
				sources: { own: ['src/mail/**'], shared: ['src/shared/**'], tests: ['tests/**'] },
			}),
			createDestinationFixture({
				part: 'mail',
				section: 'inbox',
				sources: { own: ['src/mail/inbox/**'], shared: [], tests: [] },
			}),
			createDestinationFixture({
				part: 'mailbox',
				sources: { own: ['src/mailbox/**', 'src/shared/**', 'tests/**'], shared: [], tests: [] },
			}),
		]
		const plan = buildCaptureChangePlan(
			[
				'src/mail/inbox/view.ts',
				'src/mailbox/view.ts',
				'src/shared/view.ts',
				'tests/view.ts',
				'README.md',
				'README.md',
			],
			entries,
		)
		expect(plan.owners).toEqual(['pages:mail', 'pages:mailbox'])
		expect(plan.changes).toEqual([
			{ path: 'README.md', classification: 'outside', owners: [] },
			{
				path: 'src/mail/inbox/view.ts',
				classification: 'own',
				owners: ['pages:mail', 'pages:mail:inbox'],
			},
			{ path: 'src/mailbox/view.ts', classification: 'own', owners: ['pages:mailbox'] },
			{
				path: 'src/shared/view.ts',
				classification: 'shared',
				owners: ['pages:mail', 'pages:mail:inbox', 'pages:mailbox'],
			},
			{
				path: 'tests/view.ts',
				classification: 'shared',
				owners: ['pages:mail', 'pages:mail:inbox', 'pages:mailbox'],
			},
		])
	})

	it('returns an empty plan when no paths changed', () => {
		expect(buildCaptureChangePlan([], [createDestinationFixture()])).toEqual({
			changes: [],
			owners: [],
		})
	})
})

describe('renderCaptureCommand', () => {
	it('uses equals form for dash-leading values in a printed next command', () => {
		const root = process.cwd()
		const parsed = readCaptureArguments(
			['app', '--case=-draft', '--config=-wrapper.ts'],
			'journey',
			root,
			'default.ts',
		)
		expect(renderCaptureCommand('journey', parsed, 'app', root)).toBe(
			"capture journey app '--case=-draft' '--config=-wrapper.ts'",
		)
	})
	it('carries --no-bail into every command but stale, and renders no bail flag by default', () => {
		const root = process.cwd()
		const parsed = readCaptureArguments(['app', '--no-bail'], 'capture', root, 'wrapper.ts')
		expect(parsed.bail).toBe(false)
		expect(renderCaptureCommand('capture', parsed, 'app', root)).toBe(
			'capture frames app --no-bail --config wrapper.ts',
		)
		expect(renderCaptureCommand('registry', parsed, undefined, root)).toBe(
			'capture registry --no-bail --config wrapper.ts',
		)
		expect(renderCaptureCommand('stale', parsed, 'app', root)).toBe(
			'capture stale app --config wrapper.ts',
		)
		const bare = readCaptureArguments(['app'], 'journey', root, 'wrapper.ts')
		expect('bail' in bare).toBe(false)
		expect(renderCaptureCommand('journey', bare, 'app', root)).toBe(
			'capture journey app --config wrapper.ts',
		)
		expect(
			captureError(() => readCaptureArguments(['app', '--no-bail'], 'stale', root, 'wrapper.ts')),
		).toMatchObject({ code: 'USAGE' })
	})
	it('prints executable names and preserves every effective selection flag without changed or plan', () => {
		const root = process.cwd()
		expect(
			renderCaptureCommand(
				'capture',
				{
					config: resolve(root, 'configs/journey.ts'),
					variants: ['light-390', 'dark-390'],
					changed: 'HEAD',
					plan: true,
					case: 'mail shows inbox',
					state: 'inbox',
				},
				'pages:mail',
				root,
			),
		).toBe(
			"capture frames pages:mail --variant light-390 --variant dark-390 --case 'mail shows inbox' --state inbox --config configs/journey.ts",
		)
	})

	it('renders only the flags the rendered command declares', () => {
		const root = process.cwd()
		const parsed = {
			config: resolve(root, 'wrapper.ts'),
			variants: ['light-390'],
			mode: 'vue',
			case: 'mail shows inbox',
			state: 'inbox',
			portfolio: 'focused',
			bail: false,
			changed: 'HEAD',
			plan: true,
		}
		expect({
			journey: renderCaptureCommand('journey', parsed, 'pages:mail', root),
			capture: renderCaptureCommand('capture', parsed, 'pages:mail', root),
			stale: renderCaptureCommand('stale', parsed, 'pages:mail', root),
			registry: renderCaptureCommand('registry', parsed, undefined, root),
		}).toEqual({
			journey:
				"capture journey pages:mail --variant light-390 --mode vue --case 'mail shows inbox' --no-bail --config wrapper.ts",
			capture:
				"capture frames pages:mail --variant light-390 --mode vue --case 'mail shows inbox' --state inbox --no-bail --config wrapper.ts",
			stale:
				"capture stale pages:mail --variant light-390 --mode vue --case 'mail shows inbox' --state inbox --portfolio focused --config wrapper.ts",
			registry: 'capture registry --variant light-390 --mode vue --no-bail --config wrapper.ts',
		})
	})

	it('quotes a shell-sensitive case and wrapper path in the host shell syntax', () => {
		const root = process.cwd()
		const command = renderCaptureCommand(
			'journey',
			{
				config: resolve(root, 'wrapper with spaces.ts'),
				variants: [],
				case: "mail's $value `text`",
			},
			'pages:mail',
			root,
		)
		expect(command).toBe(
			process.platform === 'win32'
				? "capture journey pages:mail --case 'mail''s $value `text`' --config 'wrapper with spaces.ts'"
				: "capture journey pages:mail --case 'mail'\\''s $value `text`' --config 'wrapper with spaces.ts'",
		)
	})
})

describe('readCaptureArguments changed selection', () => {
	it('accepts equals-form changed selection while retaining plan semantics', () => {
		expect(
			readCaptureArguments(
				['--changed=HEAD', '--plan', '--variant=wide'],
				'journey',
				process.cwd(),
				'journey.ts',
			),
		).toEqual({ config: resolve('journey.ts'), changed: 'HEAD', plan: true, variants: ['wide'] })
	})
	it('combines one changed ref with plan and repeated distinct variants', () => {
		expect(
			readCaptureArguments(
				['--changed', 'HEAD', '--plan', '--variant', 'light-390', '--variant', 'dark-390'],
				'journey',
				process.cwd(),
				'journey.ts',
			),
		).toEqual({
			config: resolve('journey.ts'),
			changed: 'HEAD',
			plan: true,
			variants: ['light-390', 'dark-390'],
		})
	})

	it('refuses malformed, repeated, misplaced, or missing changed and plan flags', () => {
		for (const argv of [
			['--changed'],
			['--changed='],
			['--changed', 'HEAD', '--changed', 'HEAD'],
			['--changed', 'HEAD', '--plan', '--plan'],
			['--plan'],
			['--plan=true'],
			['pages:mail', '--changed', 'HEAD'],
			['--changed', 'HEAD', 'pages:mail'],
			['--changed', 'HEAD', '--unknown'],
			['--changed', '--plan'],
		]) {
			const error = captureError(() =>
				readCaptureArguments(argv, 'journey', process.cwd(), 'journey.ts'),
			)
			expect(isCaptureError(error) ? error.code : undefined).toBe('USAGE')
		}
		expect(() =>
			readCaptureArguments(['--changed', 'HEAD'], 'stale', process.cwd(), 'journey.ts'),
		).toThrow("Unknown option '--changed'")
	})
})

describe('command wrapper modes', () => {
	const ROOT = resolve('workspace')
	const DEFAULTS = {
		config: 'configs/default.config.ts',
		journeys: 'tmp/default-journeys',
	}
	const ARGS = {
		entry: resolve('node_modules/vitest/vitest.mjs'),
		config: '/workspace/wrapper.config.ts',
		report: '/workspace/run.json',
		progress: '/workspace/selected.progress.jsonl',
		projects: ['journey:wide'],
		filter: 'owner:pages:mail',
		final: RUNNER_FINAL,
	}

	it.each([
		['journey', 'journey'],
		['frames', 'capture'],
		['stale', 'stale'],
	] as const)(
		'passes the %s mode into its runner arguments and omits it when absent',
		(_name, command) => {
			const parsed = readCaptureArguments(
				['pages:mail', '--mode', 'vue'],
				command,
				ROOT,
				'wrapper.ts',
			)
			const bare = readCaptureArguments(['pages:mail'], command, ROOT, 'wrapper.ts')
			expect(parsed.mode).toBe('vue')
			expect('mode' in bare).toBe(false)
			expect(
				buildCaptureArguments({
					...ARGS,
					...(parsed.mode === undefined ? {} : { mode: parsed.mode }),
				}),
			).toContain('--mode')
			expect(buildCaptureArguments(ARGS)).not.toContain('--mode')
		},
	)

	it.each(['preflight', 'sheets'] as const)(
		'passes the %s mode into reader discovery and omits it when absent',
		(command) => {
			const argv =
				command === 'sheets'
					? ['pages:mail', '--output', 'sheets', '--mode', 'vue']
					: ['pages:mail', '--mode', 'vue']
			const bare = command === 'sheets' ? ['pages:mail', '--output', 'sheets'] : ['pages:mail']
			const parsed = readCaptureReaderArguments(argv, ROOT, DEFAULTS, command)
			const absent = readCaptureReaderArguments(bare, ROOT, DEFAULTS, command)
			expect(parsed.reader.mode).toBe('vue')
			expect('mode' in absent.reader).toBe(false)
		},
	)
})

describe('buildCaptureArguments', () => {
	const BASE = {
		entry: resolve('node_modules/vitest/vitest.mjs'),
		config: '/workspace/fixture with spaces.config.ts',
		report: '/workspace/var/requests/runs/a/journey-selected.json',
		progress: '/workspace/var/requests/runs/a/selected.progress.jsonl',
		projects: ['bench:compact', 'bench:wide'],
		filter: 'owner:app:mail && app:mail',
		final: RUNNER_FINAL,
	}

	it('builds the exact argument array, one element per value, with every project in order', () => {
		expect(buildCaptureArguments(BASE)).toEqual([
			resolve('node_modules/vitest/vitest.mjs'),
			'run',
			'--config',
			'/workspace/fixture with spaces.config.ts',
			'--configLoader',
			'runner',
			'--no-cache',
			'--bail=1',
			'--reporter=json',
			'--outputFile.json=/workspace/var/requests/runs/a/journey-selected.json',
			'--outputFile.progress=/workspace/var/requests/runs/a/selected.progress.jsonl',
			'--project',
			'bench:compact',
			'--project',
			'bench:wide',
			'--tags-filter',
			'owner:app:mail && app:mail',
		])
	})

	it('emits no tag filter when none is given', () => {
		const args = buildCaptureArguments({
			entry: BASE.entry,
			config: BASE.config,
			report: BASE.report,
			progress: BASE.progress,
			projects: BASE.projects,
			final: BASE.final,
		})
		expect(args).not.toContain('--tags-filter')
		expect(args.slice(-2)).toEqual(['--project', 'bench:wide'])
	})

	it('keeps --bail=1 by default and for a true bail, and omits every bail flag for a false one', () => {
		expect(buildCaptureArguments({ ...BASE, bail: true })).toEqual(buildCaptureArguments(BASE))
		const full = buildCaptureArguments({ ...BASE, bail: false })
		expect(full.filter((argument) => argument.startsWith('--bail'))).toEqual([])
		expect(full).toEqual(buildCaptureArguments(BASE).filter((argument) => argument !== '--bail=1'))
	})

	it('adds one anchored pattern for an exact case and the final case', () => {
		const exact = 'retains \'mail\' [reader] + "quotes"'
		const args = buildCaptureArguments({ ...BASE, case: exact })
		const pattern = new RegExp(args[args.indexOf('-t') + 1] ?? '', 'u')
		expect(args.slice(-2, -1)).toEqual(['-t'])
		expect(pattern.test(exact)).toBe(true)
		expect(pattern.test(RUNNER_FINAL)).toBe(true)
		expect(pattern.test(`${exact} too`)).toBe(false)
		expect(pattern.test('retains mail reader quotes')).toBe(false)
		expect(args.filter((argument) => argument === '-t')).toHaveLength(1)
	})
	// H1r
	it('uses only the installed major separator without broadening literal spaces', () => {
		const args = buildCaptureArguments({
			...BASE,
			entry: resolve('node_modules/vitest/vitest.mjs'),
			case: 'outer inner',
		})
		const pattern = new RegExp(args[args.indexOf('-t') + 1] ?? '', 'u')
		expect(pattern.test('outer inner')).toBe(true)
		expect(pattern.test('outer > inner')).toBe(false)
	})
	// H1s
	it('wraps an unreadable Vitest manifest as a HOST refusal', () => {
		const scratch = createScratch({ prefix: 'capture-manifest-refusal-' })
		try {
			expect(() => readCaptureSeparator(resolve(scratch.path, 'vitest.mjs'))).toThrow(
				expect.objectContaining({ code: 'HOST' }),
			)
			scratch.write('package.json', '{')
			expect(() => readCaptureSeparator(resolve(scratch.path, 'vitest.mjs'))).toThrow(
				expect.objectContaining({ code: 'HOST' }),
			)
		} finally {
			scratch.destroy()
		}
	})
	// H1s
	it('names the source of candidates before discovery instead of placeholders', () => {
		for (const run of buildCaptureArgumentFaults(server)) {
			const error = captureError(run)
			expect(error instanceof Error ? error.message : '').not.toMatch(
				/<wrapper-declared|<case-declared/u,
			)
			expect(error instanceof Error ? error.message : '').toContain('valid values come from')
		}
	})
	// H1r
	it('reads the installed Vitest 5 separator and refuses every other major', () => {
		const scratch = createScratch({ prefix: 'capture-vitest-major-' })
		try {
			const entry = resolve(scratch.path, 'node_modules/vitest/vitest.mjs')
			scratch.write('node_modules/vitest/package.json', JSON.stringify({ version: '4.1.12' }))
			expect(captureError(() => readCaptureSeparator(entry))).toMatchObject({
				code: 'HOST',
				message: expect.stringContaining('vitest.version: received "4.1.12"'),
			})
			scratch.write('node_modules/vitest/package.json', JSON.stringify({ version: '5.0.5' }))
			expect(readCaptureSeparator(entry)).toBe(' > ')
			const args = buildCaptureArguments({
				...BASE,
				entry,
				case: 'outer suite inner case',
				titles: { 'outer suite inner case': ['outer suite', 'inner case'] },
			})
			const pattern = new RegExp(args[args.indexOf('-t') + 1] ?? '', 'u')
			expect(pattern.test('outer suite > inner case')).toBe(true)
			expect(pattern.test('outer suite inner case')).toBe(false)
			scratch.write('node_modules/vitest/package.json', JSON.stringify({ version: '6.0.0' }))
			expect(() => readCaptureSeparator(entry)).toThrow('vitest.version: received "6.0.0"')
		} finally {
			scratch.destroy()
		}
	})
	// H1v
	it('reads space-joined JSON reporter titles and refuses altered bytes', () => {
		const scratch = createScratch({ prefix: 'capture-case-titles-' })
		try {
			const report = JSON.stringify({
				numTotalTests: 1,
				success: true,
				testResults: [
					{
						name: '/workspace/tests/journey.test.ts',
						assertionResults: [
							{
								fullName: 'tests/journey.test.ts outer suite inner case',
								ancestorTitles: ['tests/journey.test.ts', 'outer suite'],
								title: 'inner case',
								status: 'passed',
								duration: 1,
								failureMessages: [],
							},
						],
					},
				],
			})
			scratch.write('report.json', report)
			const receipt = createReceiptFixture({
				report: { file: 'report.json', digest: computeCaptureHash(report) },
			})
			scratch.write('registry.json', JSON.stringify(createRegistryFixture({ receipts: [receipt] })))
			expect(readCaptureTitles(scratch.path, resolve(scratch.path, 'registry.json'))).toEqual({
				'tests/journey.test.ts outer suite inner case': [
					'tests/journey.test.ts',
					'outer suite',
					'inner case',
				],
			})
			scratch.write('report.json', `${report}\n`)
			expect(
				captureError(() => readCaptureTitles(scratch.path, resolve(scratch.path, 'registry.json'))),
			).toMatchObject({ code: 'REGISTRY', message: expect.stringContaining('digest differs') })
			expect(
				captureError(() => readCaptureTitles(scratch.path, resolve(scratch.path, 'absent.json'))),
			).toMatchObject({
				code: 'REGISTRY',
				message: expect.stringContaining('Missing accepted registry'),
			})
		} finally {
			scratch.destroy()
		}
	})

	it('refuses a version-1 registry for case titles with the removal and the refresh commands', () => {
		const scratch = createScratch({ prefix: 'capture-case-titles-version-' })
		try {
			const file = resolve(scratch.path, 'registry.json')
			scratch.write('registry.json', JSON.stringify({ ...createRegistryFixture(), version: 1 }))
			const error = captureError(() => readCaptureTitles(scratch.path, file))
			expect(isCaptureError(error) && error.code).toBe('EVIDENCE')
			expect(error).toHaveProperty(
				'message',
				`Registry version 1 at ${file} is not version ${String(CAPTURE_VERSION)}, and no other version is converted. Remove ${file}, ${resolve(scratch.path, 'manifest.json')}, and ${resolve(scratch.path, 'lookups.json')}, then refresh explicitly with: capture registry, then capture frames all`,
			)
		} finally {
			scratch.destroy()
		}
	})

	it('selects an exact nested case and final case through a real nested Vitest run', () => {
		const scratch = createScratch({ prefix: 'capture-selection-' })
		try {
			const entry = resolve(process.env.CAPTURE_VITEST_ENTRY ?? 'node_modules/vitest/vitest.mjs')
			const testModule = pathToFileURL(resolve(dirname(entry), 'dist/index.js')).href
			const decoy = ['outer suite', 'inner [group]', 'exact (case)'].join(' ')
			scratch.write(
				'nested.test.ts',
				`import { describe, it, expect } from ${JSON.stringify(testModule)}\nit(${JSON.stringify(decoy)}, () => { throw new Error('selected the other major separator') }); describe('outer suite', () => { describe('inner [group]', () => { it('exact (case)', () => expect(true).toBe(true)); it('exact (case) extra', () => { throw new Error('selected an inexact case') }); it('final case', () => expect(true).toBe(true)); it('other', () => { throw new Error('broadened selection') }) }) })\n`,
			)
			scratch.write('package.json', '{"type":"module"}\n')
			scratch.write(
				'vite.config.ts',
				`export default { root: ${JSON.stringify(scratch.path)}, test: { include: ['nested.test.ts'] } }\n`,
			)
			const args = buildCaptureArguments({
				...BASE,
				entry,
				case: 'outer suite inner [group] exact (case)',
				final: 'outer suite inner [group] final case',
				titles: {
					'outer suite inner [group] exact (case)': [
						'outer suite',
						'inner [group]',
						'exact (case)',
					],
					'outer suite inner [group] final case': ['outer suite', 'inner [group]', 'final case'],
				},
			})
			const pattern = args[args.indexOf('-t') + 1]
			if (pattern === undefined) throw new Error('No exact-case pattern')
			const run = spawnSync(
				process.execPath,
				[
					entry,
					'run',
					'--config',
					resolve(scratch.path, 'vite.config.ts'),
					'-t',
					pattern,
					'--reporter=json',
					`--outputFile.json=${resolve(scratch.path, 'report.json')}`,
				],
				{ encoding: 'utf8', windowsHide: true, timeout: 30_000 },
			)
			expect({ code: run.status, stderr: run.stderr }).toEqual({ code: 0, stderr: '' })
			expect(parseJSON(scratch.read('report.json') ?? '')).toMatchObject({
				numPassedTests: 2,
				numPendingTests: 3,
			})
		} finally {
			scratch.destroy()
		}
	})

	it('adds no projects and no pattern when none are given', () => {
		const args = buildCaptureArguments({ ...BASE, projects: [] })
		expect(args).not.toContain('--project')
		expect(args).not.toContain('-t')
	})

	it('forwards a mode right after the wrapper, and adds none when absent', () => {
		expect(buildCaptureArguments({ ...BASE, mode: 'vue' }).slice(2, 6)).toEqual([
			'--config',
			BASE.config,
			'--mode',
			'vue',
		])
		expect(buildCaptureArguments(BASE)).not.toContain('--mode')
		expect(buildCaptureArguments({ ...BASE, mode: '-custom' })).toContain('--mode=-custom')
	})
})

describe('readCaptureArguments', () => {
	const ROOT = resolve('workspace')

	it('reads a selector, every flag, and an absolute wrapper path', () => {
		expect(
			readCaptureArguments(
				[
					'app:mail',
					'--variant',
					'wide',
					'--variant',
					'phone',
					'--state',
					'inbox',
					'--case',
					'a case',
					'--portfolio',
					'gallery',
					'--config',
					'other.config.ts',
				],
				'stale',
				ROOT,
				'default.config.ts',
			),
		).toEqual({
			selector: 'app:mail',
			config: resolve(ROOT, 'other.config.ts'),
			variants: ['wide', 'phone'],
			case: 'a case',
			state: 'inbox',
			portfolio: 'gallery',
		})
	})

	it('falls back to the default wrapper, leaves absent fields out, and accepts an absolute config', () => {
		const bare = readCaptureArguments([], 'journey', ROOT, 'configs/default.config.ts')
		expect(bare).toEqual({ config: resolve(ROOT, 'configs/default.config.ts'), variants: [] })
		expect('selector' in bare).toBe(false)
		const absolute = resolve('elsewhere', 'wrapper.config.ts')
		expect(readCaptureArguments(['app', '--config', absolute], 'journey', ROOT, 'x').config).toBe(
			absolute,
		)
	})

	it('reads a state under capture and a flag in any position', () => {
		expect(readCaptureArguments(['--state', 'inbox', 'app'], 'capture', ROOT, 'x')).toMatchObject({
			selector: 'app',
			state: 'inbox',
		})
	})

	it.each(ARGUMENT_REFUSALS)('refuses $title as a usage failure', ({ command, argv, message }) => {
		const failure = captureError(() => readCaptureArguments(argv, command, ROOT, 'x'))
		expect(isCaptureError(failure)).toBe(true)
		expect(failure).toMatchObject({ code: 'USAGE', message: expect.stringContaining(message) })
	})
})

describe('describeCaptureSelectorFault', () => {
	const SELECTORS = ['app', 'app:mail', 'tools']

	it.each(['all', 'app', 'app:mail', 'tools'])('names nothing wrong with %s', (selector) => {
		expect(describeCaptureSelectorFault(selector, SELECTORS)).toBeUndefined()
	})

	it.each([
		{ selector: 'missing', label: 'scope', segment: 'missing' },
		{ selector: 'missing:mail', label: 'scope', segment: 'missing' },
		{ selector: 'app:missing', label: 'owner', segment: 'missing' },
		{ selector: 'app:mail:deep', label: 'owner', segment: 'deep' },
		{ selector: 'tools:search', label: 'owner', segment: 'search' },
	])('names the first unknown segment of $selector', ({ selector, label, segment }) => {
		const fault = describeCaptureSelectorFault(selector, SELECTORS)
		expect(fault).toContain(`Unknown ${label}: ${JSON.stringify(segment)}`)
		expect(fault).toContain(`selector: received ${JSON.stringify(selector)}`)
		expect(fault).toContain('obsolete owner paths are not aliases')
		expect(fault).toContain('valid candidates: ["all","app","app:mail","tools"]')
	})
})

describe('readCapturePortfolios', () => {
	it('reads each root in declaration order', () => {
		const roots = [
			{ portfolio: 'frames', directory: 'out/frames', scoped: true },
			{ portfolio: 'extras', directory: 'out/extras', scoped: false },
		]
		expect(readCapturePortfolios(roots, 'portfolios')).toEqual(roots)
		expect(readCapturePortfolios([], 'portfolios')).toEqual([])
	})

	it('refuses every field a root does not declare', () => {
		expect(() =>
			readCapturePortfolios(
				[{ portfolio: 'frames', directory: 'out/frames', scoped: true, extra: 1 }],
				'portfolios',
			),
		).toThrow('unexpected: ["extra"]')
	})

	it('names the subject in a refusal for a missing list', () => {
		expect(
			captureError(() => readCapturePortfolios(undefined, 'standalone portfolios')),
		).toMatchObject({
			message: expect.stringContaining('The wrapper provides no standalone portfolios'),
			code: 'HOST',
		})
	})
})

describe('describeCapturePortfolios', () => {
	it('separates primary roots from standalone ones and keeps every field', () => {
		expect(
			describeCapturePortfolios({
				portfolios: [{ portfolio: 'frames', directory: 'out/frames', scoped: true }],
				standalone: [{ portfolio: 'gallery', directory: 'out/gallery', scoped: false }],
			}),
		).toEqual(['primary frames out/frames true', 'standalone gallery out/gallery false'])
		expect(describeCapturePortfolios({ portfolios: [], standalone: [] })).toEqual([])
	})
})

describe('readCaptureProject', () => {
	it('preserves absent, empty, and declared uniform scopes', () => {
		expect(readCaptureProject(createProjectFixture()).uniform).toBeUndefined()
		expect(readCaptureProject(createProjectFixture({ provide: { uniform: [] } })).uniform).toEqual(
			[],
		)
		expect(
			readCaptureProject(
				createProjectFixture({ provide: { uniform: ['pages', 'examples:board'] } }),
			).uniform,
		).toEqual(['pages', 'examples:board'])
	})

	it('reads a string name, the tags, and every host declaration', () => {
		expect(readCaptureProject(createProjectFixture())).toEqual({
			name: 'bench:wide',
			variant: 'wide',
			tags: ['owner:app', 'app'],
			variants: ['wide', 'compact'],
			directory: '/workspace/out/frames',
			record: 'out/frames/runs/direct-1/wide.json',
			inputs: ['lib/**'],
			final: RUNNER_FINAL,
			first: 'compact',
			portfolios: [{ portfolio: 'frames', directory: 'out/frames', scoped: true }],
			standalone: [],
		})
	})

	it('reads the values a wrapper provides as the core provided-context type declares them', () => {
		expect(
			readCaptureProject({
				name: 'journey:light-390',
				tags: [{ name: 'owner:pages' }, { name: 'pages' }],
				provide: CAPTURE_PROVIDED_FIXTURE,
			}),
		).toEqual({
			name: 'journey:light-390',
			variant: 'light-390',
			tags: ['owner:pages', 'pages'],
			variants: ['light-390', 'light-320'],
			directory: 'tmp/captures/states',
			record: 'tmp/captures/states/runs/run-1/selected/light-390.json',
			inputs: ['src/**', 'tests/setup.ts'],
			final: 'Fixture closes the run',
			first: 'light-390',
			uniform: ['pages'],
			portfolios: [
				{ portfolio: 'states', directory: 'tmp/captures/states', scoped: true },
				{ portfolio: 'focused', directory: 'tmp/captures/focused', scoped: false },
			],
			standalone: [],
		})
	})

	it('reads an object name through its label, standalone roots, and a project without tags', () => {
		const project = readCaptureProject(
			createProjectFixture({
				name: { label: 'bench:wide', color: 'green' },
				tags: undefined,
				provide: {
					standalone: [{ portfolio: 'gallery', directory: 'out/gallery', scoped: false }],
				},
			}),
		)
		expect(project).toMatchObject({
			name: 'bench:wide',
			tags: [],
			standalone: [{ portfolio: 'gallery', directory: 'out/gallery', scoped: false }],
		})
	})

	it.each(PROJECT_REFUSALS)('refuses $title', ({ overrides, message, code }) => {
		const failure = captureError(() => readCaptureProject(createProjectFixture(overrides)))
		expect(isCaptureError(failure)).toBe(true)
		expect(failure).toMatchObject({ code })
		expect(failure instanceof Error ? failure.message : '').toContain(message)
	})

	it.each([undefined, null, 'journey:wide', 42, []])(
		'refuses the non-record configuration %s',
		(value) => {
			expect(captureError(() => readCaptureProject(value))).toMatchObject({
				message: expect.stringContaining('Unsupported journey project name'),
				code: 'HOST',
			})
		},
	)
})

describe('requireCaptureProjects', () => {
	const FIRST = readCaptureProject(createProjectFixture())
	const SECOND = { ...FIRST, name: 'bench:compact', variant: 'compact' }

	it('returns the first project of an agreeing set', () => {
		expect(requireCaptureProjects([FIRST, SECOND])).toBe(FIRST)
		expect(requireCaptureProjects([FIRST])).toBe(FIRST)
	})

	it.each([
		{ title: 'a different directory', patch: { directory: '/workspace/out/other' } },
		{ title: 'a different final case', patch: { final: 'another final case' } },
		{ title: 'a different first variant', patch: { first: 'wide' } },
		{ title: 'an empty uniform declaration instead of absence', patch: { uniform: [] } },
		{ title: 'an added uniform declaration', patch: { uniform: ['pages'] } },
		{ title: 'different inputs', patch: { inputs: ['lib/**', 'specs/**'] } },
		{ title: 'different declared variants', patch: { variants: ['wide'] } },
		{
			title: 'different portfolio roots',
			patch: { portfolios: [{ portfolio: 'frames', directory: 'out/frames', scoped: false }] },
		},
		{
			title: 'an added standalone root',
			patch: { standalone: [{ portfolio: 'gallery', directory: 'out/gallery', scoped: false }] },
		},
	])('refuses $title between two projects', ({ patch }) => {
		expect(
			captureError(() => requireCaptureProjects([FIRST, { ...SECOND, ...patch }])),
		).toMatchObject({
			message: 'Host project integrity declarations disagree',
			code: 'HOST',
		})
	})

	it('treats inputs and variants as populations, not sequences', () => {
		const reordered = { ...SECOND, variants: [...FIRST.variants].toReversed() }
		expect(requireCaptureProjects([FIRST, reordered])).toBe(FIRST)
	})

	it('compares uniform scopes as populations and refuses different or omitted scopes', () => {
		const first = { ...FIRST, uniform: ['pages', 'examples'] }
		expect(requireCaptureProjects([first, { ...SECOND, uniform: ['examples', 'pages'] }])).toBe(
			first,
		)
		expect(
			requireCaptureProjects([
				{ ...FIRST, uniform: [] },
				{ ...SECOND, uniform: [] },
			]),
		).toEqual({
			...FIRST,
			uniform: [],
		})
		expect(
			captureError(() => requireCaptureProjects([first, { ...SECOND, uniform: ['pages'] }])),
		).toMatchObject({ code: 'HOST', message: 'Host project integrity declarations disagree' })
		expect(captureError(() => requireCaptureProjects([first, SECOND]))).toMatchObject({
			code: 'HOST',
			message: 'Host project integrity declarations disagree',
		})
	})

	it('refuses an empty set, a repeated label, and a repeated variant case-folded', () => {
		expect(captureError(() => requireCaptureProjects([]))).toMatchObject({
			message: 'No host project declares integrity inputs',
			code: 'HOST',
		})
		expect(
			captureError(() => requireCaptureProjects([FIRST, { ...SECOND, name: FIRST.name }])),
		).toMatchObject({
			message: 'Duplicate journey projects: bench:wide, bench:wide',
			code: 'EVIDENCE',
		})
		expect(
			captureError(() => requireCaptureProjects([FIRST, { ...SECOND, variant: 'WIDE' }])),
		).toMatchObject({
			message: 'Duplicate journey project variants: wide, WIDE',
			code: 'EVIDENCE',
		})
	})
})

describe('buildCaptureRequestRefusal', () => {
	it('names the file, carries it as context, and keeps the cause only when there is one', () => {
		const bare = buildCaptureRequestRefusal('/workspace/var/requests/selection-1.json')
		expect(bare).toMatchObject({
			message: 'Invalid journey selection request: /workspace/var/requests/selection-1.json',
			code: 'HOST',
			context: { file: '/workspace/var/requests/selection-1.json' },
		})
		expect('cause' in bare).toBe(false)
		const cause = new Error('root cause')
		expect(buildCaptureRequestRefusal('f', cause).cause).toBe(cause)
	})
})

describe('readCaptureRequest', () => {
	const PPID = 424242
	const ARGV = ['/workspace/run.ts', 'case with \'single\' and "double" quotes', '--flag']

	it('returns nothing when the parent wrote no request', () => {
		const scratch = createScratch({ prefix: 'request-' })
		try {
			expect(readCaptureRequest(createWireOptions(scratch.path, PPID, ARGV))).toBeUndefined()
		} finally {
			scratch.destroy()
		}
	})

	it('ignores a truncated legacy file and a whole or truncated file under another process id', () => {
		const scratch = createScratch({ prefix: 'request-' })
		try {
			scratch.write('selection.json', '{"pid":')
			scratch.write(`selection-${String(PPID + 1)}.json`, '{"pid":')
			scratch.write(
				`selection-${String(PPID + 2)}.json`,
				JSON.stringify(createWireRequest(PPID + 2, ARGV)),
			)
			expect(readCaptureRequest(createWireOptions(scratch.path, PPID, ARGV))).toBeUndefined()
		} finally {
			scratch.destroy()
		}
	})

	it('returns the validated request with the wrapper path and process id the wrapper supplies', () => {
		const scratch = createScratch({ prefix: 'request-' })
		try {
			const record = createWireRequest(PPID, ARGV, { case: 'a case', state: 'inbox' })
			scratch.write(`selection-${String(PPID)}.json`, JSON.stringify(record))
			expect(readCaptureRequest(createWireOptions(scratch.path, PPID, ARGV))).toEqual({
				version: CAPTURE_VERSION,
				id: 'wire-1',
				stage: 'narrow',
				config: WIRE_CONFIG,
				pid: PPID,
				command: 'capture',
				selector: 'app:mail',
				case: 'a case',
				variants: ['compact'],
				args: ARGV,
				state: 'inbox',
			})
		} finally {
			scratch.destroy()
		}
	})

	it('refuses a child whose progress argument differs from the one the stage request carries', () => {
		const scratch = createScratch({ prefix: 'request-' })
		try {
			const options = {
				entry: '/workspace/node_modules/vitest/vitest.mjs',
				config: '/workspace/configs/bench.config.ts',
				report: '/workspace/tmp/capture/runs/wire-1/capture-narrow.json',
				progress: '/workspace/tmp/capture/runs/wire-1/narrow.progress.jsonl',
				projects: ['bench:compact'],
				filter: 'owner:app:mail && app:mail',
				final: RUNNER_FINAL,
			}
			const args = buildCaptureArguments(options)
			scratch.write(`selection-${String(PPID)}.json`, JSON.stringify(createWireRequest(PPID, args)))
			expect(readCaptureRequest(createWireOptions(scratch.path, PPID, args))?.args).toEqual(args)
			const moved = buildCaptureArguments({
				...options,
				progress: '/workspace/tmp/capture/runs/wire-1/other.progress.jsonl',
			})
			expect(
				captureError(() => readCaptureRequest(createWireOptions(scratch.path, PPID, moved))),
			).toMatchObject({
				code: 'HOST',
				message: expect.stringContaining('arguments differ from the process arguments'),
			})
		} finally {
			scratch.destroy()
		}
	})

	it('leaves out an absent case and state', () => {
		const scratch = createScratch({ prefix: 'request-' })
		try {
			scratch.write(`selection-${String(PPID)}.json`, JSON.stringify(createWireRequest(PPID, ARGV)))
			const request = readCaptureRequest(createWireOptions(scratch.path, PPID, ARGV))
			expect(request).toBeDefined()
			expect(request !== undefined && 'case' in request).toBe(false)
			expect(request !== undefined && 'state' in request).toBe(false)
			expect(request !== undefined && 'mode' in request).toBe(false)
		} finally {
			scratch.destroy()
		}
	})

	it('retains the selected mode from the request', () => {
		const scratch = createScratch({ prefix: 'request-mode-' })
		try {
			scratch.write(
				`selection-${String(PPID)}.json`,
				JSON.stringify(createWireRequest(PPID, ARGV, { mode: 'vue' })),
			)
			expect(readCaptureRequest(createWireOptions(scratch.path, PPID, ARGV))?.mode).toBe('vue')
		} finally {
			scratch.destroy()
		}
	})

	it.each([
		{ title: 'a scope that owns the selector', selector: 'app' },
		{ title: 'an exact owner path', selector: 'tools:search' },
		{ title: 'the all selector', selector: 'all' },
	])('accepts $title', ({ selector }) => {
		const scratch = createScratch({ prefix: 'request-' })
		try {
			scratch.write(
				`selection-${String(PPID)}.json`,
				JSON.stringify(createWireRequest(PPID, ARGV, { selector })),
			)
			expect(readCaptureRequest(createWireOptions(scratch.path, PPID, ARGV))?.selector).toBe(
				selector,
			)
		} finally {
			scratch.destroy()
		}
	})

	it('accepts a journey and several variants in any declared order', () => {
		const scratch = createScratch({ prefix: 'request-' })
		try {
			scratch.write(
				`selection-${String(PPID)}.json`,
				JSON.stringify(
					createWireRequest(PPID, ARGV, { command: 'journey', variants: ['phone', 'wide'] }),
				),
			)
			expect(readCaptureRequest(createWireOptions(scratch.path, PPID, ARGV))).toMatchObject({
				command: 'journey',
				variants: ['phone', 'wide'],
			})
		} finally {
			scratch.destroy()
		}
	})

	it.each(WIRE_REFUSALS)('refuses $title and names the field', ({ patch, message }) => {
		const scratch = createScratch({ prefix: 'request-' })
		try {
			scratch.write(
				`selection-${String(PPID)}.json`,
				JSON.stringify(createWireRequest(PPID, ARGV, patch)),
			)
			const failure = captureError(() =>
				readCaptureRequest(createWireOptions(scratch.path, PPID, ARGV)),
			)
			expect(isCaptureError(failure)).toBe(true)
			expect(failure).toMatchObject({ code: 'HOST' })
			expect(failure instanceof Error ? failure.message : '').toContain(message)
		} finally {
			scratch.destroy()
		}
	})

	it.each(WIRE_BYTES)('refuses the parent request bytes %s and names the file', (text) => {
		const scratch = createScratch({ prefix: 'request-' })
		try {
			const file = scratch.write(`selection-${String(PPID)}.json`, text)
			expect(
				captureError(() => readCaptureRequest(createWireOptions(scratch.path, PPID, ARGV))),
			).toMatchObject({
				message: `Invalid journey selection request: ${file}`,
				code: 'HOST',
			})
		} finally {
			scratch.destroy()
		}
	})

	it('refuses a wrong process id inside the parent file, names the file, and carries the reason', () => {
		const scratch = createScratch({ prefix: 'request-' })
		try {
			const name = `selection-${String(PPID)}.json`
			const file = scratch.write(name, JSON.stringify(createWireRequest(PPID + 1000000, ARGV)))
			const failure = captureError(() =>
				readCaptureRequest(createWireOptions(scratch.path, PPID, ARGV)),
			)
			expect(failure).toMatchObject({
				message: `Invalid journey selection request: ${file}`,
				code: 'HOST',
			})
			expect(failure instanceof Error ? failure.cause : undefined).toMatchObject({
				message: 'Journey selection request does not belong to the parent process',
			})
			// The control: the same request under the right process id is accepted.
			scratch.write(name, JSON.stringify(createWireRequest(PPID, ARGV)))
			expect(readCaptureRequest(createWireOptions(scratch.path, PPID, ARGV))?.pid).toBe(PPID)
		} finally {
			scratch.destroy()
		}
	})

	it('refuses a parent file the host cannot read as a file and carries the host error', () => {
		const scratch = createScratch({ prefix: 'request-' })
		try {
			scratch.ensure(`selection-${String(PPID)}.json`)
			const failure = captureError(() =>
				readCaptureRequest(createWireOptions(scratch.path, PPID, ARGV)),
			)
			expect(failure).toMatchObject({ code: 'HOST' })
			expect(failure instanceof Error ? failure.cause : undefined).toBeInstanceOf(Error)
		} finally {
			scratch.destroy()
		}
	})

	it.each([
		{ title: 'an extra argument', argv: [...ARGV, 'extra'] },
		{ title: 'a missing argument', argv: ARGV.slice(0, -1) },
		{ title: 'a changed argument', argv: [ARGV[0] ?? '', 'another', '--flag'] },
		{ title: 'a reordered pair', argv: [ARGV[1] ?? '', ARGV[0] ?? '', '--flag'] },
		{ title: 'no arguments', argv: [] },
	])('refuses $title between the request and the process arguments', ({ argv }) => {
		const scratch = createScratch({ prefix: 'request-' })
		try {
			const file = scratch.write(
				`selection-${String(PPID)}.json`,
				JSON.stringify(createWireRequest(PPID, ARGV)),
			)
			expect(
				captureError(() => readCaptureRequest(createWireOptions(scratch.path, PPID, argv))),
			).toMatchObject({
				message: `Journey selection request arguments differ from the process arguments: ${file}`,
				code: 'HOST',
			})
			// The control: the recorded arguments themselves are accepted.
			expect(readCaptureRequest(createWireOptions(scratch.path, PPID, ARGV))).toBeDefined()
		} finally {
			scratch.destroy()
		}
	})

	it('refuses a request whose arguments are not a list of strings', () => {
		const scratch = createScratch({ prefix: 'request-' })
		try {
			scratch.write(
				`selection-${String(PPID)}.json`,
				JSON.stringify(createWireRequest(PPID, ARGV, { args: [1, 2, 3] })),
			)
			expect(
				captureError(() => readCaptureRequest(createWireOptions(scratch.path, PPID, ARGV))),
			).toMatchObject({
				message: expect.stringContaining('arguments differ from the process arguments'),
			})
		} finally {
			scratch.destroy()
		}
	})

	it('reads the directory the runner handed this child when the wrapper names none', async () => {
		const scratch = createScratch({ prefix: 'request-' })
		try {
			scratch.write(`selection-${String(PPID)}.json`, JSON.stringify(createWireRequest(PPID, ARGV)))
			const options = createWireOptions(scratch.path, PPID, ARGV)
			await withEnvironment({ CAPTURE_REQUESTS: scratch.path }, async () => {
				expect(
					readCaptureRequest({
						ppid: options.ppid,
						argv: options.argv,
						config: options.config,
						owners: options.owners,
						variants: options.variants,
					})?.pid,
				).toBe(PPID)
			})
		} finally {
			scratch.destroy()
		}
	})

	it('refuses a discovery request as no stage request, so a wrapper that skipped its answer fails loudly', () => {
		const scratch = createScratch({ prefix: 'request-' })
		try {
			scratch.write(
				`selection-${String(PPID)}.json`,
				JSON.stringify(createWireRequest(PPID, ARGV, { phase: 'discover' })),
			)
			expect(
				captureError(() => readCaptureRequest(createWireOptions(scratch.path, PPID, ARGV))),
			).toMatchObject({
				code: 'HOST',
				message: expect.stringContaining('Invalid journey selection request'),
			})
		} finally {
			scratch.destroy()
		}
	})
})

describe('readCaptureReaderArguments', () => {
	const ROOT = resolve('workspace')
	const DEFAULTS = { config: 'configs/default.config.ts', journeys: 'tmp/default-journeys' }
	it('accepts equals values after the leading selector and retains each selected variant', () => {
		const command = readCaptureReaderArguments(
			['app', '--variant=wide', '--variant=phone', '--case=-draft', '--output=sheets'],
			ROOT,
			DEFAULTS,
		)
		expect(command.reader.selection).toEqual({
			selector: 'app',
			variants: ['wide', 'phone'],
			case: '-draft',
		})
		expect(command.output).toBe(resolve(ROOT, 'sheets'))
	})

	it.each([
		['--variant=wide', 'app'],
		['app', '--'],
		['app', '--output='],
		['app', '--plan'],
		['app', '--output=a', '--output=b'],
	])('keeps reader positional and option refusals for %j', (...argv) => {
		expect(captureError(() => readCaptureReaderArguments(argv, ROOT, DEFAULTS))).toMatchObject({
			code: 'USAGE',
		})
	})

	it('reads a selector and every flag into absolute paths', () => {
		expect(
			readCaptureReaderArguments(
				[
					'app:mail',
					'--variant',
					'wide',
					'--variant',
					'phone',
					'--state',
					'inbox',
					'--case',
					'a case',
					'--portfolio',
					'gallery',
					'--config',
					'other.config.ts',
					'--journeys',
					'journeys',
					'--checks',
					'checks.ts',
					'--output',
					'sheets',
				],
				ROOT,
				DEFAULTS,
			),
		).toEqual({
			reader: {
				root: ROOT,
				config: resolve(ROOT, 'other.config.ts'),
				journeys: resolve(ROOT, 'journeys'),
				checks: resolve(ROOT, 'checks.ts'),
				selection: {
					selector: 'app:mail',
					variants: ['wide', 'phone'],
					state: 'inbox',
					case: 'a case',
					portfolio: 'gallery',
				},
			},
			output: resolve(ROOT, 'sheets'),
		})
	})

	it('falls back to the defaults and leaves every absent field out', () => {
		const command = readCaptureReaderArguments(['app'], ROOT, DEFAULTS)
		expect(command).toEqual({
			reader: {
				root: ROOT,
				config: resolve(ROOT, 'configs/default.config.ts'),
				journeys: resolve(ROOT, 'tmp/default-journeys'),
				selection: { selector: 'app' },
			},
		})
		expect('output' in command).toBe(false)
		expect('checks' in command.reader).toBe(false)
		expect('variants' in command.reader.selection).toBe(false)
	})

	it('keeps an absolute path as given', () => {
		const absolute = resolve('elsewhere', 'wrapper.config.ts')
		expect(
			readCaptureReaderArguments(['app', '--config', absolute], ROOT, DEFAULTS).reader.config,
		).toBe(absolute)
	})

	it.each([
		{ title: 'no arguments', argv: [], message: 'Usage: capture sheets <selector>' },
		{
			title: 'a flag where the selector belongs',
			argv: ['--variant', 'wide'],
			message: 'Usage: capture sheets <selector>',
		},
		{
			title: 'an unknown flag',
			argv: ['app', '--changed', 'HEAD'],
			message: "Unknown option '--changed'",
		},
		{
			title: 'a second positional argument',
			argv: ['app', 'tools'],
			message: 'Usage: capture sheets <selector>',
		},
		{
			title: 'a flag with no value',
			argv: ['app', '--variant'],
			message: "Option '--variant <value>' argument missing",
		},
		{
			title: 'a flag followed by a flag',
			argv: ['app', '--variant', '--state', 'x'],
			message: "Option '--variant' argument is ambiguous",
		},
		{ title: 'a blank value', argv: ['app', '--case', ''], message: 'Missing value: --case' },
		{
			title: 'a repeated state',
			argv: ['app', '--state', 'a', '--state', 'b'],
			message: 'Repeated option: --state',
		},
		{
			title: 'a repeated output',
			argv: ['app', '--output', 'a', '--output', 'b'],
			message: 'Repeated option: --output',
		},
		{
			title: 'a repeated checks module',
			argv: ['app', '--checks', 'a.ts', '--checks', 'b.ts'],
			message: 'Repeated option: --checks',
		},
	])('refuses $title as a usage failure', ({ argv, message }) => {
		const failure = captureError(() => readCaptureReaderArguments(argv, ROOT, DEFAULTS))
		expect(isCaptureError(failure)).toBe(true)
		expect(failure).toMatchObject({ code: 'USAGE', message: expect.stringContaining(message) })
	})
})

describe('readCaptureViewport', () => {
	const VARIANTS_LIST = [
		{ name: 'light-390', width: 390, height: 844 },
		{ name: 'dark-1280', width: 1280, height: 800, extra: true },
	]

	it('reads the producing variant geometry and drops what the wrapper added', () => {
		expect(
			readCaptureViewport({ provide: { variant: 'dark-1280', variants: VARIANTS_LIST } }),
		).toEqual({
			name: 'dark-1280',
			width: 1280,
			height: 800,
		})
	})

	it.each([
		{ title: 'a value that is not a record', test: 3, message: 'declares no viewport geometry' },
		{ title: 'no provided values', test: {}, message: 'declares no viewport geometry' },
		{
			title: 'variants that are names only',
			test: { provide: { variant: 'a', variants: [{ name: 'a' }] } },
			message: 'declares no viewport geometry',
		},
		{
			title: 'a zero width',
			test: { provide: { variant: 'a', variants: [{ name: 'a', width: 0, height: 1 }] } },
			message: 'declares no viewport geometry',
		},
		{
			title: 'a variant that is no portable identity',
			test: { provide: { variant: 'a b', variants: [{ name: 'a b', width: 1, height: 1 }] } },
			message: 'declares no viewport geometry',
		},
		{
			title: 'a producing variant outside the list',
			test: { provide: { variant: 'phone', variants: VARIANTS_LIST } },
			message: 'no declared producing viewport',
		},
		{
			title: 'no producing variant',
			test: { provide: { variants: VARIANTS_LIST } },
			message: 'no declared producing viewport',
		},
	])('refuses $title as a host fault', ({ test, message }) => {
		const failure = captureError(() => readCaptureViewport(test))
		expect(isCaptureError(failure)).toBe(true)
		expect(failure).toMatchObject({ code: 'HOST', message: expect.stringContaining(message) })
	})
})

describe('buildCaptureIntegrityOptions', () => {
	const ROOT = resolve('/workspace')
	const GALLERY = { portfolio: 'gallery', directory: 'out/gallery', scoped: false }

	it('derives the primary directory, its evidence documents, and every authorized root', () => {
		const project = readCaptureProject(createProjectFixture())
		expect(buildCaptureIntegrityOptions(ROOT, project)).toEqual({
			root: ROOT,
			directory: 'out/frames',
			inputs: ['lib/**'],
			registry: 'out/frames/registry.json',
			manifest: 'out/frames/manifest.json',
			lookups: 'out/frames/lookups.json',
			portfolios: project.portfolios,
		})
	})

	it('reads a standalone root alone, with its evidence documents beside its own directory', () => {
		const project = readCaptureProject(createProjectFixture())
		expect(buildCaptureIntegrityOptions(ROOT, project, GALLERY)).toEqual({
			root: ROOT,
			directory: 'out/gallery',
			inputs: ['lib/**'],
			registry: 'out/gallery/registry.json',
			manifest: 'out/gallery/manifest.json',
			lookups: 'out/gallery/lookups.json',
			portfolios: [GALLERY],
		})
	})

	it('refuses a primary directory outside the repository as a host fault', () => {
		const project = readCaptureProject(
			createProjectFixture({ provide: { directory: resolve('/elsewhere/frames') } }),
		)
		const failure = captureError(() => buildCaptureIntegrityOptions(ROOT, project))
		expect(isCaptureError(failure)).toBe(true)
		expect(failure).toMatchObject({
			code: 'HOST',
			message: 'The wrapper provides a directory outside the repository',
		})
	})
})

describe('scanCaptureFrames', () => {
	const PRODUCERS: readonly CaptureProducer[] = [
		{ project: 'journey:light-390', name: 'light-390', width: 390, height: 844 },
		{ project: 'journey:light-1280', name: 'light-1280', width: 1280, height: 800 },
	]

	it('names the kinds a group mixes, in the order the frames arrive', () => {
		expect(
			scanCaptureFrames(
				[createCaptureImageFixture('long', 390, 2000), createCaptureImageFixture('fit', 390, 844)],
				PRODUCERS,
			),
		).toEqual(['Mixed framing: states/pages:mail@390: page, viewport'])
		expect(
			scanCaptureFrames(
				[
					createCaptureImageFixture('narrow', 200, 300),
					createCaptureImageFixture('fit', 390, 844),
					createCaptureImageFixture('long', 390, 2000),
				],
				PRODUCERS,
			),
		).toEqual(['Mixed framing: states/pages:mail@390: crop, viewport, page'])
	})

	it('reports nothing for a group of one kind, or for no frames', () => {
		expect(
			scanCaptureFrames(
				[createCaptureImageFixture('a', 390, 844), createCaptureImageFixture('b', 390, 844)],
				PRODUCERS,
			),
		).toEqual([])
		expect(
			scanCaptureFrames(
				[createCaptureImageFixture('a', 390, 2000), createCaptureImageFixture('b', 390, 3000)],
				PRODUCERS,
			),
		).toEqual([])
		expect(scanCaptureFrames([], PRODUCERS)).toEqual([])
	})

	it('leaves an auxiliary output variant out of its producer group', () => {
		expect(
			scanCaptureFrames(
				[
					createCaptureImageFixture('fit', 390, 844),
					createCaptureImageFixture('aux', 320, 2000, { variant: 'light-320' }),
				],
				PRODUCERS,
			),
		).toEqual([])
	})

	it('groups by owner, so each owner is judged alone', () => {
		const board = { part: 'board' }
		expect(
			scanCaptureFrames(
				[
					createCaptureImageFixture('a', 390, 844),
					createCaptureImageFixture('b', 390, 844),
					createCaptureImageFixture('c', 390, 2000, board),
					createCaptureImageFixture('d', 390, 3000, board),
				],
				PRODUCERS,
			),
		).toEqual([])
		expect(
			scanCaptureFrames(
				[
					createCaptureImageFixture('a', 390, 844),
					createCaptureImageFixture('c', 390, 2000, board),
					createCaptureImageFixture('d', 390, 844, board),
				],
				PRODUCERS,
			),
		).toEqual(['Mixed framing: states/pages:board@390: page, viewport'])
	})

	it('groups by portfolio, so one portfolio mixing sizes does not taint another', () => {
		const focused = { portfolio: 'files-focused' }
		expect(
			scanCaptureFrames(
				[
					createCaptureImageFixture('a', 390, 844),
					createCaptureImageFixture('b', 390, 2000),
					createCaptureImageFixture('c', 390, 844, focused),
					createCaptureImageFixture('d', 390, 844, focused),
				],
				PRODUCERS,
			),
		).toEqual(['Mixed framing: states/pages:mail@390: viewport, page'])
	})

	it('groups by declared viewport width, so each width is judged alone', () => {
		const wide = { project: 'journey:light-1280', variant: 'light-1280' }
		expect(
			scanCaptureFrames(
				[
					createCaptureImageFixture('a', 390, 844),
					createCaptureImageFixture('b', 390, 844),
					createCaptureImageFixture('c', 1280, 800, wide),
					createCaptureImageFixture('d', 1280, 2400, wide),
				],
				PRODUCERS,
			),
		).toEqual(['Mixed framing: states/pages:mail@1280: viewport, page'])
	})

	it('ignores a frame whose project the wrapper does not declare', () => {
		expect(
			scanCaptureFrames(
				[
					createCaptureImageFixture('a', 390, 844),
					createCaptureImageFixture('b', 390, 2000, { project: 'journey:absent' }),
				],
				PRODUCERS,
			),
		).toEqual([])
	})
})

describe('collectCaptureIdentical', () => {
	it('groups the files that share a digest and leaves unique images out', () => {
		expect(
			collectCaptureIdentical([
				createCaptureDigestImageFixture('a.png', 'one'),
				createCaptureDigestImageFixture('b.png', 'two'),
				createCaptureDigestImageFixture('c.png', 'one'),
				createCaptureDigestImageFixture('d.png', 'one'),
			]),
		).toEqual([['a.png', 'c.png', 'd.png']])
	})

	it('reports nothing for unique images or no images', () => {
		expect(
			collectCaptureIdentical([
				createCaptureDigestImageFixture('a.png', 'one'),
				createCaptureDigestImageFixture('b.png', 'two'),
			]),
		).toEqual([])
		expect(collectCaptureIdentical([])).toEqual([])
	})

	it('orders the groups by the first image of each digest and each group by image order', () => {
		expect(
			collectCaptureIdentical(
				[
					['a.png', 'x'],
					['b.png', 'y'],
					['c.png', 'x'],
					['d.png', 'z'],
					['e.png', 'y'],
				].map(([file = '', digest = '']) => createCaptureDigestImageFixture(file, digest)),
			),
		).toEqual([
			['a.png', 'c.png'],
			['b.png', 'e.png'],
		])
	})

	// A2
	it('reads each digest a bounded number of times, so doubling the images at most doubles the reads', () => {
		const [small = 0, large = 0] = [512, 1024].map((count) => {
			const reads = createRecorder<readonly []>()
			const groups = collectCaptureIdentical(
				Array.from({ length: count }, (_, index) => ({
					...createCaptureDigestImageFixture(`${String(index)}.png`, ''),
					get digest() {
						reads.handler()
						return String(index % (count / 2))
					},
				})),
			)
			expect(groups).toHaveLength(count / 2)
			return reads.count
		})
		expect(small).toBeGreaterThan(0)
		expect(large).toBeLessThanOrEqual(2 * small)
	})
})

describe('buildCaptureReaderReport', () => {
	it('carries every preflight member, the identical groups, and each size in report order', () => {
		const selection = { registry: 'registry-digest', entries: [] }
		const freshness = { required: [], entries: [], warnings: [], duration: 12.5 }
		const report = buildCaptureReaderReport({
			selection,
			freshness,
			variants: [],
			directory: 'tmp/captures',
			mixed: ['Mixed framing: states/pages:mail@390: page, viewport'],
			issues: ['Image under 4 KB: tmp/captures/c.png'],
			images: [
				{
					...createCaptureDigestImageFixture('a.png', 'one'),
					picture: { width: 390, height: 844 },
				},
				{ ...createCaptureDigestImageFixture('b.png', 'two'), size: 5120 },
				createCaptureDigestImageFixture('c.png', 'one'),
			],
		})
		expect(Object.keys(report)).toEqual([
			'selection',
			'freshness',
			'mixed',
			'issues',
			'identical',
			'sizes',
			'acceptance',
		])
		expect(report).toEqual({
			selection,
			freshness,
			mixed: ['Mixed framing: states/pages:mail@390: page, viewport'],
			issues: ['Image under 4 KB: tmp/captures/c.png'],
			identical: [['a.png', 'c.png']],
			sizes: [
				{ file: 'a.png', width: 390, height: 844, bytes: 4096 },
				{ file: 'b.png', width: 1, height: 1, bytes: 5120 },
				{ file: 'c.png', width: 1, height: 1, bytes: 4096 },
			],
			acceptance: false,
		})
	})

	it('reports no identical groups and no sizes for a selection with no readable image', () => {
		const report = buildCaptureReaderReport({
			selection: { registry: 'registry-digest', entries: [] },
			freshness: { required: [], entries: [], warnings: [], duration: 0 },
			variants: [],
			directory: 'tmp/captures',
			mixed: [],
			issues: [],
			images: [],
		})
		expect([report.identical, report.sizes, report.acceptance]).toEqual([[], [], false])
	})
})

describe('collectCaptureErrors', () => {
	it('finds uncaught, unhandled, and logged error lines and names the artifact', () => {
		expect(
			collectCaptureErrors(
				'tmp/journey/light-390.txt',
				'ok\nUncaught TypeError: x\nan unhandled rejection\nconsole error: bad\nfine',
			),
		).toEqual([
			'tmp/journey/light-390.txt: Uncaught TypeError: x',
			'tmp/journey/light-390.txt: an unhandled rejection',
			'tmp/journey/light-390.txt: console error: bad',
		])
	})

	it('reports nothing for a clean artifact, or for a word that merely ends in error', () => {
		expect(collectCaptureErrors('a.txt', 'ok\nterror: not a log line\nrecord=x')).toEqual([])
		expect(collectCaptureErrors('a.txt', '')).toEqual([])
	})
})

const PROJECT = { test: createProjectFixture() }

describe('resolveCaptureWrapperProject', () => {
	it('resolves an inline project, a promise of one, and a factory the way Vitest calls it', async () => {
		const invocations: unknown[] = []
		expect(await resolveCaptureWrapperProject(PROJECT)).toBe(PROJECT)
		expect(await resolveCaptureWrapperProject(Promise.resolve(PROJECT))).toBe(PROJECT)
		expect(
			await resolveCaptureWrapperProject((invocation: unknown) => {
				invocations.push(invocation)
				return PROJECT
			}),
		).toBe(PROJECT)
		expect(invocations).toEqual([{ command: 'serve', mode: 'test' }])
	})

	it('hands back a project declared by path unjudged, for the runner to refuse', async () => {
		expect(await resolveCaptureWrapperProject('./project.config.ts')).toBe('./project.config.ts')
	})
})

describe('readCaptureEntry', () => {
	it('reads the declarations and no viewport for a project that declares no geometry', () => {
		const entry = readCaptureEntry(PROJECT)
		expect(entry.project).toEqual(readCaptureProject(PROJECT.test))
		expect(entry.viewport).toBeUndefined()
		expect('viewport' in entry).toBe(false)
	})

	it('reads the producing variant as the viewport when the project declares geometry', () => {
		const geometry = {
			test: createProjectFixture({
				provide: {
					variants: [
						{ name: 'wide', width: 390, height: 844 },
						{ name: 'compact', width: 128, height: 128 },
					],
				},
			}),
		}
		expect(readCaptureEntry(geometry).viewport).toEqual({ name: 'wide', width: 390, height: 844 })
	})

	it.each(['./project.config.ts', 42, null, undefined])(
		'refuses %j as a project that is not declared inline',
		(value) => {
			expect(captureError(() => readCaptureEntry(value))).toMatchObject({
				code: 'HOST',
				message: 'The journey wrapper must declare inline projects',
			})
		},
	)

	it.each(PROJECT_REFUSALS)(
		'refuses $title with the reader that owns the declaration',
		(refusal) => {
			const failure = captureError(() =>
				readCaptureEntry({ test: createProjectFixture(refusal.overrides) }),
			)
			expect(failure).toMatchObject({ code: refusal.code })
			expect(failure instanceof Error ? failure.message : '').toContain(refusal.message)
		},
	)
})

describe('resolveCaptureRequests', () => {
	it('prefers the directory the wrapper names, then the one the runner handed, then the one default', async () => {
		expect(resolveCaptureRequests('named')).toBe(resolve('named'))
		await withEnvironment({ CAPTURE_REQUESTS: resolve('handed') }, async () => {
			expect(resolveCaptureRequests()).toBe(resolve('handed'))
			expect(resolveCaptureRequests('named')).toBe(resolve('named'))
		})
		expect(resolveCaptureRequests()).toBe(resolve(CAPTURE_DEFAULTS.requests))
	})
})

describe('buildCaptureDiscoveryConfig', () => {
	it('builds a fresh configuration that holds no project, no setup file, and nothing to collect', () => {
		const config = buildCaptureDiscoveryConfig()
		expect(config).toEqual({ test: { include: [], passWithNoTests: true, watch: false } })
		expect(buildCaptureDiscoveryConfig()).not.toBe(config)
	})
})

describe('readCaptureDescription', () => {
	const EXPECTED = {
		id: 'run-1',
		nonce: 'nonce-1',
		config: 'wrapper.config.ts',
		parent: 4242,
		pid: 4343,
	}

	it('accepts a description that echoes this exchange and validates each project', () => {
		const input = createCaptureDescriptionFixture(EXPECTED, PROJECT)
		const description = readCaptureDescription(input, EXPECTED)
		expect(description).toMatchObject({ version: CAPTURE_VERSION, ...EXPECTED })
		expect(description.projects).toEqual([readCaptureEntry(PROJECT)])
	})

	it('carries uniform scopes through the discovery description', () => {
		const description = readCaptureDescription(
			createCaptureDescriptionFixture(EXPECTED, PROJECT, {
				projects: [{ test: createProjectFixture({ provide: { uniform: ['pages', 'examples'] } }) }],
			}),
			EXPECTED,
		)
		expect(description.projects.at(0)?.project.uniform).toEqual(['pages', 'examples'])
	})

	it.each([
		{ title: 'another invocation', patch: { id: 'run-2' }, message: 'answers another invocation' },
		{
			title: 'a replayed challenge',
			patch: { nonce: 'old' },
			message: 'answers another challenge',
		},
		{
			title: 'another wrapper',
			patch: { config: 'other.config.ts' },
			message: 'names another wrapper',
		},
		{
			title: 'another parent',
			patch: { parent: 1 },
			message: 'written for another parent process',
		},
		{ title: 'another writer', patch: { pid: 1 }, message: 'not written by the discovery child' },
		{
			title: 'no writer',
			patch: { pid: undefined },
			message: 'missing: ["pid"]',
		},
		{
			title: 'another version',
			patch: { version: 1 },
			message: 'The host description is malformed',
		},
		{ title: 'a project list that is no list', patch: { projects: 'x' }, message: 'malformed' },
		{
			title: 'an empty project list',
			patch: { projects: [] },
			message: 'The wrapper declares no projects',
		},
	])('refuses $title', ({ patch, message }) => {
		const input = createCaptureDescriptionFixture(EXPECTED, PROJECT, patch)
		const failure = captureError(() => readCaptureDescription(input, EXPECTED))
		expect(failure).toMatchObject({ code: 'HOST' })
		expect(failure instanceof Error ? failure.message : '').toContain(message)
	})

	it.each([1, 3])('refuses a version-%j description naming this protocol version', (version) => {
		const input = createCaptureDescriptionFixture(EXPECTED, PROJECT, { version })
		const failure = captureError(() => readCaptureDescription(input, EXPECTED))
		expect(failure).toMatchObject({ code: 'HOST' })
		const message = failure instanceof Error ? failure.message : ''
		expect(message).toContain(`expected { version: ${String(CAPTURE_VERSION)}, id: invocation id`)
		expect(message).not.toContain(`{ version: ${String(version)},`)
	})

	it.each([undefined, null, [], 'text', 42])('refuses %j as no document', (value) => {
		expect(captureError(() => readCaptureDescription(value, EXPECTED))).toMatchObject({
			code: 'HOST',
			message: expect.stringContaining('The host description is malformed'),
		})
	})

	it('refuses an expectation that names no discovery child', () => {
		const input = createCaptureDescriptionFixture(EXPECTED, PROJECT)
		const failure = captureError(() =>
			readCaptureDescription(input, { ...EXPECTED, pid: undefined }),
		)
		expect(failure).toMatchObject({
			code: 'HOST',
			message: expect.stringContaining(
				'The host description was not written by the discovery child',
			),
		})
	})

	it('refuses a project the wrapper declares malformed, with the reader that owns it', () => {
		const input = createCaptureDescriptionFixture(EXPECTED, PROJECT, { projects: [{ test: {} }] })
		const failure = captureError(() => readCaptureDescription(input, EXPECTED))
		expect(failure).toMatchObject({ code: 'HOST' })
	})
})

describe('answerCaptureDiscovery', () => {
	const PPID = 4242
	const ARGV = ['/workspace/node_modules/vitest/vitest.mjs', 'list', '--filesOnly']
	const CONFIG = 'configs/wrapper.config.ts'

	it('writes the projects the wrapper declares, unjudged, to the invocation directory and answers true', async () => {
		const scratch = createScratch({ prefix: 'answer-' })
		try {
			scratch.write(
				`requests/selection-${String(PPID)}.json`,
				JSON.stringify(createCaptureDiscoveryRequest(PPID, ARGV, CONFIG)),
			)
			const directory = resolve(scratch.path, 'requests')
			expect(
				await answerCaptureDiscovery({
					ppid: PPID,
					argv: ARGV,
					directory,
					config: CONFIG,
					projects: [PROJECT, Promise.resolve(PROJECT), () => PROJECT],
				}),
			).toBe(true)
			const written: unknown = parseJSON(scratch.read('requests/runs/run-1/description.json') ?? '')
			expect(written).toEqual({
				version: CAPTURE_VERSION,
				id: 'run-1',
				nonce: 'nonce-1',
				config: CONFIG,
				parent: PPID,
				pid: process.pid,
				projects: [PROJECT, PROJECT, PROJECT],
			})
			expect(scratch.names('requests/runs/run-1')).toEqual(['description.json'])
		} finally {
			scratch.destroy()
		}
	})

	it('answers the same request again from the same process, as Vitest may load a configuration twice', async () => {
		const scratch = createScratch({ prefix: 'answer-' })
		try {
			scratch.write(
				`requests/selection-${String(PPID)}.json`,
				JSON.stringify(createCaptureDiscoveryRequest(PPID, ARGV, CONFIG)),
			)
			const directory = resolve(scratch.path, 'requests')
			expect(
				await answerCaptureDiscovery({
					ppid: PPID,
					argv: ARGV,
					directory,
					config: CONFIG,
					projects: [PROJECT],
				}),
			).toBe(true)
			expect(
				await answerCaptureDiscovery({
					ppid: PPID,
					argv: ARGV,
					directory,
					config: CONFIG,
					projects: [PROJECT],
				}),
			).toBe(true)
		} finally {
			scratch.destroy()
		}
	})

	it('evaluates project factories with the requested mode', async () => {
		const scratch = createScratch({ prefix: 'answer-mode-' })
		const invocations: unknown[] = []
		try {
			const argv = [...ARGV, '--mode', 'vue']
			scratch.write(
				`requests/selection-${String(PPID)}.json`,
				JSON.stringify(
					createCaptureDiscoveryRequest(PPID, argv, CONFIG, {
						mode: 'vue',
					}),
				),
			)
			expect(
				await answerCaptureDiscovery({
					ppid: PPID,
					argv,
					directory: resolve(scratch.path, 'requests'),
					config: CONFIG,
					projects: [
						(invocation: unknown) => {
							invocations.push(invocation)
							return PROJECT
						},
					],
				}),
			).toBe(true)
			expect(invocations).toEqual([{ command: 'serve', mode: 'vue' }])
		} finally {
			scratch.destroy()
		}
	})

	it('reads the directory the runner handed this child when the wrapper names none', async () => {
		const scratch = createScratch({ prefix: 'answer-' })
		try {
			scratch.write(
				`requests/selection-${String(PPID)}.json`,
				JSON.stringify(createCaptureDiscoveryRequest(PPID, ARGV, CONFIG)),
			)
			await withEnvironment({ CAPTURE_REQUESTS: resolve(scratch.path, 'requests') }, async () => {
				expect(
					await answerCaptureDiscovery({
						ppid: PPID,
						argv: ARGV,
						config: CONFIG,
						projects: [PROJECT],
					}),
				).toBe(true)
			})
			expect(scratch.has('requests/runs/run-1/description.json')).toBe(true)
		} finally {
			scratch.destroy()
		}
	})

	it('answers false, and writes nothing, when there is no request, no record, or only a stage request', async () => {
		const scratch = createScratch({ prefix: 'answer-' })
		try {
			const directory = resolve(scratch.path, 'requests')
			scratch.ensure('requests')
			expect(
				await answerCaptureDiscovery({
					ppid: PPID,
					argv: ARGV,
					directory,
					config: CONFIG,
					projects: [PROJECT],
				}),
			).toBe(false)
			const file = `requests/selection-${String(PPID)}.json`
			scratch.write(file, '{')
			expect(
				await answerCaptureDiscovery({
					ppid: PPID,
					argv: ARGV,
					directory,
					config: CONFIG,
					projects: [PROJECT],
				}),
			).toBe(false)
			scratch.write(file, 'null')
			expect(
				await answerCaptureDiscovery({
					ppid: PPID,
					argv: ARGV,
					directory,
					config: CONFIG,
					projects: [PROJECT],
				}),
			).toBe(false)
			scratch.write(file, JSON.stringify(createWireRequest(PPID, ARGV)))
			expect(
				await answerCaptureDiscovery({
					ppid: PPID,
					argv: ARGV,
					directory,
					config: CONFIG,
					projects: [PROJECT],
				}),
			).toBe(false)
			expect(scratch.has('requests/runs')).toBe(false)
		} finally {
			scratch.destroy()
		}
	})

	it.each([
		{
			title: 'a request from another parent',
			patch: { pid: 1 },
			message: 'Invalid journey selection request',
		},
		{ title: 'different arguments', patch: { args: ['other'] }, message: 'arguments differ' },
		{ title: 'another version', patch: { version: 1 }, message: 'invalid version' },
		{ title: 'an identity with a separator', patch: { id: '../run' }, message: 'invalid identity' },
		{ title: 'a challenge with a space', patch: { nonce: 'a b' }, message: 'invalid identity' },
		{ title: 'no challenge', patch: { nonce: undefined }, message: 'invalid identity' },
		{
			title: 'another wrapper',
			patch: { config: 'configs/other.config.ts' },
			message: 'invalid config',
		},
	])('refuses $title as a host fault and writes no answer', async ({ patch, message }) => {
		const scratch = createScratch({ prefix: 'answer-' })
		try {
			scratch.write(
				`requests/selection-${String(PPID)}.json`,
				JSON.stringify(createCaptureDiscoveryRequest(PPID, ARGV, CONFIG, patch)),
			)
			const failure = await readCaptureRejection(
				answerCaptureDiscovery({
					ppid: PPID,
					argv: ARGV,
					directory: resolve(scratch.path, 'requests'),
					config: CONFIG,
					projects: [PROJECT],
				}),
			)
			expect(failure).toMatchObject({ code: 'HOST' })
			expect(failure instanceof Error ? failure.message : '').toContain(message)
			expect(scratch.has('requests/runs')).toBe(false)
		} finally {
			scratch.destroy()
		}
	})

	it('refuses an answer that another process already wrote for the request, and keeps its bytes', async () => {
		const scratch = createScratch({ prefix: 'answer-' })
		try {
			scratch.write(
				`requests/selection-${String(PPID)}.json`,
				JSON.stringify(createCaptureDiscoveryRequest(PPID, ARGV, CONFIG)),
			)
			const prior = JSON.stringify({ pid: process.pid + 1, projects: [] })
			scratch.write('requests/runs/run-1/description.json', prior)
			const failure = await readCaptureRejection(
				answerCaptureDiscovery({
					ppid: PPID,
					argv: ARGV,
					directory: resolve(scratch.path, 'requests'),
					config: CONFIG,
					projects: [PROJECT],
				}),
			)
			expect(failure).toMatchObject({ code: 'HOST' })
			expect(failure instanceof Error ? failure.message : '').toContain('already answered')
			expect(scratch.read('requests/runs/run-1/description.json')).toBe(prior)
		} finally {
			scratch.destroy()
		}
	})
})

describe('readCaptureRegistryArguments', () => {
	it('accepts equals values and keeps a dash-leading mode in the argument vector', () => {
		expect(
			readCaptureRegistryArguments(
				['--mode=-custom', '--variant=wide', '--variant=phone', '--config=alternate.ts'],
				process.cwd(),
				'default.ts',
			),
		).toEqual({ mode: '-custom', variants: ['wide', 'phone'], config: resolve('alternate.ts') })
	})

	it.each([['--mode='], ['--mode=a', '--mode=b'], ['--'], ['--plan'], ['--variant=wide', 'app']])(
		'retains registry refusals for %j',
		(...argv) => {
			expect(
				captureError(() => readCaptureRegistryArguments(argv, process.cwd(), 'default.ts')),
			).toMatchObject({ code: 'USAGE' })
		},
	)
	const ROOT = resolve('workspace')

	it('reads repeated variants, a mode, and an absolute wrapper path', () => {
		expect(
			readCaptureRegistryArguments(
				[
					'--variant',
					'light-390',
					'--mode',
					'vue',
					'--variant',
					'dark-390',
					'--config',
					'other.config.ts',
				],
				ROOT,
				'default.config.ts',
			),
		).toEqual({
			config: resolve(ROOT, 'other.config.ts'),
			variants: ['light-390', 'dark-390'],
			mode: 'vue',
		})
	})

	it('reads --no-bail as a false bail and leaves bail out otherwise', () => {
		expect(readCaptureRegistryArguments(['--no-bail'], ROOT, 'x')).toEqual({
			config: resolve(ROOT, 'x'),
			variants: [],
			bail: false,
		})
		expect('bail' in readCaptureRegistryArguments([], ROOT, 'x')).toBe(false)
	})

	it('falls back to the default wrapper, leaves absent fields out, and accepts an absolute config', () => {
		const bare = readCaptureRegistryArguments([], ROOT, 'configs/default.config.ts')
		expect(bare).toEqual({ config: resolve(ROOT, 'configs/default.config.ts'), variants: [] })
		expect('mode' in bare).toBe(false)
		const absolute = resolve('elsewhere', 'wrapper.config.ts')
		expect(readCaptureRegistryArguments(['--config', absolute], ROOT, 'x').config).toBe(absolute)
	})

	it.each(REGISTRY_ARGUMENT_REFUSALS)('refuses $title as a usage failure', ({ argv, reason }) => {
		const failure = captureError(() => readCaptureRegistryArguments(argv, ROOT, 'x'))
		expect(isCaptureError(failure)).toBe(true)
		expect(failure).toMatchObject({ code: 'USAGE', message: expect.stringContaining(reason) })
	})

	it('names the usage line in a refusal that teaches the command', () => {
		const failure = captureError(() => readCaptureRegistryArguments(['pages:mail'], ROOT, 'x'))
		expect(failure).toMatchObject({
			message: expect.stringContaining(
				'Usage: capture registry [--variant <name>]... [--no-bail] [--mode <name>] [--config <file>]',
			),
		})
	})
})

describe('readCaptureInputs', () => {
	it.runIf(supportsDirectoryLinks())('refuses an input read through an outside junction', () => {
		const scratch = createScratch({ prefix: 'capture-inputs-' })
		const outside = createScratch({ prefix: 'capture-inputs-outside-' })
		try {
			outside.write('source.ts', 'outside')
			symlinkSync(outside.path, resolve(scratch.path, 'src'), 'junction')
			expect(() => readCaptureInputs(scratch.path, ['src/source.ts'])).toThrow('outside')
		} finally {
			scratch.destroy()
			outside.destroy()
		}
	})
	it('expands the patterns to regular files only, sorted, each with its content hash', () => {
		const scratch = createScratch({ prefix: 'inputs-' })
		try {
			scratch.write('src/b.ts', 'second')
			scratch.write('src/a.ts', 'first')
			scratch.write('src/sub/c.ts', 'third')
			scratch.write('docs/x.md', 'outside the patterns')
			const inputs = readCaptureInputs(scratch.path, ['src/**', 'missing/**'])
			expect(Object.keys(inputs)).toEqual(['src/a.ts', 'src/b.ts', 'src/sub/c.ts'])
			expect(inputs).toEqual({
				'src/a.ts': computeCaptureHash('first'),
				'src/b.ts': computeCaptureHash('second'),
				'src/sub/c.ts': computeCaptureHash('third'),
			})
		} finally {
			scratch.destroy()
		}
	})

	it('names a file once when two patterns match it, and reads nothing for an empty population', () => {
		const scratch = createScratch({ prefix: 'inputs-' })
		try {
			scratch.write('src/a.ts', 'first')
			expect(Object.keys(readCaptureInputs(scratch.path, ['src/**', 'src/a.ts']))).toEqual([
				'src/a.ts',
			])
			expect(readCaptureInputs(scratch.path, ['none/**'])).toEqual({})
		} finally {
			scratch.destroy()
		}
	})

	it('digests each file through the supplied handler', () => {
		const scratch = createScratch({ prefix: 'inputs-' })
		try {
			scratch.write('src/a.ts', 'first')
			expect(
				readCaptureInputs(scratch.path, ['src/a.ts'], (bytes) => `${String(bytes.length)}`),
			).toEqual({
				'src/a.ts': '5',
			})
		} finally {
			scratch.destroy()
		}
	})
})

describe('writeCaptureDocument', () => {
	it('preserves prior bytes and cleans temporary siblings after serialization or rename fails', () => {
		const scratch = createScratch({ prefix: 'document-failure-' })
		try {
			const path = resolve(scratch.path, 'registry.json')
			writeCaptureDocument(path, { value: 'earlier' })
			const circular: Record<string, unknown> = {}
			circular.self = circular
			expect(() => writeCaptureDocument(path, circular)).toThrow(TypeError)
			expect(scratch.read('registry.json')).toBe('{"value":"earlier"}\n')
			scratch.ensure('directory')
			scratch.write('directory/sentinel.txt', 'kept')
			expect(() =>
				writeCaptureDocument(resolve(scratch.path, 'directory'), { value: 'later' }),
			).toThrow(/EISDIR|EPERM|EEXIST|ENOTEMPTY|EACCES/u)
			expect(scratch.read('directory/sentinel.txt')).toBe('kept')
			expect(scratch.names().toSorted()).toEqual(['directory', 'registry.json'])
		} finally {
			scratch.destroy()
		}
	})
	it('writes the document and a newline, creating each missing directory, and leaves no temporary file', () => {
		const scratch = createScratch({ prefix: 'document-' })
		try {
			const path = resolve(scratch.path, 'tmp/captures/states/registry.json')
			writeCaptureDocument(path, { version: 1, receipts: [] })
			expect(readFileSync(path, 'utf8')).toBe('{"version":1,"receipts":[]}\n')
			expect(readdirSync(resolve(scratch.path, 'tmp/captures/states'))).toEqual(['registry.json'])
		} finally {
			scratch.destroy()
		}
	})

	it('replaces an existing document whole', () => {
		const scratch = createScratch({ prefix: 'document-' })
		try {
			const path = resolve(scratch.path, 'registry.json')
			writeCaptureDocument(path, { value: 'a much longer first document' })
			writeCaptureDocument(path, { value: 'short' })
			expect(readFileSync(path, 'utf8')).toBe('{"value":"short"}\n')
			expect(readdirSync(scratch.path)).toEqual(['registry.json'])
		} finally {
			scratch.destroy()
		}
	})

	it('keeps the earlier bytes and leaves no temporary file when the signal has fired', () => {
		const scratch = createScratch({ prefix: 'document-' })
		try {
			const path = resolve(scratch.path, 'registry.json')
			writeCaptureDocument(path, { value: 'earlier' })
			const failure = captureError(() =>
				writeCaptureDocument(path, { value: 'later' }, AbortSignal.abort(new Error('interrupted'))),
			)
			expect(failure).toMatchObject({ message: 'interrupted' })
			expect(readFileSync(path, 'utf8')).toBe('{"value":"earlier"}\n')
			expect(readdirSync(scratch.path)).toEqual(['registry.json'])
			expect(existsSync(`${path}.tmp`)).toBe(false)
		} finally {
			scratch.destroy()
		}
	})
})

describe('readCaptureFrames', () => {
	it('lists top-level and scoped frames in order, and skips other files and the run records', () => {
		const scratch = createScratch({ prefix: 'frames-' })
		try {
			scratch.write('wide.png', 'frame')
			scratch.write('registry.json', '{}')
			scratch.write('pages/inbox--wide.png', 'frame')
			scratch.write('pages/notes.txt', 'note')
			scratch.write('examples/board--wide.png', 'frame')
			scratch.write('runs/run-1/selected/wide.json', '{}')
			expect(readCaptureFrames(scratch.path, ['pages', 'examples'])).toEqual([
				'examples/board--wide.png',
				'pages/inbox--wide.png',
				'wide.png',
			])
		} finally {
			scratch.destroy()
		}
	})

	it('lists no frame for a missing directory', () => {
		const scratch = createScratch({ prefix: 'frames-' })
		try {
			expect(readCaptureFrames(resolve(scratch.path, 'absent'), ['pages'])).toEqual([])
		} finally {
			scratch.destroy()
		}
	})

	it.each([
		[
			'a frame beneath the run records',
			'runs/run-1/stray.png',
			'Frames sit beneath the run records',
		],
		['a directory no owner declares as a scope', 'shell/menu.png', 'Unknown capture directory'],
		['a directory inside a scope', 'pages/mail/inbox.png', 'a scope holds frames only'],
	])('refuses %s as evidence', (_title, file, reason) => {
		const scratch = createScratch({ prefix: 'frames-' })
		try {
			scratch.write(file, 'frame')
			expect(captureError(() => readCaptureFrames(scratch.path, ['pages']))).toMatchObject({
				code: 'EVIDENCE',
				message: expect.stringContaining(reason),
			})
		} finally {
			scratch.destroy()
		}
	})

	it('refuses a directory path that names a file, naming the directory', () => {
		const scratch = createScratch({ prefix: 'frames-' })
		try {
			scratch.write('states', 'not a directory')
			const failure = captureError(() =>
				readCaptureFrames(resolve(scratch.path, 'states'), ['pages']),
			)
			expect(failure).toMatchObject({
				code: 'EVIDENCE',
				message: expect.stringContaining(resolve(scratch.path, 'states')),
			})
		} finally {
			scratch.destroy()
		}
	})

	it('lists no frame from a scope directory removed between the listing and its read', () => {
		const scratch = createScratch({ prefix: 'frames-' })
		try {
			scratch.write('wide.png', 'frame')
			scratch.write('pages/inbox--wide.png', 'frame')
			const scopes = buildCaptureRacingScopes(['pages'], () => scratch.remove('pages'))
			expect(readCaptureFrames(scratch.path, scopes)).toEqual(['wide.png'])
		} finally {
			scratch.destroy()
		}
	})

	it('refuses a scope directory replaced by a file between the listing and its read, naming it', () => {
		const scratch = createScratch({ prefix: 'frames-' })
		try {
			scratch.write('pages/inbox--wide.png', 'frame')
			const scopes = buildCaptureRacingScopes(['pages'], () => {
				scratch.remove('pages')
				scratch.write('pages', 'not a directory')
			})
			expect(captureError(() => readCaptureFrames(scratch.path, scopes))).toMatchObject({
				code: 'EVIDENCE',
				message: expect.stringContaining(resolve(scratch.path, 'pages')),
			})
		} finally {
			scratch.destroy()
		}
	})
})

describe('readCaptureListing', () => {
	it('lists a directory through the reader, and a missing directory as empty', () => {
		const scratch = createScratch({ prefix: 'listing-' })
		try {
			scratch.write('pages/inbox.png', 'frame')
			expect(readCaptureListing(scratch.path, (path) => readdirSync(path))).toEqual(['pages'])
			expect(
				readCaptureListing(resolve(scratch.path, 'absent'), (path) => readdirSync(path)),
			).toEqual([])
		} finally {
			scratch.destroy()
		}
	})

	it('refuses a directory the host cannot list as evidence, naming it', () => {
		const scratch = createScratch({ prefix: 'listing-' })
		try {
			scratch.write('pages', 'not a directory')
			const directory = resolve(scratch.path, 'pages')
			expect(
				captureError(() => readCaptureListing(directory, (path) => readdirSync(path))),
			).toMatchObject({
				code: 'EVIDENCE',
				message: `Cannot list capture frames under ${directory}`,
				context: { directory },
			})
		} finally {
			scratch.destroy()
		}
	})
})

describe('describeCaptureHolders', () => {
	it.each([
		[
			'running holders',
			[
				{ pid: 11, inspected: true },
				{ pid: 12, inspected: true },
			],
			'Another runner holds this workspace (process 11, 12)',
		],
		[
			'a holder the host could not inspect',
			[{ pid: 13, inspected: false }],
			'Request holder process 13 could not be inspected; confirm no capture process or surviving child is running before deleting its request file in tmp/capture',
		],
		[
			'both',
			[
				{ pid: 13, inspected: false },
				{ pid: 11, inspected: true },
			],
			'Another runner holds this workspace (process 11). Request holder process 13 could not be inspected; confirm no capture process or surviving child is running before deleting its request file in tmp/capture',
		],
	])('names %s', (_title, holders, message) => {
		expect(describeCaptureHolders(holders, 'tmp/capture')).toBe(message)
	})
})

describe('readCaptureProgress', () => {
	const REQUESTS = 'tmp/capture'

	it('reads the live stage: cases done against planned, its failure, the running case, and the elapsed time', () => {
		const scratch = createScratch({ prefix: 'progress-' })
		try {
			scratch.write(
				`${REQUESTS}/runs/run-1/selected.progress.jsonl`,
				`${buildCaptureProgressLines(process.pid).join('\n')}\n{"event":"ca`,
			)
			const progress = readCaptureProgress(scratch.path, REQUESTS, 61_000)
			expect(progress.file).toBe(`${REQUESTS}/runs/run-1/selected.progress.jsonl`)
			expect(progress.uninspected).toEqual([])
			expect(progress.runs).toHaveLength(1)
			expect(progress.runs[0]).toMatchObject({
				pid: process.pid,
				state: 'live',
				done: 2,
				planned: 3,
				elapsed: 60_000,
				running: [{ project: 'journey:wide', name: 'closes the run' }],
				failures: [
					{
						name: 'opens mail',
						error: { message: 'Error: the inbox is empty', location: 'specs/journey.ts:4:9' },
					},
				],
			})
		} finally {
			scratch.destroy()
		}
	})

	it('reads the most recently written progress file across run directories and stages', () => {
		const scratch = createScratch({ prefix: 'progress-' })
		try {
			scratch.write(
				`${REQUESTS}/runs/run-2/narrow.progress.jsonl`,
				`${buildCaptureProgressLines(process.pid)[0]}\n`,
			)
			scratch.write(
				`${REQUESTS}/runs/run-1/rest.progress.jsonl`,
				`${buildCaptureProgressLines(process.pid)[0]}\n`,
			)
			scratch.write(`${REQUESTS}/runs/run-1/rest.json`, '{}')
			utimesSync(resolve(scratch.path, `${REQUESTS}/runs/run-2/narrow.progress.jsonl`), 1, 1)
			expect(readCaptureProgress(scratch.path, REQUESTS).file).toBe(
				`${REQUESTS}/runs/run-1/rest.progress.jsonl`,
			)
			utimesSync(resolve(scratch.path, `${REQUESTS}/runs/run-1/rest.progress.jsonl`), 0, 0)
			expect(readCaptureProgress(scratch.path, REQUESTS).file).toBe(
				`${REQUESTS}/runs/run-2/narrow.progress.jsonl`,
			)
		} finally {
			scratch.destroy()
		}
	})

	it('reads a stage that wrote no complete line as holding no run', () => {
		const scratch = createScratch({ prefix: 'progress-' })
		try {
			scratch.write(`${REQUESTS}/runs/run-1/selected.progress.jsonl`, '{"event":"init","vers')
			expect(readCaptureProgress(scratch.path, REQUESTS)).toEqual({
				file: `${REQUESTS}/runs/run-1/selected.progress.jsonl`,
				runs: [],
				uninspected: [],
			})
		} finally {
			scratch.destroy()
		}
	})

	it('reads a stage whose file holds only a stage span line as holding no run', () => {
		const scratch = createScratch({ prefix: 'progress-' })
		try {
			scratch.write(
				`${REQUESTS}/runs/run-1/selected.progress.jsonl`,
				`${JSON.stringify({
					event: 'span',
					category: 'stage',
					label: 'journey:selected',
					phase: 'end',
					duration: 50,
					detail: 'light-390',
					time: 50,
					pid: 4242,
				})}\n`,
			)
			expect(readCaptureProgress(scratch.path, REQUESTS)).toEqual({
				file: `${REQUESTS}/runs/run-1/selected.progress.jsonl`,
				runs: [],
				uninspected: [],
			})
		} finally {
			scratch.destroy()
		}
	})

	it('reads a run whose writer has ended as interrupted, and one whose writer the host cannot inspect as uninspected', () => {
		const scratch = createScratch({ prefix: 'progress-' })
		try {
			scratch.write(
				`${REQUESTS}/runs/run-1/selected.progress.jsonl`,
				`${[...buildCaptureProgressLines(4242), ...buildCaptureProgressLines(4343)].join('\n')}\n`,
			)
			const progress = readCaptureProgress(scratch.path, REQUESTS, 61_000, (pid) =>
				pid === 4242 ? false : undefined,
			)
			expect(progress.runs).toMatchObject([
				{ pid: 4242, state: 'interrupted', done: 2, running: [], remaining: undefined },
				{ pid: 4343, state: 'live', done: 2, running: [{ name: 'closes the run' }] },
			])
			expect(progress.uninspected).toEqual([4343])
			const text = renderCaptureProgress(progress)
			expect(text).toMatch(/^progress tmp\/capture\/runs\/run-1\/selected\.progress\.jsonl\n/u)
			expect(text).toContain('run 4242 interrupted bail=1: 2/3 cases')
			expect(text).toContain('run 4343 live bail=1: 2/3 cases')
			expect(text).toContain(
				'  state unknown: the host could not inspect writer 4343, so the run might have ended without its end line',
			)
			expect(text).not.toContain('inspect writer 4242')
		} finally {
			scratch.destroy()
		}
	})

	it.each([
		[
			'finished',
			[{ event: 'end', reason: 'passed', overhead: 1, unhandled: [], time: 20 }],
			'passed',
		],
		['interrupted', [], 'interrupted'],
	] as const)(
		'reports the previous %s stage, naming its state, before the next stage writes its first line',
		(_title, ending, state) => {
			const scratch = createScratch({ prefix: 'progress-' })
			try {
				scratch.write(
					`${REQUESTS}/runs/run-1/selected.progress.jsonl`,
					`${[
						...buildCaptureProgressLines(4242),
						...ending.map((line) => JSON.stringify({ ...line, pid: 4242 })),
					].join('\n')}\n`,
				)
				scratch.write(`${REQUESTS}/runs/run-2/selected.json`, '{}')
				const text = renderCaptureProgress(
					readCaptureProgress(scratch.path, REQUESTS, 61_000, () => false),
				)
				expect(text).toMatch(/^progress tmp\/capture\/runs\/run-1\/selected\.progress\.jsonl\n/u)
				expect(text).toContain(`run 4242 ${state} bail=1: 2/3 cases`)
			} finally {
				scratch.destroy()
			}
		},
	)

	it('measures an interrupted run to its last line, so a later reading reports the same elapsed time', () => {
		const scratch = createScratch({ prefix: 'progress-' })
		try {
			scratch.write(
				`${REQUESTS}/runs/run-1/selected.progress.jsonl`,
				`${buildCaptureProgressLines(4242).join('\n')}\n`,
			)
			const readings = [61_000, 121_000].map(
				(now) => readCaptureProgress(scratch.path, REQUESTS, now, () => false).runs,
			)
			const last = parseJSON(buildCaptureProgressLines(4242).at(-1) ?? '')
			expect(last).toMatchObject({ time: 14 })
			for (const runs of readings)
				expect(runs).toMatchObject([{ pid: 4242, state: 'interrupted', elapsed: 14 }])
			expect(readings[0]).toEqual(readings[1])
		} finally {
			scratch.destroy()
		}
	})

	it.each([0, -1, 1.5, 2 ** 53])(
		'reads writer id %s, which names no single process, as uninspected and never probes it',
		(pid) => {
			const scratch = createScratch({ prefix: 'progress-' })
			try {
				scratch.write(
					`${REQUESTS}/runs/run-1/selected.progress.jsonl`,
					`${buildCaptureProgressLines(pid).join('\n')}\n`,
				)
				const progress = readCaptureProgress(scratch.path, REQUESTS, 61_000, () => {
					throw new Error('probed a writer id that names no single process')
				})
				expect(progress.runs).toMatchObject([{ pid, state: 'live' }])
				expect(progress.uninspected).toEqual([pid])
			} finally {
				scratch.destroy()
			}
		},
	)

	it('never inspects the writer of a run that wrote its end line', () => {
		const scratch = createScratch({ prefix: 'progress-' })
		try {
			scratch.write(
				`${REQUESTS}/runs/run-1/selected.progress.jsonl`,
				`${[
					...buildCaptureProgressLines(4242),
					JSON.stringify({
						event: 'end',
						reason: 'failed',
						overhead: 1,
						unhandled: [],
						time: 20,
						pid: 4242,
					}),
				].join('\n')}\n`,
			)
			const progress = readCaptureProgress(scratch.path, REQUESTS, 61_000, () => {
				throw new Error('inspected the writer of an ended run')
			})
			expect(progress.runs).toMatchObject([{ pid: 4242, state: 'failed' }])
			expect(progress.uninspected).toEqual([])
		} finally {
			scratch.destroy()
		}
	})

	it('renders a stage that wrote no complete line', () => {
		expect(
			renderCaptureProgress({
				file: `${REQUESTS}/runs/run-1/selected.progress.jsonl`,
				runs: [],
				uninspected: [],
			}),
		).toBe(
			`progress ${REQUESTS}/runs/run-1/selected.progress.jsonl\nNo run has written a complete progress line yet`,
		)
	})

	it.each([
		['no request directory', undefined],
		['run directories with no progress file', 'runs/run-1/selected.json'],
		['a directory that carries the progress ending', 'runs/run-1/selected.progress.jsonl/x'],
	])('refuses %s as a stage refusal', (_title, file) => {
		const scratch = createScratch({ prefix: 'progress-' })
		try {
			for (const entry of file === undefined ? [] : [file])
				scratch.write(`${REQUESTS}/${entry}`, '{}')
			expect(captureError(() => readCaptureProgress(scratch.path, REQUESTS))).toMatchObject({
				code: 'STAGE',
				message: expect.stringContaining(
					`No stage has written a progress file under ${REQUESTS}/runs`,
				),
			})
		} finally {
			scratch.destroy()
		}
	})

	it.each([
		['a complete line that is not JSON', '{"event":"init"\n'],
		['a complete line that is not a progress event', '{"event":"bogus","time":1,"pid":7}\n'],
		[
			'an init line of another format version',
			'{"event":"init","version":1,"wall":1,"bail":0,"time":0,"pid":7}\n',
		],
	])('refuses %s as a stage refusal naming the file, never as a parse throw', (_title, text) => {
		const scratch = createScratch({ prefix: 'progress-' })
		try {
			scratch.write(`${REQUESTS}/runs/run-1/selected.progress.jsonl`, text)
			const failure = captureError(() => readCaptureProgress(scratch.path, REQUESTS))
			expect(isCaptureError(failure)).toBe(true)
			expect(failure).toMatchObject({
				code: 'STAGE',
				message: expect.stringContaining(
					`Cannot read the progress file ${REQUESTS}/runs/run-1/selected.progress.jsonl`,
				),
				cause: expect.any(Error),
			})
		} finally {
			scratch.destroy()
		}
	})
})

describe('buildCaptureOverride', () => {
	const WIDE = { name: 'wide', width: 480, height: 320 }
	const NARROW = { name: 'narrow', width: 320, height: 320 }
	const OPTIONS = {
		variants: [WIDE, NARROW],
		owners: ['pages:mail', 'pages:board', 'shell:header'],
		first: 'narrow',
		final: RUNNER_FINAL,
		directory: 'tmp/captures/states',
		inputs: ['src/**'],
		sources: { shared: ['src/shared.ts'], tests: ['specs/**'] },
		portfolios: [{ portfolio: 'states', directory: 'tmp/captures/states', scoped: true }],
	}

	it('provides every declared value, the owner tags, and a frame command over the directory', () => {
		const scratch = createScratch({ prefix: 'override-' })
		try {
			scratch.write('pages/inbox--wide.png', 'frame')
			scratch.write('shell/header--wide.png', 'frame')
			const request = createRequestFixture({ variants: ['wide'] })
			const override = buildCaptureOverride(OPTIONS, WIDE, {
				directory: scratch.path,
				record: 'tmp/captures/states/runs/run-1/selected/wide.json',
				capture: true,
				request,
			})
			expect(override.test.tags.map((tag) => tag.name)).toEqual([
				'owner:pages',
				'owner:pages:mail',
				'pages',
				'pages:mail',
				'owner:pages:board',
				'pages:board',
				'owner:shell',
				'owner:shell:header',
				'shell',
				'shell:header',
			])
			expect(override.test.provide).toEqual({
				variant: 'wide',
				variants: OPTIONS.variants,
				directory: scratch.path,
				record: 'tmp/captures/states/runs/run-1/selected/wide.json',
				inputs: OPTIONS.inputs,
				sources: OPTIONS.sources,
				final: RUNNER_FINAL,
				first: 'narrow',
				portfolios: OPTIONS.portfolios,
				capture: true,
				request,
			})
			expect(override.test.browser.commands.readCaptureFrames()).toEqual([
				'pages/inbox--wide.png',
				'shell/header--wide.png',
			])
		} finally {
			scratch.destroy()
		}
	})

	it('provides uniform scopes only when declared, and no request without one', () => {
		const provided = {
			directory: resolve('absent'),
			record: 'tmp/captures/states/runs/direct-1/narrow.json',
			capture: false,
		}
		const uniform = buildCaptureOverride({ ...OPTIONS, uniform: ['pages'] }, NARROW, provided)
		expect(uniform.test.provide).toMatchObject({ uniform: ['pages'], capture: false })
		expect('request' in uniform.test.provide).toBe(false)
		expect('uniform' in buildCaptureOverride(OPTIONS, NARROW, provided).test.provide).toBe(false)
	})

	it('refuses an owner that is not a canonical selector as a host fault', () => {
		expect(
			captureError(() =>
				buildCaptureOverride({ ...OPTIONS, owners: ['pages:'] }, WIDE, {
					directory: resolve('absent'),
					record: 'r.json',
					capture: false,
				}),
			),
		).toMatchObject({ code: 'HOST' })
	})
})

describe('buildCaptureWrapper', { timeout: FIXTURE_TIMEOUT }, () => {
	const VARIANTS = [
		{ name: 'wide', width: 480, height: 320 },
		{ name: 'narrow', width: 320, height: 320 },
	]

	// The wrapper resolves every path against the working directory, so each scratch sits in its `tmp`.
	beforeAll(() => mkdirSync(resolve('tmp'), { recursive: true }))

	it('describes each variant through the host project during discovery and answers with the empty configuration', async () => {
		const scratch = createScratch({ parent: resolve('tmp'), prefix: 'wrapper-' })
		const named: string[] = []
		try {
			const base = resolveCaptureRelative(process.cwd(), scratch.path)
			const config = `${base}/journey.config.ts`
			scratch.write(
				`requests/selection-${String(process.ppid)}.json`,
				JSON.stringify(createCaptureDiscoveryRequest(process.ppid, process.argv.slice(1), config)),
			)
			const result = await withEnvironment(
				{ [CAPTURE_REQUESTS_FLAG]: resolve(scratch.path, 'requests'), [CAPTURE_FLAG]: '1' },
				async () =>
					await buildCaptureWrapper({
						url: pathToFileURL(resolve(scratch.path, 'journey.config.ts')).href,
						variants: VARIANTS,
						owners: ['pages:mail'],
						first: 'narrow',
						final: RUNNER_FINAL,
						directory: `${base}/states`,
						inputs: ['src/**'],
						sources: { shared: [], tests: ['specs/**'] },
						portfolios: [{ portfolio: 'states', directory: `${base}/states`, scoped: true }],
						project: (variant, override) => {
							named.push(variant.name)
							return { test: { ...override.test, name: { label: `journey:${variant.name}` } } }
						},
					}),
			)
			expect(result).toEqual(buildCaptureDiscoveryConfig())
			expect(named).toEqual(['wide', 'narrow'])
			const written: unknown = parseJSON(scratch.read('requests/runs/run-1/description.json') ?? '')
			const description = readCaptureDescription(written, {
				id: 'run-1',
				nonce: 'nonce-1',
				config,
				parent: process.ppid,
				pid: process.pid,
			})
			expect(description.projects.map((entry) => entry.project)).toEqual(
				VARIANTS.map((variant) => ({
					name: `journey:${variant.name}`,
					variant: variant.name,
					tags: ['owner:pages', 'owner:pages:mail', 'pages', 'pages:mail'],
					variants: ['wide', 'narrow'],
					directory: resolve(scratch.path, 'states'),
					record: `${base}/states/runs/discover/${variant.name}.json`,
					inputs: ['src/**'],
					final: RUNNER_FINAL,
					first: 'narrow',
					portfolios: [{ portfolio: 'states', directory: `${base}/states`, scoped: true }],
					standalone: [],
				})),
			)
			expect(description.projects.map((entry) => entry.viewport)).toEqual(VARIANTS)
		} finally {
			scratch.destroy()
		}
	})

	it('mounts one progress plugin, provides the runner request and its record, and writes frames to the evidence root', async () => {
		const scratch = createScratch({ parent: resolve('tmp'), prefix: 'wrapper-' })
		try {
			const base = resolveCaptureRelative(process.cwd(), scratch.path)
			const config = `${base}/journey.config.ts`
			const request = createRequestFixture({
				id: 'run-1',
				stage: 'selected',
				pid: process.ppid,
				config,
				command: 'journey',
				selector: 'pages:mail',
				variants: ['wide'],
				args: process.argv.slice(1),
			})
			scratch.write(`requests/selection-${String(process.ppid)}.json`, JSON.stringify(request))
			scratch.write('states/pages/inbox--wide.png', 'frame')
			const result = await withEnvironment(
				{ [CAPTURE_REQUESTS_FLAG]: resolve(scratch.path, 'requests'), [CAPTURE_FLAG]: '1' },
				async () =>
					await buildCaptureWrapper({
						url: pathToFileURL(resolve(scratch.path, 'journey.config.ts')).href,
						variants: VARIANTS,
						owners: ['pages:mail'],
						first: 'narrow',
						final: RUNNER_FINAL,
						directory: `${base}/states`,
						inputs: ['src/**'],
						sources: { shared: [], tests: ['specs/**'] },
						portfolios: [{ portfolio: 'states', directory: `${base}/states`, scoped: true }],
						project: (variant, override) => ({ variant: variant.name, override }),
					}),
			)
			if (!('plugins' in result)) throw new Error('The wrapper answered discovery')
			expect(result.plugins.map((plugin) => plugin.name)).toEqual([createProgressPlugin().name])
			expect(result.test.projects.map((project) => project.variant)).toEqual(['wide', 'narrow'])
			for (const project of result.test.projects) {
				expect(project.override.test.provide).toMatchObject({
					variant: project.variant,
					directory: resolve(scratch.path, 'states'),
					record: `${base}/states/runs/run-1/selected/${project.variant}.json`,
					capture: true,
					request: { id: 'run-1', stage: 'selected', args: process.argv.slice(1) },
				})
				expect(project.override.test.browser.commands.readCaptureFrames()).toEqual([
					'pages/inbox--wide.png',
				])
			}
			expect(scratch.names('states/pages')).toEqual(['inbox--wide.png'])
		} finally {
			scratch.destroy()
		}
	})

	it('gives each variant an emptied scratch sibling and a direct record when no runner is the parent and capture is off', async () => {
		const scratch = createScratch({ parent: resolve('tmp'), prefix: 'wrapper-' })
		try {
			const base = resolveCaptureRelative(process.cwd(), scratch.path)
			scratch.write('no-capture-wide/pages/stale--wide.png', 'stale frame')
			scratch.write('states/pages/inbox--wide.png', 'frame')
			const result = await withEnvironment(
				{ [CAPTURE_REQUESTS_FLAG]: resolve(scratch.path, 'requests'), [CAPTURE_FLAG]: '0' },
				async () =>
					await buildCaptureWrapper({
						url: pathToFileURL(resolve(scratch.path, 'journey.config.ts')).href,
						variants: VARIANTS,
						owners: ['pages:mail'],
						first: 'narrow',
						final: RUNNER_FINAL,
						directory: `${base}/states`,
						inputs: ['src/**'],
						sources: { shared: [], tests: ['specs/**'] },
						portfolios: [{ portfolio: 'states', directory: `${base}/states`, scoped: true }],
						project: (variant, override) => ({ variant: variant.name, override }),
					}),
			)
			if (!('plugins' in result)) throw new Error('The wrapper answered discovery')
			const [wide, narrow] = result.test.projects
			expect(wide?.override.test.provide).toMatchObject({
				directory: resolve(scratch.path, 'no-capture-wide'),
				capture: false,
				record: expect.stringMatching(
					new RegExp(
						`^${escapeCapturePattern(base)}/states/runs/direct-[0-9a-f-]{36}/wide\\.json$`,
						'u',
					),
				),
			})
			expect(narrow?.override.test.provide.directory).toBe(
				resolve(scratch.path, 'no-capture-narrow'),
			)
			expect(wide?.override.test.provide.record.split('/').at(-2)).toBe(
				narrow?.override.test.provide.record.split('/').at(-2),
			)
			expect('request' in (wide?.override.test.provide ?? {})).toBe(false)
			expect(scratch.names('no-capture-wide')).toEqual([])
			expect(scratch.names('no-capture-narrow')).toEqual([])
			expect(wide?.override.test.browser.commands.readCaptureFrames()).toEqual([])
			expect(scratch.names('states/pages')).toEqual(['inbox--wide.png'])
		} finally {
			scratch.destroy()
		}
	})

	it.each([
		{ directory: 'no-capture-wide', portfolio: 'states' },
		{ directory: 'states', portfolio: 'no-capture-wide/frames' },
	])(
		'refuses a scratch directory that overlaps the evidence root $directory or portfolio root $portfolio, before emptying any directory',
		async ({ directory, portfolio }) => {
			const scratch = createScratch({ parent: resolve('tmp'), prefix: 'wrapper-' })
			const named: string[] = []
			try {
				const base = resolveCaptureRelative(process.cwd(), scratch.path)
				scratch.write(`${directory}/registry.json`, 'kept')
				scratch.write(`${portfolio}/frame.png`, 'kept')
				const failure = await withEnvironment(
					{ [CAPTURE_REQUESTS_FLAG]: resolve(scratch.path, 'requests'), [CAPTURE_FLAG]: '0' },
					async () =>
						await readCaptureRejection(
							buildCaptureWrapper({
								url: pathToFileURL(resolve(scratch.path, 'journey.config.ts')).href,
								variants: [{ name: 'wide', width: 480, height: 320 }],
								owners: ['pages:mail'],
								first: 'wide',
								final: RUNNER_FINAL,
								directory: `${base}/${directory}`,
								inputs: ['src/**'],
								sources: { shared: [], tests: ['specs/**'] },
								portfolios: [
									{ portfolio: 'states', directory: `${base}/${portfolio}`, scoped: true },
								],
								project: (variant, override) =>
									named.push(variant.name, override.test.provide.record),
							}),
						),
				)
				expect.soft(failure).toMatchObject({
					code: 'HOST',
					message: expect.stringContaining('no-capture-wide'),
				})
				expect.soft(scratch.read(`${directory}/registry.json`)).toBe('kept')
				expect.soft(scratch.read(`${portfolio}/frame.png`)).toBe('kept')
				expect(named).toEqual([])
			} finally {
				scratch.destroy()
			}
		},
	)

	it.each(['a/../src', '..', 'a b', ''])(
		'refuses variant name %j, which is no capture segment, before emptying any directory',
		async (name) => {
			const scratch = createScratch({ parent: resolve('tmp'), prefix: 'wrapper-' })
			const named: string[] = []
			try {
				const base = resolveCaptureRelative(process.cwd(), scratch.path)
				scratch.write('src/sentinel.ts', 'kept')
				const failure = await withEnvironment(
					{ [CAPTURE_REQUESTS_FLAG]: resolve(scratch.path, 'requests'), [CAPTURE_FLAG]: '0' },
					async () =>
						await readCaptureRejection(
							buildCaptureWrapper({
								url: pathToFileURL(resolve(scratch.path, 'journey.config.ts')).href,
								variants: [
									{ name: 'wide', width: 480, height: 320 },
									{ name, width: 480, height: 320 },
								],
								owners: ['pages:mail'],
								first: 'narrow',
								final: RUNNER_FINAL,
								directory: `${base}/states`,
								inputs: ['src/**'],
								sources: { shared: [], tests: ['specs/**'] },
								portfolios: [{ portfolio: 'states', directory: `${base}/states`, scoped: true }],
								project: (variant, override) =>
									named.push(variant.name, override.test.provide.record),
							}),
						),
				)
				expect.soft(failure).toMatchObject({
					code: 'HOST',
					message: expect.stringContaining('variants[1].name'),
				})
				expect.soft(scratch.read('src/sentinel.ts')).toBe('kept')
				expect(scratch.has('no-capture-wide')).toBe(false)
				expect(named).toEqual([])
			} finally {
				scratch.destroy()
			}
		},
	)

	it.each([
		['a url that is no file URL', { url: 'journey.config.ts' }, 'HOST'],
		[
			'a url outside the workspace',
			{ url: pathToFileURL(resolve('..', 'outside.config.ts')).href },
			'CONTAINMENT',
		],
		['an evidence root that leaves the workspace', { directory: '../states' }, 'HOST'],
		['an absolute evidence root', { directory: resolve('tmp', 'states') }, 'HOST'],
	])('refuses %s before any work', async (_title, patch, code) => {
		const named: string[] = []
		const failure = await readCaptureRejection(
			buildCaptureWrapper({
				url: pathToFileURL(resolve('journey.config.ts')).href,
				variants: VARIANTS,
				owners: ['pages:mail'],
				first: 'narrow',
				final: RUNNER_FINAL,
				directory: 'tmp/captures/states',
				inputs: ['src/**'],
				sources: { shared: [], tests: [] },
				portfolios: [{ portfolio: 'states', directory: 'tmp/captures/states', scoped: true }],
				project: (variant) => named.push(variant.name),
				...patch,
			}),
		)
		expect(failure).toMatchObject({ code })
		expect(named).toEqual([])
	})
})

describe('progress and narration helpers', () => {
	it('parses capture progress flags and refuses positional arguments or invalid intervals', () => {
		expect(server.readCaptureProgressArguments([])).toEqual({ follow: false, json: false })
		expect(server.readCaptureProgressArguments(['--follow', '--json', '--interval=50'])).toEqual({
			follow: true,
			json: true,
			interval: 50,
		})
		expect(() => server.readCaptureProgressArguments(['pages:mail'])).toThrow(
			'Usage: capture progress',
		)
		expect(() => server.readCaptureProgressArguments(['--interval', '50'])).toThrow(
			'--interval requires --follow',
		)
		expect(() => server.readCaptureProgressArguments(['--follow', '--interval', '0'])).toThrow(
			'Invalid interval',
		)
		expect(() => server.readCaptureProgressArguments(['--follow', '--interval', 'abc'])).toThrow(
			'Invalid interval',
		)
	})

	it('resolves display modes from explicit options, environment overrides, and stream capabilities', () => {
		expect(
			server.resolveCaptureProgressMode(undefined, { isTTY: false, write: () => true }, {}),
		).toBe('line')
		expect(
			server.resolveCaptureProgressMode(undefined, { isTTY: true, write: () => true }, {}),
		).toBe('tty')
		expect(
			server.resolveCaptureProgressMode(
				undefined,
				{ isTTY: true, write: () => true },
				{ ORKESTREL_PROGRESS_MODE: 'silent' },
			),
		).toBe('silent')
		expect(
			server.resolveCaptureProgressMode(
				'line',
				{ isTTY: true, write: () => true },
				{ ORKESTREL_PROGRESS_MODE: 'silent' },
			),
		).toBe('line')
	})

	it('renders stage, registry, sheet, and progress follow event lines', () => {
		expect(
			server.renderCaptureStage('selected', 'starting', ['journey:light-390'], 'pages:mail'),
		).toBe('[stage selected] starting projects=journey:light-390; owners=pages:mail')
		expect(
			server.renderCaptureStage('selected', 'completed', ['journey:light-390'], 'pages:mail', 4),
		).toBe('[stage selected] completed projects=journey:light-390; owners=pages:mail; passed=4')
		expect(server.renderCaptureRegistry(12, { variants: 2 })).toBe(
			'[registry] verified 12 entries across 2 variants',
		)
		expect(server.renderCaptureRegistry(3, { lookups: 1 })).toBe(
			'[registry] verified 3 entries (1 lookup)',
		)
		expect(server.renderCaptureSheet(1, 3, 'sheet-001.png')).toBe('[sheets 1/3] sheet-001.png')
		expect(server.renderCaptureSheet(3, 3)).toBe('[sheets 3/3] composed 3 sheets')
		expect(
			server.renderCaptureProgressEvent(
				{
					event: 'span',
					category: 'journey',
					label: 'step',
					phase: 'act',
					step: 'click Send',
					detail: 'button',
					duration: 12,
					project: 'journey:light-390',
					id: 'c1',
					time: 20,
					pid: 1,
				},
				'pages:mail',
				'sends message',
				{ done: 0, planned: 1, passed: 0, failed: 0 },
			),
		).toBe(
			'  span [journey:light-390 | pages:mail] sends message: [act] click Send -> button (0m00s)',
		)
		expect(server.normalizeCaptureProgressText('Bearer top-secret\r\n\x1b[31mline')).toBe(
			'Bearer [REDACTED] line',
		)
		expect(
			server.renderCaptureProgressEvent(
				{
					event: 'ready',
					project: 'journey:wide',
					id: 'c2',
					name: 'token=secret-value\r\nnext',
					time: 10,
					pid: 1,
				},
				'pages:mail',
				undefined,
				{ done: 0, planned: 1, passed: 0, failed: 0 },
			),
		).toBe('  running [journey:wide | pages:mail] token=[REDACTED] next')
		expect(
			server.renderCaptureProgressEvent(
				{
					event: 'cancel',
					reason: 'Bearer cancel-secret\nline',
					wall: 1,
					time: 2,
					pid: 1,
				},
				undefined,
				undefined,
				{ done: 0, planned: 1, passed: 0, failed: 0 },
			),
		).toBe('  cancel (Bearer [REDACTED] line)')
	})

	it('collects progress files newest first and reads active request holders', () => {
		const scratch = createScratch({ prefix: 'progress-helpers-' })
		try {
			const older = `${CAPTURE_DEFAULTS.requests}/runs/run-1/narrow.progress.jsonl`
			const newer = `${CAPTURE_DEFAULTS.requests}/runs/run-2/rest.progress.jsonl`
			scratch.write(older, '{"event":"init","version":2,"wall":1,"bail":1,"time":0,"pid":1}\n')
			scratch.write(newer, '{"event":"init","version":2,"wall":1,"bail":1,"time":0,"pid":2}\n')
			utimesSync(resolve(scratch.path, older), new Date(1_000), new Date(1_000))
			utimesSync(resolve(scratch.path, newer), new Date(5_000), new Date(5_000))
			expect(server.collectCaptureProgressFiles(scratch.path, CAPTURE_DEFAULTS.requests)).toEqual([
				newer,
				older,
			])
			scratch.write(
				`${CAPTURE_DEFAULTS.requests}/selection-${String(process.pid)}.json`,
				JSON.stringify({
					version: CAPTURE_VERSION,
					id: 'run-2',
					stage: 'rest',
					config: 'vite.journey.config.ts',
					pid: process.pid,
					command: 'journey',
					selector: 'pages:mail',
					variants: ['dark-1280'],
					args: [],
				}),
			)
			const active = server.readCaptureActiveRequest(scratch.path, CAPTURE_DEFAULTS.requests)
			expect(active.holders).toEqual([{ pid: process.pid, inspected: true }])
			expect(active.file).toBe(newer)
			expect(active.request?.selector).toBe('pages:mail')
			expect(
				server.readCaptureActiveRequest(scratch.path, CAPTURE_DEFAULTS.requests, () => false)
					.holders,
			).toEqual([])
		} finally {
			scratch.destroy()
		}
	})
})
