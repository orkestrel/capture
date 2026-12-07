import {
	CAPTURE_VERSION,
	isCaptureCollection,
	isCaptureDestination,
	isCaptureDigestReference,
	isCaptureExpandedManifest,
	isCaptureGeometry,
	isCaptureHash,
	isCaptureHashes,
	isCaptureLookup,
	isCaptureLookupJournal,
	isCaptureManifest,
	isCaptureManifestDocument,
	isCapturePath,
	isCapturePattern,
	isCaptureReceipt,
	isCaptureRequest,
	isCaptureRun,
	isCaptureSegment,
	isCaptureSelector,
	isCaptureStamp,
} from '@src/core'
import { isRecord } from '@orkestrel/contract'
import { createHostileValues } from '@orkestrel/test'
import { describe, expect, it } from 'vitest'
import {
	CAPTURE_COLLECTION_FIXTURE,
	CAPTURE_GUARD_CASES,
	FIXTURE_HASH,
	REFUSED_PATHS,
	createDestinationFixture,
	createIdentityFixture,
	createLookupFixture,
	createManifestFixture,
	createReceiptFixture,
	createRegistryFixture,
	createRequestFixture,
	createRunFixture,
	createStampFixture,
} from '../../setup.js'

describe('capture guards', () => {
	it('accepts a selected journey request and final identity while retaining malformed-stage refusals', () => {
		const identity = createIdentityFixture({ stage: 'selected' })
		const request = createRequestFixture({
			...identity,
			command: 'journey',
			variants: ['light-390', 'dark-390'],
		})
		expect(isCaptureRequest(request)).toBe(true)
		expect(isCaptureRun(createRunFixture({ identity, request }))).toBe(true)
		expect(isCaptureRequest({ ...request, stage: '../selected' })).toBe(false)
	})
	it.each(CAPTURE_GUARD_CASES)('accepts its positive control with %s', (_name, guard, positive) => {
		expect(guard(positive)).toBe(true)
	})

	describe.for(CAPTURE_GUARD_CASES)('%s refusals', ([_name, guard, _positive, negatives]) => {
		it.each(negatives)('refuses %s', (_label, value) => {
			expect(guard(value)).toBe(false)
		})
	})

	it('accepts an expanded manifest with and without collection receipts and refuses a malformed one', () => {
		expect(isCaptureExpandedManifest(createManifestFixture())).toBe(true)
		const manifest = { ...createManifestFixture(), collections: [CAPTURE_COLLECTION_FIXTURE] }
		expect(isCaptureExpandedManifest(manifest)).toBe(true)
		expect(isCaptureManifest(manifest)).toBe(false)
		expect(isCaptureExpandedManifest({ ...createManifestFixture(), collections: [{}] })).toBe(false)
		expect(isCaptureExpandedManifest({ ...createManifestFixture(), version: 1 })).toBe(false)
	})

	it('accepts a digest that names its map by a table key and refuses an embedded or short one', () => {
		const reference = { patterns: ['src/**'], files: FIXTURE_HASH, digest: FIXTURE_HASH }
		expect(isCaptureDigestReference(reference)).toBe(true)
		expect(isCaptureDigestReference({ ...reference, files: {} })).toBe(false)
		expect(isCaptureDigestReference({ ...reference, files: 'abc' })).toBe(false)
		expect(isCaptureDigestReference({ ...reference, digest: undefined })).toBe(false)
		expect(isCaptureDigestReference({ ...reference, patterns: ['../src'] })).toBe(false)
	})

	describe('closed record guards and open geometry', () => {
		const stamp = createStampFixture()
		const inputs = 'b'.repeat(64)
		const closedCases: ReadonlyArray<readonly [string, (value: unknown) => boolean, unknown]> = [
			...CAPTURE_GUARD_CASES.filter(([name]) => name !== 'isCaptureGeometry').map(
				([name, guard, positive]) => [name, guard, positive] as const,
			),
			[
				'isCaptureExpandedManifest',
				isCaptureExpandedManifest,
				{ ...createManifestFixture(), collections: [CAPTURE_COLLECTION_FIXTURE] },
			],
			[
				'isCaptureDigestReference',
				isCaptureDigestReference,
				{ patterns: ['src/**'], files: FIXTURE_HASH, digest: FIXTURE_HASH },
			],
			[
				'isCaptureManifestDocument',
				isCaptureManifestDocument,
				{
					version: CAPTURE_VERSION,
					populations: {
						[FIXTURE_HASH]: stamp.shared.files,
						[inputs]: createLookupFixture().inputs,
					},
					registry: createRegistryFixture(),
					entries: {
						'pages/inbox--light-390.png': {
							...stamp,
							shared: { ...stamp.shared, files: FIXTURE_HASH },
						},
					},
					lookups: [{ ...createLookupFixture(), inputs }],
					collections: [
						{
							...CAPTURE_COLLECTION_FIXTURE,
							inputs: { ...CAPTURE_COLLECTION_FIXTURE.inputs, files: inputs },
						},
					],
				},
			],
		]

		it.each(closedCases)(
			'refuses enumerable and non-enumerable extra keys in %s',
			(_name, guard, positive) => {
				if (!isRecord(positive)) throw new Error('Expected record fixture')
				expect(guard({ ...positive, extra: true })).toBe(false)
				const hidden = Object.defineProperty({ ...positive }, 'extra', {
					value: true,
					enumerable: false,
				})
				expect(guard(hidden)).toBe(false)
			},
		)

		it('refuses enumerable and non-enumerable extra keys on nested closed records', () => {
			const receipt = createReceiptFixture()
			expect(isCaptureReceipt({ ...receipt, report: { ...receipt.report, extra: true } })).toBe(
				false,
			)
			expect(
				isCaptureReceipt({
					...receipt,
					report: Object.defineProperty({ ...receipt.report }, 'extra', {
						value: true,
						enumerable: false,
					}),
				}),
			).toBe(false)

			const lookup = createLookupFixture()
			expect(isCaptureLookup({ ...lookup, run: { ...lookup.run, extra: true } })).toBe(false)
			expect(
				isCaptureLookup({
					...lookup,
					run: Object.defineProperty({ ...lookup.run }, 'extra', {
						value: true,
						enumerable: false,
					}),
				}),
			).toBe(false)

			expect(isCaptureStamp({ ...stamp, image: { ...stamp.image, extra: true } })).toBe(false)
			expect(
				isCaptureStamp({
					...stamp,
					image: Object.defineProperty({ ...stamp.image }, 'extra', {
						value: true,
						enumerable: false,
					}),
				}),
			).toBe(false)

			expect(
				isCaptureCollection({
					...CAPTURE_COLLECTION_FIXTURE,
					run: { ...CAPTURE_COLLECTION_FIXTURE.run, extra: true },
				}),
			).toBe(false)
			expect(
				isCaptureCollection({
					...CAPTURE_COLLECTION_FIXTURE,
					report: Object.defineProperty({ ...CAPTURE_COLLECTION_FIXTURE.report }, 'extra', {
						value: true,
						enumerable: false,
					}),
				}),
			).toBe(false)
		})

		it('refuses non-enumerable extra keys on lookups in isCaptureLookupJournal without spread stripping', () => {
			const storedLookup = { ...createLookupFixture(), inputs: FIXTURE_HASH }
			const journal = {
				version: CAPTURE_VERSION,
				populations: { [FIXTURE_HASH]: createLookupFixture().inputs },
				lookups: [storedLookup],
			}
			expect(isCaptureLookupJournal(journal)).toBe(true)
			expect(
				isCaptureLookupJournal({
					...journal,
					lookups: [{ ...storedLookup, extra: true }],
				}),
			).toBe(false)
			expect(
				isCaptureLookupJournal({
					...journal,
					lookups: [
						Object.defineProperty({ ...storedLookup }, 'extra', {
							value: true,
							enumerable: false,
						}),
					],
				}),
			).toBe(false)
			expect(
				isCaptureLookupJournal({
					...journal,
					lookups: [
						{
							...storedLookup,
							run: Object.defineProperty({ ...storedLookup.run }, 'extra', {
								value: true,
								enumerable: false,
							}),
						},
					],
				}),
			).toBe(false)
		})

		it('refuses non-enumerable extra keys on populations and entries dictionaries', () => {
			const storedStamp = { ...stamp, shared: { ...stamp.shared, files: FIXTURE_HASH } }
			const storedCollection = {
				...CAPTURE_COLLECTION_FIXTURE,
				inputs: { ...CAPTURE_COLLECTION_FIXTURE.inputs, files: inputs },
			}
			const document = {
				version: CAPTURE_VERSION,
				populations: { [FIXTURE_HASH]: stamp.shared.files, [inputs]: createLookupFixture().inputs },
				registry: createRegistryFixture(),
				entries: { 'pages/inbox--light-390.png': storedStamp },
				lookups: [{ ...createLookupFixture(), inputs }],
				collections: [storedCollection],
			}
			expect(
				isCaptureLookupJournal({
					version: CAPTURE_VERSION,
					populations: { [FIXTURE_HASH]: stamp.shared.files, extra: {} },
					lookups: [],
				}),
			).toBe(false)
			expect(
				isCaptureLookupJournal({
					version: CAPTURE_VERSION,
					populations: Object.defineProperty({ [FIXTURE_HASH]: stamp.shared.files }, 'extra', {
						value: {},
						enumerable: false,
					}),
					lookups: [],
				}),
			).toBe(false)
			expect(
				isCaptureManifestDocument({
					...document,
					populations: Object.defineProperty({ [FIXTURE_HASH]: stamp.shared.files }, 'extra', {
						value: {},
						enumerable: false,
					}),
				}),
			).toBe(false)
			expect(
				isCaptureManifest({
					...createManifestFixture(),
					entries: Object.defineProperty({ 'pages/inbox--light-390.png': stamp }, 'extra', {
						value: {},
						enumerable: false,
					}),
				}),
			).toBe(false)
			expect(
				isCaptureExpandedManifest({
					...createManifestFixture(),
					entries: Object.defineProperty({ 'pages/inbox--light-390.png': stamp }, '../a.png', {
						value: stamp,
						enumerable: false,
					}),
				}),
			).toBe(false)
			expect(
				isCaptureManifestDocument({
					...document,
					entries: Object.defineProperty(
						{ 'pages/inbox--light-390.png': storedStamp },
						'../a.png',
						{ value: storedStamp, enumerable: false },
					),
				}),
			).toBe(false)
		})

		it('refuses non-enumerable extra keys on stored stamps and collections in isCaptureManifestDocument', () => {
			const storedStamp = { ...stamp, shared: { ...stamp.shared, files: FIXTURE_HASH } }
			const storedCollection = {
				...CAPTURE_COLLECTION_FIXTURE,
				inputs: { ...CAPTURE_COLLECTION_FIXTURE.inputs, files: inputs },
			}
			const document = {
				version: CAPTURE_VERSION,
				populations: { [FIXTURE_HASH]: stamp.shared.files, [inputs]: createLookupFixture().inputs },
				registry: createRegistryFixture(),
				entries: { 'pages/inbox--light-390.png': storedStamp },
				lookups: [{ ...createLookupFixture(), inputs }],
				collections: [storedCollection],
			}
			expect(
				isCaptureManifestDocument({
					...document,
					entries: {
						'pages/inbox--light-390.png': Object.defineProperty({ ...storedStamp }, 'extra', {
							value: true,
							enumerable: false,
						}),
					},
				}),
			).toBe(false)
			expect(
				isCaptureManifestDocument({
					...document,
					entries: {
						'pages/inbox--light-390.png': {
							...storedStamp,
							image: Object.defineProperty({ ...storedStamp.image }, 'extra', {
								value: true,
								enumerable: false,
							}),
						},
					},
				}),
			).toBe(false)
			expect(
				isCaptureManifestDocument({
					...document,
					collections: [
						Object.defineProperty({ ...storedCollection }, 'extra', {
							value: true,
							enumerable: false,
						}),
					],
				}),
			).toBe(false)
			expect(
				isCaptureManifestDocument({
					...document,
					collections: [
						{
							...storedCollection,
							run: Object.defineProperty({ ...storedCollection.run }, 'extra', {
								value: true,
								enumerable: false,
							}),
						},
					],
				}),
			).toBe(false)
		})

		it('keeps isCaptureGeometry open for foreign extra properties while refusing arrays', () => {
			expect(isCaptureGeometry({ name: 'light-390', width: 390, height: 844, extra: true })).toBe(
				true,
			)
			expect(
				isCaptureGeometry(
					Object.defineProperty({ name: 'light-390', width: 390, height: 844 }, 'extra', {
						value: true,
						enumerable: false,
					}),
				),
			).toBe(true)
			expect(
				isCaptureGeometry(
					Object.assign(Object.create({ name: 'light-390' }), { width: 390, height: 844 }),
				),
			).toBe(true)
			expect(
				isCaptureGeometry(Object.assign([], { name: 'light-390', width: 390, height: 844 })),
			).toBe(false)
		})
	})
})

describe('isCaptureManifestDocument', () => {
	const stamp = createStampFixture()
	const inputs = 'b'.repeat(64)
	const document = {
		version: CAPTURE_VERSION,
		populations: { [FIXTURE_HASH]: stamp.shared.files, [inputs]: createLookupFixture().inputs },
		registry: createRegistryFixture(),
		entries: {
			'pages/inbox--light-390.png': { ...stamp, shared: { ...stamp.shared, files: FIXTURE_HASH } },
		},
		lookups: [{ ...createLookupFixture(), inputs }],
		collections: [
			{
				...CAPTURE_COLLECTION_FIXTURE,
				inputs: { ...CAPTURE_COLLECTION_FIXTURE.inputs, files: inputs },
			},
		],
	}

	it('accepts a document with and without collection receipts', () => {
		expect(isCaptureManifestDocument(document)).toBe(true)
		const { collections: _collections, ...bare } = document
		expect(isCaptureManifestDocument(bare)).toBe(true)
		expect(isCaptureManifestDocument({ ...bare, entries: {}, lookups: [], populations: {} })).toBe(
			true,
		)
	})

	it.each([
		['version 1', { ...document, version: 1 }],
		['no version', { ...document, version: undefined }],
		['no population table', { ...document, populations: undefined }],
		[
			'the table under its earlier name',
			{ ...document, populations: undefined, files: document.populations },
		],
		['a short table key', { ...document, populations: { abc: {} } }],
		[
			'a malformed table map',
			{ ...document, populations: { [FIXTURE_HASH]: { '../escape': FIXTURE_HASH } } },
		],
		['no registry', { ...document, registry: undefined }],
		[
			'an escaping stamp key',
			{ ...document, entries: { '../a.png': document.entries['pages/inbox--light-390.png'] } },
		],
		[
			'a stamp with an embedded shared map',
			{ ...document, entries: { 'pages/inbox--light-390.png': stamp } },
		],
		[
			'a stamp with a short shared key',
			{
				...document,
				entries: {
					'pages/inbox--light-390.png': { ...stamp, shared: { ...stamp.shared, files: 'abc' } },
				},
			},
		],
		[
			'a malformed stamp',
			{
				...document,
				entries: {
					'pages/inbox--light-390.png': {
						shared: document.entries['pages/inbox--light-390.png'].shared,
					},
				},
			},
		],
		['a lookup with an embedded input map', { ...document, lookups: [createLookupFixture()] }],
		['a malformed lookup', { ...document, lookups: [{ inputs }] }],
		[
			'a collection with an embedded input map',
			{ ...document, collections: [CAPTURE_COLLECTION_FIXTURE] },
		],
		[
			'a malformed collection',
			{ ...document, collections: [{ inputs: document.collections[0]?.inputs }] },
		],
		['an expanded manifest', createManifestFixture()],
	])('refuses %s', (_title, value) => {
		expect(isCaptureManifestDocument(value)).toBe(false)
	})

	it('accepts a destination with and without its optional section', () => {
		expect(isCaptureDestination(createDestinationFixture())).toBe(true)
		expect(isCaptureDestination(createDestinationFixture({ section: 'inbox' }))).toBe(true)
		expect(isCaptureDestination(createDestinationFixture({ section: 'a b' }))).toBe(false)
	})
})

describe('capture path vocabulary', () => {
	it.each(REFUSED_PATHS)('refuses %j as a path and as a segment', (path) => {
		expect(isCapturePath(path)).toBe(false)
		expect(isCaptureSegment(path)).toBe(false)
	})

	it('accepts a portable relative path and refuses nothing it should keep', () => {
		expect(isCapturePath('tmp/captures/states/pages/inbox--light-390.png')).toBe(true)
		expect(isCapturePath('a')).toBe(true)
		expect(isCapturePath('tmp/.hidden/x.png')).toBe(true)
	})

	it('accepts glob wildcards in a pattern and refuses traversal, backslashes, and device names', () => {
		expect(isCapturePattern('src/**')).toBe(true)
		expect(isCapturePattern('src/*.{ts,vue}')).toBe(true)
		expect(isCapturePattern('src/?x.ts')).toBe(true)
		expect(isCapturePath('src/*.ts')).toBe(false)
		for (const pattern of ['../src/**', 'src//x', 'src\\x', 'src/NUL', 'src/a.', '', 'src/a|b']) {
			expect(isCapturePattern(pattern)).toBe(false)
		}
	})

	it('accepts a canonical segment and a colon-separated selector and refuses the rest', () => {
		for (const segment of ['light-390', 'inbox', 'a_b', 'A1']) {
			expect(isCaptureSegment(segment)).toBe(true)
		}
		for (const segment of ['', '-x', '_x', 'a b', 'a/b', 'a.b', 'a:b', 'é']) {
			expect(isCaptureSegment(segment)).toBe(false)
		}
		expect(isCaptureSelector('pages')).toBe(true)
		expect(isCaptureSelector('reference:components:modal')).toBe(true)
		for (const selector of ['', 'pages:', ':pages', 'pages::mail', 'pages:a b', 42, undefined]) {
			expect(isCaptureSelector(selector)).toBe(false)
		}
	})

	it('accepts only lowercase sixty-four-character hexadecimal digests', () => {
		expect(isCaptureHash(FIXTURE_HASH)).toBe(true)
		for (const digest of [
			'A'.repeat(64),
			'a'.repeat(63),
			'a'.repeat(65),
			'g'.repeat(64),
			7,
			null,
		]) {
			expect(isCaptureHash(digest)).toBe(false)
		}
	})

	it('accepts a portable hash map and refuses a bad key, a bad digest, or a case-folded duplicate', () => {
		expect(isCaptureHashes({})).toBe(true)
		expect(isCaptureHashes({ 'src/a.ts': FIXTURE_HASH, 'src/b.ts': FIXTURE_HASH })).toBe(true)
		expect(isCaptureHashes({ '../a.ts': FIXTURE_HASH })).toBe(false)
		expect(isCaptureHashes({ 'a.ts': 'x' })).toBe(false)
		expect(isCaptureHashes({ 'A.ts': FIXTURE_HASH, 'a.ts': FIXTURE_HASH })).toBe(false)
		expect(
			isCaptureHashes(
				Object.defineProperty({ 'src/a.ts': FIXTURE_HASH }, '../a.ts', {
					value: FIXTURE_HASH,
					enumerable: false,
				}),
			),
		).toBe(false)
		expect(
			isCaptureHashes(
				Object.defineProperty({ 'src/a.ts': FIXTURE_HASH }, 'extra', {
					value: 'x',
					enumerable: false,
				}),
			),
		).toBe(false)
		expect(
			isCaptureHashes(
				Object.defineProperty({ 'A.ts': FIXTURE_HASH }, 'a.ts', {
					value: FIXTURE_HASH,
					enumerable: false,
				}),
			),
		).toBe(false)
		expect(isCaptureHashes([])).toBe(false)
	})
})

describe('capture guard totality', () => {
	const proxy = new Proxy(
		{},
		{
			get: () => {
				throw new Error('Hostile getter')
			},
			has: () => {
				throw new Error('Hostile has')
			},
			ownKeys: () => {
				throw new Error('Hostile keys')
			},
		},
	)
	const cyclic: Record<string, unknown> = {}
	cyclic.self = cyclic
	cyclic.entries = cyclic
	cyclic.registry = cyclic
	const hostile: readonly unknown[] = [
		...createHostileValues(),
		proxy,
		cyclic,
		undefined,
		null,
		[],
		0,
		Number.NaN,
		'manifest',
	]
	const guards = CAPTURE_GUARD_CASES.map(([name, guard]) => [name, guard] as const)

	it('feeds the guards values a naive reader cannot survive', () => {
		// The negative control: a reader that stringifies its input throws on part of this corpus, so
		// a corpus every guard survives is a corpus that could have failed them.
		const failures = hostile.filter((value) => {
			try {
				JSON.stringify(value)
				return false
			} catch {
				return true
			}
		})
		expect(failures.length).toBeGreaterThan(0)
	})

	it.each(guards)('stays total and refuses every hostile value in %s', (_name, guard) => {
		for (const value of hostile) {
			expect(guard(value)).toBe(false)
		}
	})

	it('keeps the remaining guards total over the same corpus, answering a boolean and never throwing', () => {
		const predicates = [
			isCapturePath,
			isCapturePattern,
			isCaptureSegment,
			isCaptureSelector,
			isCaptureHash,
			isCaptureHashes,
			isCaptureExpandedManifest,
			isCaptureDigestReference,
			isCaptureManifestDocument,
		]
		for (const value of hostile) {
			for (const guard of predicates) expect(typeof guard(value)).toBe('boolean')
		}
	})

	it('refuses every hostile value that is not itself a valid name', () => {
		// The word `manifest` in the corpus is a valid path, pattern, segment, and selector, so the
		// refusals read the corpus without it, and a positive control below reads it alone.
		for (const value of hostile.filter((entry) => entry !== 'manifest')) {
			expect(isCapturePath(value)).toBe(false)
			expect(isCapturePattern(value)).toBe(false)
			expect(isCaptureSegment(value)).toBe(false)
			expect(isCaptureSelector(value)).toBe(false)
			expect(isCaptureHash(value)).toBe(false)
			// An empty record is a valid hash map, so this guard is held to totality above, not to refusal.
			expect(isCaptureExpandedManifest(value)).toBe(false)
			expect(isCaptureDigestReference(value)).toBe(false)
			expect(isCaptureManifestDocument(value)).toBe(false)
		}
	})

	it('accepts the corpus word that is a valid name as a name and still refuses it as evidence', () => {
		for (const guard of [isCapturePath, isCapturePattern, isCaptureSegment, isCaptureSelector])
			expect(guard('manifest')).toBe(true)
		expect(isCaptureHash('manifest')).toBe(false)
		expect(isCaptureHashes('manifest')).toBe(false)
		expect(isCaptureExpandedManifest('manifest')).toBe(false)
	})
})
