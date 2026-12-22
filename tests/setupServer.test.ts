import type { CaptureStatus } from '@src/core'
import type { CapturePicture } from '@src/server'
import type { CaptureClosureTrace } from './setupServer.js'
import * as core from '@src/core'
import * as server from '@src/server'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, utimesSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { crc32, inflateSync } from 'node:zlib'
import { isArray, isRecord, parseJSON } from '@orkestrel/contract'
import {
	captureError,
	createHostileValues,
	createRecorder,
	executeScenarios,
	requireValue,
	retryUntil,
	waitForCondition,
	waitForAbort,
	waitForDelay,
} from '@orkestrel/test'
import { createScratch, isRunning } from '@orkestrel/test/server'
import { createTimeout } from '@orkestrel/timeout'
import { isCaptureRun, readCaptureReport } from '@src/core'
import {
	decodeCapturePicture,
	CAPTURE_OWNER_FILE,
	readCaptureInputs,
	readCaptureProject,
	readCaptureRequest,
	readCaptureViewport,
	renderCaptureCommand,
} from '@src/server'
import { describe, expect, it } from 'vitest'
import { CONSUMER_DIRECTORY, CONSUMER_SOURCES } from './fixtures/capture/consumer/constants.js'
import {
	createReceiptFixture,
	FIXTURE_HASH,
	createDeclarationFixture,
	createRequestFixture,
} from './setup.js'
import {
	CAPTURE_ARMS,
	CAPTURE_CONSUMER_FIXTURE,
	CAPTURE_PASS_FIXTURE,
	CAPTURE_PHASE_REFUSALS,
	CAPTURE_POPULATION_COPIES,
	CAPTURE_POPULATION_INPUTS,
	CAPTURE_POPULATION_REFUSALS,
	CAPTURE_POPULATION_SHARED,
	CAPTURE_POPULATION_SOURCES,
	CAPTURE_REAL_WRAPPER,
	CAPTURE_SCALES,
	CAPTURE_POPULATION_DIRECTORY,
	PopulationFixture,
	CAPTURE_SPAN_REFUSALS,
	buildPopulationCases,
	computeCapturePhases,
	extractCaptureSpans,
	renderCapturePass,
	sumCaptureSpans,
	writeCapturePopulation,
	CAPTURE_TRANSPORT,
	writeCaptureTransport,
	prepareCaptureDiscovery,
	launchCaptureDiscovery,
	readCaptureDiscoveryAnswer,
	prepareCaptureProducer,
	launchCaptureProducer,
	readCaptureWrapperProjects,
	IntegrityFixture,
	ComposedFixture,
	ReaderFixture,
	InvocationFixture,
	CaptureThumbnailSequence,
	CAPTURE_CLOSURE_LAUNCHED,
	CAPTURE_CLOSURE_REFUSALS,
	CAPTURE_CLOSURE_STATUSES,
	classifyCaptureClosureLine,
	extractCaptureClosurePairs,
	resolveCaptureClosureCommands,
	CaptureClosureWorkspaces,
	buildCaptureClosureMatrix,
	executeCaptureClosure,
	extractCaptureNextCommand,
	readConsumerReport,
	CaptureConsumer,
	CAPTURE_WORKSPACE_ROOT,
	PACKAGE_ROOT,
	TLA_CASES,
	TLA_DIRECTORY,
	readCaptureHeld,
	requireCaptureBuild,
	importCaptureBuild,
	waitForCaptureStatus,
	stopCaptureTree,
	stopCaptureGroup,
	runCaptureOwnershipRace,
	leaveCaptureTemporary,
	leaveCaptureUnconfirmed,
	leaveCaptureSurvivor,
	countCaptureChildren,
	applyStaleChange,
	averageThumbnailPicture,
	buildCaptureArgumentFaults,
	buildCaptureComposeRefusals,
	buildCaptureProgressLines,
	buildCaptureReaderWriters,
	buildCaptureSheetArguments,
	continueCaptureClosure,
	createCaptureGeometry,
	createCaptureImportInput,
	createCaptureLinkFault,
	createCapturePermanentFault,
	createCaptureReadFault,
	createCaptureRealWorkspace,
	createCaptureTiming,
	createPngBytes,
	createThumbnailPicture,
	describeCaptureClosureSkip,
	describeCaptureReaderRun,
	discoverCaptureFixture,
	editCaptureFreshness,
	encodeFixtureChunk,
	encodeFixtureWord,
	executeCaptureBinary,
	executeCaptureRealDiscovery,
	followCaptureClosure,
	prepareCaptureClosureCell,
	prepareCaptureClosureState,
	readCaptureChildModes,
	readCaptureChildReceipt,
	readCaptureClosureOutcome,
	readCaptureFixtureFiles,
	readCaptureFixtureJSON,
	readCaptureFixtureStatuses,
	readCaptureIntegrationStatuses,
	readCaptureIntegrityReports,
	readCaptureInvocationId,
	readCapturePublishedRegistry,
	readCaptureRecoveries,
	readCaptureRegistrySummary,
	readCaptureRunnerStatuses,
	readCaptureRuns,
	readCaptureSheetIndex,
	readCaptureStageRequest,
	readCaptureTagFilter,
	readCaptureVariantReceipt,
	readExitedPid,
	removeCaptureFixtureFile,
	resolveCaptureClosurePreludes,
	resolveCaptureClosureState,
	startCaptureProgressWriter,
	startCaptureZombie,
	startSleeper,
	stopFixtureChild,
	throwCaptureBusy,
	writeCaptureRefusedOutput,
	buildFreshnessCases,
	buildInvocationScenarios,
	BEHAVIOR,
	BIN_REFUSALS,
	BOARD,
	BRAND_DRIVER,
	BRAND_ENTRIES,
	BRAND_EXPECTED,
	COMPOSED_DIRECTORY,
	COMPOSED_FIRST,
	COMPOSED_OWNERS,
	COMPOSED_PRODUCER,
	FILES,
	FIXTURE_DISCOVERY_FAULTS,
	FIXTURE_DISCOVERY_MESSAGES,
	FIXTURE_FAULTS,
	FIXTURE_FAULT_MESSAGES,
	FIXTURE_GEOMETRY,
	FIXTURE_TIMEOUT,
	UNIFORM_DECLARATIONS,
	INVALID_PICTURE_WIDTHS,
	MAIL,
	MIXED_PICTURES,
	PNG,
	QUOTED,
	READER_COMMANDS,
	READER_CONFIG,
	READER_STANDALONE,
	REGISTRY_REFUSALS,
	RUNNER_FINAL,
	RUNNER_COMMANDS,
	RUNNER_REFUSALS,
	RUNNER_REQUESTS,
	SUPPORTS_GROUP_SIGNAL,
	VARIANTS,
	WIRE_CONFIG,
	WIRE_OWNERS,
	WIRE_VARIANTS,
	createComposedWrapper,
	createProjectFixture,
	createReaderWrapper,
	createStandIn,
	createWireOptions,
	createWireRequest,
	encodeFixturePicture,
	fixtureDeclarations,
	fixtureDestinations,
	isFixtureDiscovery,
	isFixturePicture,
	isFixtureRequest,
	isFixtureWrite,
	placeFixtureFailure,
	readFixtureManifest,
	downgradeCaptureFixture,
	withEnvironment,
	writeFixtureDescription,
	buildCaptureRacingScopes,
	buildFixtureVariants,
	createCaptureCountedPicture,
} from './setupServer.js'
describe('H1 shared infrastructure', () => {
	// X7 round 4
	it('stops a real detached fixture and returns false once it has exited', async () => {
		const child = spawn(
			process.execPath,
			[resolve(import.meta.dirname, 'fixtures/capture/Sleeper.ts')],
			{
				detached: true,
				windowsHide: true,
				stdio: ['ignore', 'pipe', 'ignore'],
			},
		)
		const pid = child.pid
		if (pid === undefined) throw new Error('Detached fixture has no pid')
		const stdout: string[] = []
		child.stdout.setEncoding('utf8').on('data', (text: string) => stdout.push(text))
		try {
			await waitForCondition('the detached fixture reports ready', () =>
				stdout.join('').includes('ready'),
			)
			expect(isRunning(pid)).toBe(true)
			expect(await stopCaptureTree(pid)).toBe(true)
			expect(isRunning(pid)).toBe(false)
			expect(await stopCaptureTree(pid)).toBe(false)
		} finally {
			await stopCaptureTree(pid)
		}
	})
	// X7 round 3
	it('creates an absent scratch parent before constructing an integrity fixture', () => {
		const scratch = createScratch({ prefix: 'capture-parent-' })
		const parent = resolve(scratch.path, 'absent', 'tmp')
		try {
			expect(existsSync(parent)).toBe(false)
			const fixture = new IntegrityFixture({ core, server }, parent)
			try {
				expect(fixture.root.startsWith(parent)).toBe(true)
				expect(existsSync(resolve(fixture.root, 'src/mail/view.ts'))).toBe(true)
			} finally {
				fixture.destroy()
			}
		} finally {
			scratch.destroy()
		}
	})
	// X7 round 3
	it('waits for a complete status record after a partial JSON write', async () => {
		const scratch = createScratch({ prefix: 'capture-status-' })
		const file = scratch.write('status.json', '{')
		const record = { owner: process.pid, pid: process.pid, published: true }
		const complete = waitForDelay(20).then(() =>
			scratch.write('status.json', JSON.stringify(record)),
		)
		try {
			await expect(waitForCaptureStatus(file, ['owner', 'pid'])).resolves.toEqual(record)
		} finally {
			await complete
			scratch.destroy()
		}
	})
	// X7
	it('loads the built CaptureInvocation constructor when the build is current', async () => {
		const { CaptureInvocation } = await importCaptureBuild()
		const built = await import(
			pathToFileURL(resolve(CAPTURE_WORKSPACE_ROOT, 'dist/src/server/index.js')).href
		)
		expect(typeof CaptureInvocation).toBe('function')
		expect(CaptureInvocation).toBe(built.CaptureInvocation)
	})
	// H1w
	it('refuses a stale consumer build before creating its workspace', () => {
		const stale = createScratch({ prefix: 'capture-stale-root-' })
		const parent = createScratch({ prefix: 'capture-stale-parent-' })
		try {
			stale.write('dist/bin/main.js', '')
			stale.write('src/server/leaf.ts', '')
			utimesSync(resolve(stale.path, 'src/server/leaf.ts'), 2, 2)
			utimesSync(resolve(stale.path, 'dist/bin/main.js'), 1, 1)
			expect(() => new CaptureConsumer(undefined, undefined, parent.path, stale.path)).toThrow(
				'npm run build',
			)
			expect(readdirSync(parent.path)).toEqual([])
		} finally {
			parent.destroy()
			stale.destroy()
		}
	})
	// H1w
	it(
		'stops a hung consumer tree when its test signal times out',
		async () => {
			const timeout = createTimeout({ ms: 100 })
			const consumer = new CaptureConsumer(timeout.signal)
			const ready = resolve(consumer.root, 'hung-child.json')
			writeFileSync(
				resolve(consumer.root, 'journey.config.ts'),
				"import { writeFileSync } from 'node:fs'\nwriteFileSync('hung-child.json', JSON.stringify({ pid: process.pid, parent: process.ppid }))\nsetInterval(() => undefined, 1000)\nawait new Promise(() => undefined)\nexport default {}\n",
			)
			const execution = consumer.execute(['registry'])
			try {
				const record = await waitForCaptureStatus(ready, ['parent', 'pid'])
				if (
					!isRecord(record) ||
					typeof record.pid !== 'number' ||
					typeof record.parent !== 'number'
				)
					throw new Error('Missing hung child pids')
				const parent = record.parent
				const pid = record.pid
				try {
					expect(isRunning(parent)).toBe(true)
					expect(isRunning(pid)).toBe(true)
					timeout.start()
					await waitForAbort(timeout.signal)
					await waitForCondition(
						'the consumer and its hung child exit on timeout',
						() => !isRunning(parent) && !isRunning(pid),
						{ budget: 5000 },
					)
					expect(await execution).toMatchObject({ aborted: true })
				} finally {
					await stopCaptureTree(parent)
					await stopCaptureTree(pid)
				}
			} finally {
				await execution.catch(() => undefined)
				timeout.clear()
				consumer.destroy()
			}
		},
		FIXTURE_TIMEOUT,
	)
	// H1v
	it('refuses a stale process fixture build and accepts a current one', () => {
		const scratch = createScratch({ prefix: 'capture-build-age-' })
		try {
			expect(() => requireCaptureBuild(scratch.path)).toThrow('npm run build')
			scratch.write('dist/bin/main.js', '')
			scratch.write('src/server/leaf.ts', '')
			utimesSync(resolve(scratch.path, 'src/server/leaf.ts'), 2, 2)
			utimesSync(resolve(scratch.path, 'dist/bin/main.js'), 1, 1)
			expect(() => requireCaptureBuild(scratch.path)).toThrow('npm run build')
			utimesSync(resolve(scratch.path, 'dist/bin/main.js'), 3, 3)
			expect(() => requireCaptureBuild(scratch.path)).not.toThrow()
		} finally {
			scratch.destroy()
		}
	})
	it('accepts a current build beside the throwaway module the config proof writes', () => {
		const scratch = createScratch({ prefix: 'capture-build-scratch-' })
		try {
			scratch.write('dist/bin/main.js', '')
			utimesSync(resolve(scratch.path, 'dist/bin/main.js'), 1, 1)
			scratch.write('src/core/config-build-Yw8MQW/index.ts', '')
			expect(() => requireCaptureBuild(scratch.path)).not.toThrow()
			scratch.write('src/core/leaf.ts', '')
			expect(() => requireCaptureBuild(scratch.path)).toThrow('npm run build')
		} finally {
			scratch.destroy()
		}
	})
	// H1s
	it(
		'collects every claim and waits for all real contenders to exit',
		async () => {
			const scratch = createScratch({ prefix: 'capture-race-helper-' })
			try {
				scratch.ensure('requests')
				const outcomes = await runCaptureOwnershipRace(scratch.path, 'requests')
				expect(outcomes).toHaveLength(12)
				expect(outcomes.every((outcome) => outcome === 'released')).toBe(true)
				const pid = await leaveCaptureTemporary(scratch.path, 'requests')
				expect(scratch.read(`requests/${CAPTURE_OWNER_FILE}.${String(pid)}.crashed.tmp`)).toContain(
					'crashed-owner',
				)
			} finally {
				scratch.destroy()
			}
		},
		FIXTURE_TIMEOUT,
	)
	it('reads request holders from the explicit request directory without changing them', () => {
		const scratch = createScratch({ prefix: 'capture-held-' })
		try {
			scratch.write('requests/selection-42.json', 'held')
			scratch.write('requests/selection-42.json.tmp', 'pending')
			scratch.write('requests/unrelated.txt', 'other')
			scratch.write(`requests/${CAPTURE_OWNER_FILE}`, 'owner')
			scratch.write(`requests/${CAPTURE_OWNER_FILE}.42.claim.tmp`, 'temporary')
			expect(readCaptureHeld(scratch.path, 'requests').toSorted()).toEqual([
				CAPTURE_OWNER_FILE,
				`${CAPTURE_OWNER_FILE}.42.claim.tmp`,
				'selection-42.json',
				'selection-42.json.tmp',
			])
			expect(scratch.read('requests/selection-42.json')).toBe('held')
		} finally {
			scratch.destroy()
		}
	})
	it('counts only complete child announcements across LF and CRLF', () => {
		expect(countCaptureChildren('pid=42\r\npid=43\nprefix pid=44\npid=bad\n')).toBe(2)
		expect(countCaptureChildren('')).toBe(0)
	})
})

describe('fixtureDeclarations', () => {
	it('declares the five browser cases with the files case eligible for two variants only', () => {
		expect(fixtureDeclarations('light-390').map((entry) => entry.case)).toEqual([
			MAIL,
			QUOTED,
			BOARD,
			FILES,
			BEHAVIOR,
		])
		expect(
			fixtureDeclarations('light-390')
				.filter((entry) => !entry.eligible)
				.map((entry) => entry.case),
		).toEqual([])
		expect(
			fixtureDeclarations('dark-390')
				.filter((entry) => !entry.eligible)
				.map((entry) => entry.case),
		).toEqual([FILES])
		expect(fixtureDeclarations('dark-1280').every((entry) => entry.eligible)).toBe(true)
	})

	it('declares one separate Vue case on request', () => {
		expect(fixtureDeclarations('light-390', true)).toEqual([
			{
				case: 'vue fixture home',
				owner: 'vue:home',
				variant: 'light-390',
				eligible: true,
				states: ['vue-home'],
			},
		])
	})
})

describe('fixtureDestinations', () => {
	it('maps each eligible state to its portfolio path and leaves ineligible cases out', () => {
		expect(
			fixtureDestinations(fixtureDeclarations('dark-390'))
				.map((entry) => entry.file)
				.toSorted(),
		).toEqual([
			'tmp/captures/states/examples/board-screen--dark-390.png',
			'tmp/captures/states/pages/mail-quotes--dark-390.png',
			'tmp/captures/states/pages/mail-reader--dark-390.png',
			'tmp/captures/states/pages/mail-screen--dark-390.png',
		])
	})

	it('moves the focused state to the auxiliary portfolio at the narrow viewport of its producer', () => {
		expect(
			fixtureDestinations(fixtureDeclarations('light-390')).filter(
				(entry) => entry.state === 'files-reading',
			),
		).toMatchObject([
			{
				portfolio: 'files-focused',
				variant: 'light-320',
				project: 'journey:light-390',
				file: 'tmp/captures/files-focused/files-reading--light-320.png',
			},
		])
	})

	it('maps the Vue case to its flat portfolio and refuses an owner without a part', () => {
		expect(fixtureDestinations(fixtureDeclarations('light-390', true))).toMatchObject([
			{
				portfolio: 'vue',
				project: 'vue:light-390',
				file: 'tmp/captures/vue/vue-home--light-390.png',
			},
		])
		expect(() => fixtureDestinations([createDeclarationFixture({ owner: 'pages' })])).toThrow(
			'Invalid fixture owner',
		)
	})
})

describe('isFixtureWrite', () => {
	it('accepts a complete transport with each optional field', () => {
		expect(isFixtureWrite(CAPTURE_TRANSPORT)).toBe(true)
		expect(
			isFixtureWrite({
				...CAPTURE_TRANSPORT,
				request: createRequestFixture(),
				fault: 'identity',
				population: 'partial',
				journal: 'foreign',
				ending: '\r\n',
				vue: true,
				duplicate: false,
			}),
		).toBe(true)
	})

	it.each([
		['a missing report', { ...CAPTURE_TRANSPORT, report: undefined }],
		['a non-boolean capture flag', { ...CAPTURE_TRANSPORT, capture: 'yes' }],
		['a record path that is not text', { ...CAPTURE_TRANSPORT, records: { 'light-390': 1 } }],
		['an unknown fault', { ...CAPTURE_TRANSPORT, fault: 'unknown' }],
		['an unknown population', { ...CAPTURE_TRANSPORT, population: 'everything' }],
		['an unknown journal', { ...CAPTURE_TRANSPORT, journal: 'missing' }],
		['an unknown artifact terminator', { ...CAPTURE_TRANSPORT, ending: '\r' }],
		[
			'a request without a selector',
			{ ...CAPTURE_TRANSPORT, request: { ...createRequestFixture(), selector: 1 } },
		],
		['a non-text variant', { ...CAPTURE_TRANSPORT, variants: ['light-390', 7] }],
	])('refuses %s', (_name, value) => {
		expect(isFixtureWrite(value)).toBe(false)
	})

	it('stays total over hostile values', () => {
		for (const value of createHostileValues()) {
			expect(isFixtureWrite(value)).toBe(false)
			expect(isFixtureRequest(value)).toBe(false)
		}
	})
})

describe('isFixtureRequest', () => {
	it('accepts the request fixture and refuses each field the writer reads when it is wrong', () => {
		expect(isFixtureRequest(createRequestFixture())).toBe(true)
		expect(isFixtureRequest(createRequestFixture({ case: 'inbox', state: 'inbox' }))).toBe(true)
		for (const bad of [
			{ version: 1 },
			{ id: 1 },
			{ pid: '1' },
			{ command: 'stale' },
			{ variants: 'light-390' },
			{ args: [1] },
			{ case: 1 },
		])
			expect(isFixtureRequest({ ...createRequestFixture(), ...bad })).toBe(false)
	})
})

describe('writeFixtureOutputs', { timeout: FIXTURE_TIMEOUT }, () => {
	it('writes a passing reporter, a complete final record, and the frames of every eligible state', () => {
		const fixture = new IntegrityFixture({ core, server })
		try {
			const result = writeCaptureTransport(fixture, createRequestFixture)
			expect(result).toEqual({ code: 0, signal: null })
			const report = readCaptureReport(
				parseJSON(fixture.read('tmp/out/report.json').toString('utf8')),
			)
			expect(report.assertions.map((entry) => entry.case)).toEqual([
				MAIL,
				QUOTED,
				BOARD,
				FILES,
				BEHAVIOR,
			])
			const run = parseJSON(fixture.read('tmp/out/light-390.json').toString('utf8'))
			if (!isCaptureRun(run)) throw new Error('Missing final record')
			expect(run.complete).toBe(true)
			expect(run.entries).toHaveLength(5)
			for (const entry of run.entries) expect(fixture.read(entry.file)).toEqual(PNG)
		} finally {
			fixture.destroy()
		}
	})

	it('heads a capture artifact complete once every state-placing case ran, and scoped otherwise', () => {
		const fixture = new IntegrityFixture({ core, server })
		try {
			const artifact = 'tmp/journey/runs/run-1/narrow/light-390.txt'
			for (const [request, header] of [
				[{ selector: 'all' }, 'coverage=complete'],
				[{ selector: 'pages:mail' }, 'coverage=scoped'],
				[{ selector: 'pages:mail', case: MAIL }, 'coverage=case-scoped'],
			] as const) {
				expect(
					writeCaptureTransport(fixture, createRequestFixture, {
						capture: true,
						request: createRequestFixture({ command: 'capture', args: [], ...request }),
					}),
				).toEqual({ code: 0, signal: null })
				expect(fixture.read(artifact).toString('utf8').split('\n')).toContain(header)
			}
		} finally {
			fixture.destroy()
		}
	})

	it('writes no frame when it is not capturing and none for a stale-image fault', () => {
		const fixture = new IntegrityFixture({ core, server })
		try {
			writeCaptureTransport(fixture, createRequestFixture, { capture: false })
			expect(existsSync(resolve(fixture.root, 'tmp/captures/states'))).toBe(false)
			writeCaptureTransport(fixture, createRequestFixture, { fault: 'stale-image' })
			expect(existsSync(resolve(fixture.root, 'tmp/captures/states'))).toBe(false)
		} finally {
			fixture.destroy()
		}
	})

	it('injects the record and exit faults the engine refuses', () => {
		const fixture = new IntegrityFixture({ core, server })
		try {
			const failed = writeCaptureTransport(fixture, createRequestFixture, {
				fault: 'failed-child',
			})
			expect(failed.code).toBe(7)
			writeCaptureTransport(fixture, createRequestFixture, { fault: 'invalid-record' })
			expect(fixture.read('tmp/out/light-390.json').toString('utf8')).toBe('{')
			const signal = writeCaptureTransport(fixture, createRequestFixture, { fault: 'signal' })
			expect(signal).not.toEqual({ code: 0, signal: null })
		} finally {
			fixture.destroy()
		}
	})

	it('omits the last variant record for a missing-record fault', () => {
		const fixture = new IntegrityFixture({ core, server })
		try {
			expect(
				writeCaptureTransport(fixture, createRequestFixture, {
					variants: ['light-390', 'dark-390'],
					records: { 'light-390': 'tmp/out/light.json', 'dark-390': 'tmp/out/dark.json' },
					capture: false,
					fault: 'missing-record',
				}),
			).toEqual({ code: 0, signal: null })
			expect(existsSync(resolve(fixture.root, 'tmp/out/light.json'))).toBe(true)
			expect(existsSync(resolve(fixture.root, 'tmp/out/dark.json'))).toBe(false)
		} finally {
			fixture.destroy()
		}
	})
})

describe('readFixtureManifest', { timeout: FIXTURE_TIMEOUT }, () => {
	it('answers undefined before the first capture and the exact text after it', () => {
		const fixture = new IntegrityFixture({ core, server })
		try {
			expect(readFixtureManifest(fixture.root)).toBeUndefined()
			fixture.write('tmp/captures/states/manifest.json', '{"exact":true}\n')
			expect(readFixtureManifest(fixture.root)).toBe('{"exact":true}\n')
		} finally {
			fixture.destroy()
		}
	})
})

describe('downgradeCaptureFixture', () => {
	it('writes version 1 on the registry, each receipt, and the journal, and the journal table as inputs', () => {
		const scratch = createScratch({ prefix: 'capture-downgrade-' })
		try {
			const table = { [FIXTURE_HASH]: { 'src/a.ts': FIXTURE_HASH } }
			scratch.write(
				'states/registry.json',
				JSON.stringify({ version: 2, receipts: [{ version: 2, variant: 'wide' }], digest: 'd' }),
			)
			scratch.write(
				'states/lookups.json',
				JSON.stringify({ version: 2, manifest: 'm', populations: table, lookups: [] }),
			)
			downgradeCaptureFixture(scratch.path, 'states')
			expect(
				parseJSON(readFileSync(resolve(scratch.path, 'states/registry.json'), 'utf8')),
			).toEqual({
				version: 1,
				receipts: [{ version: 1, variant: 'wide' }],
				digest: 'd',
			})
			expect(parseJSON(readFileSync(resolve(scratch.path, 'states/lookups.json'), 'utf8'))).toEqual(
				{
					version: 1,
					manifest: 'm',
					inputs: table,
					lookups: [],
				},
			)
		} finally {
			scratch.destroy()
		}
	})

	it('refuses a workspace with no journal', () => {
		const scratch = createScratch({ prefix: 'capture-downgrade-' })
		try {
			scratch.write('states/registry.json', JSON.stringify({ version: 2, receipts: [] }))
			expect(() => downgradeCaptureFixture(scratch.path, 'states')).toThrow('ENOENT')
			scratch.write('states/lookups.json', '[]')
			expect(() => downgradeCaptureFixture(scratch.path, 'states')).toThrow(
				'The workspace holds no registry and lookup journal to downgrade',
			)
		} finally {
			scratch.destroy()
		}
	})
})

describe('fixture fault table', () => {
	it('names a refusal for every fault the child can inject', () => {
		expect(Object.keys(FIXTURE_FAULT_MESSAGES).toSorted()).toEqual([...FIXTURE_FAULTS].toSorted())
	})
})

describe('withEnvironment', () => {
	it('sets each variable for the callback and restores a present and an absent one afterwards', async () => {
		const present = 'CAPTURE_SETUP_PRESENT'
		const absent = 'CAPTURE_SETUP_ABSENT'
		process.env[present] = 'before'
		try {
			const seen = await withEnvironment({ [present]: 'during', [absent]: 'set' }, async () => [
				process.env[present],
				process.env[absent],
			])
			expect(seen).toEqual(['during', 'set'])
			expect(process.env[present]).toBe('before')
			expect(absent in process.env).toBe(false)
		} finally {
			delete process.env[present]
		}
	})

	it('restores the environment and rethrows when the callback fails', async () => {
		const name = 'CAPTURE_SETUP_FAILURE'
		const failure = new Error('callback failed')
		await expect(
			withEnvironment({ [name]: 'during' }, async () => {
				throw failure
			}),
		).rejects.toBe(failure)
		expect(name in process.env).toBe(false)
	})
})

describe('buildCaptureRacingScopes', () => {
	it('runs the action before every membership check and answers each as the plain list does', () => {
		const actions = createRecorder<readonly []>()
		const scopes = buildCaptureRacingScopes(['pages', 'shell'], actions.handler)
		expect([scopes.includes('pages'), scopes.includes('board')]).toEqual([true, false])
		expect(actions.count).toBe(2)
		expect([...scopes]).toEqual(['pages', 'shell'])
	})
})

describe('wire fixtures', () => {
	const ARGV = ['run.ts', '--flag']

	it('builds a request every wrapper check accepts, carrying the process id and arguments given', () => {
		const scratch = createScratch({ prefix: 'wire-' })
		try {
			scratch.write('selection-77.json', JSON.stringify(createWireRequest(77, ARGV)))
			expect(readCaptureRequest(createWireOptions(scratch.path, 77, ARGV))).toMatchObject({
				pid: 77,
				args: ARGV,
				config: WIRE_CONFIG,
				command: 'capture',
				selector: 'app:mail',
				variants: ['compact'],
			})
		} finally {
			scratch.destroy()
		}
	})

	it('replaces a patched field and omits a field patched to undefined', () => {
		const record = createWireRequest(77, ARGV, { selector: 'tools', stage: undefined, extra: 1 })
		expect(record).toMatchObject({ selector: 'tools', extra: 1 })
		expect('stage' in record).toBe(false)
	})

	it('names the wrapper path, owners, and variants the request fixtures validate against', () => {
		expect(createWireOptions('/workspace/requests', 5, ARGV)).toEqual({
			ppid: 5,
			argv: ARGV,
			directory: '/workspace/requests',
			config: WIRE_CONFIG,
			owners: [...WIRE_OWNERS],
			variants: [...WIRE_VARIANTS],
		})
	})

	it('builds a project configuration the runner reads, with overrides replacing and undefined omitting', () => {
		expect(readCaptureProject(createProjectFixture())).toMatchObject({
			name: 'bench:wide',
			first: 'compact',
		})
		expect(readCaptureProject(createProjectFixture({ provide: { first: 'wide' } }))).toMatchObject({
			first: 'wide',
		})
		const missing = createProjectFixture({ provide: { final: undefined } })
		expect(captureError(() => readCaptureProject(missing))).toMatchObject({ code: 'HOST' })
	})
})

describe('the runner fixtures', () => {
	it('names each command-line refusal once, with the text the runner must raise', () => {
		expect(new Set(RUNNER_REFUSALS.map((refusal) => refusal.title)).size).toBe(
			RUNNER_REFUSALS.length,
		)
		expect(RUNNER_REFUSALS.every((refusal) => refusal.message !== '')).toBe(true)
		expect(RUNNER_REFUSALS.filter((refusal) => refusal.args.length === 0)).toHaveLength(1)
		expect(RUNNER_COMMANDS).toEqual(['journey', 'capture'])
	})

	it('declares a request directory and a final case that carry what a hidden default could hide', () => {
		expect(RUNNER_REQUESTS).toBe('var/requests')
		expect(RUNNER_FINAL).toMatch(/[[\]().*+]/u)
	})

	it('reads a group signal as deliverable only off Windows', () => {
		expect(SUPPORTS_GROUP_SIGNAL).toBe(process.platform !== 'win32')
	})
})

describe('the recovery closure fixtures', { timeout: FIXTURE_TIMEOUT }, () => {
	const config = "--config 'fixture with spaces.config.ts'"
	const matrix = buildCaptureClosureMatrix()

	it('copies a workspace whole, Git history included, and rewrites a composed wrapper for its own root', async () => {
		const original = new ComposedFixture({ core, server })
		try {
			original.seed()
			const composed = new ComposedFixture({ core, server }, { source: original.root })
			const plain = new IntegrityFixture({ core, server }, undefined, original.root)
			try {
				const registry = `${COMPOSED_DIRECTORY}/registry.json`
				expect(
					[composed, plain].map((copy) => ({
						root: copy.root === original.root,
						registry: copy.read(registry).equals(original.read(registry)),
						head: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: copy.root, encoding: 'utf8' }),
					})),
				).toEqual(
					[composed, plain].map(() => ({
						root: false,
						registry: true,
						head: execFileSync('git', ['rev-parse', 'HEAD'], {
							cwd: original.root,
							encoding: 'utf8',
						}),
					})),
				)
				expect(composed.read(composed.config).toString('utf8')).toContain(
					JSON.stringify(resolve(composed.root, COMPOSED_DIRECTORY)),
				)
				expect(plain.read(original.config).equals(original.read(original.config))).toBe(true)
				expect((await plain.engine.read({ selector: 'all' })).entries.length).toBeGreaterThan(0)
				composed.write('src/mail/view.ts', '// copy edit\n')
				expect(original.read('src/mail/view.ts').toString('utf8')).toBe('// src/mail/view.ts\n')
			} finally {
				composed.destroy()
				plain.destroy()
			}
		} finally {
			original.destroy()
		}
	})

	it('refuses in a copy the stamped evidence its source workspace reads as current', async () => {
		const original = new ComposedFixture({ core, server })
		try {
			original.seed()
			expect((await original.run('capture', ['pages:mail'])).code).toBe(0)
			const copy = new ComposedFixture({ core, server }, { source: original.root })
			try {
				const [current, copied] = [
					await original.run('stale', ['pages:mail']),
					await copy.run('stale', ['pages:mail']),
				]
				expect({ current: current.code, copied: copied.code }).toEqual({ current: 0, copied: 1 })
				expect(copied.stderr).toContain('Invalid serialized path')
			} finally {
				copy.destroy()
			}
		} finally {
			original.destroy()
		}
	})

	it('gives each refusal one declared code and the command the recovery ruling gives that code', () => {
		const texts = CAPTURE_CLOSURE_REFUSALS.map((entry) => entry.text)
		expect(new Set(texts).size).toBe(texts.length)
		expect(
			texts.filter((text) => texts.some((other) => other !== text && other.includes(text))),
		).toEqual([])
		expect(
			CAPTURE_CLOSURE_REFUSALS.filter(
				(entry) => !core.CAPTURE_ERROR_CODES.some((code) => code === entry.code),
			),
		).toEqual([])
		// The ruling: a registry condition names the refresh, a lookup the owner's journey, an
		// unfinished stage the run's own command, and a usage refusal nothing.
		expect(
			Object.fromEntries(
				['USAGE', 'REGISTRY', 'LOOKUP', 'STAGE'].map((code) => [
					code,
					[
						...new Set(
							CAPTURE_CLOSURE_REFUSALS.filter((entry) => entry.code === code).map(
								(entry) => entry.command ?? 'none',
							),
						),
					],
				]),
			),
		).toEqual({ USAGE: ['none'], REGISTRY: ['registry'], LOOKUP: ['journey'], STAGE: ['own'] })
		expect(
			CAPTURE_CLOSURE_REFUSALS.filter((entry) => entry.command === 'own').map(
				(entry) => entry.text,
			),
		).toEqual(['Runner interrupted', FIXTURE_FAULT_MESSAGES['failed-child']])
		expect(
			Object.entries(CAPTURE_CLOSURE_STATUSES)
				.filter(([, command]) => command === 'frames')
				.map(([status]) => status)
				.toSorted(),
		).toEqual(['drifted', 'missing', 'stale', 'unstamped'])
	})

	it('pairs each flag with its value, so two renderings in any order compare equal', () => {
		expect(
			[
				['pages:mail', '--mode', 'vue', '--no-bail', '--case', 'a b'],
				['pages:mail', '--case=a b', '--no-bail', '--mode', 'vue'],
				['pages:mail', '--case', 'a b', '--mode', 'vue'],
				[],
			].map((argv) => extractCaptureClosurePairs(argv)),
		).toEqual([
			['--case=a b', '--mode=vue', '--no-bail', 'pages:mail'],
			['--case=a b', '--mode=vue', '--no-bail', 'pages:mail'],
			['--case=a b', '--mode=vue', 'pages:mail'],
			[],
		])
	})

	it('names a printed line as the cell own command only when it carries every flag of the run', () => {
		const frames = {
			command: 'capture',
			argv: ['pages:mail', '--mode', 'vue', '--no-bail'],
		} as const
		const stale = { command: 'stale', argv: ['pages:mail', '--state', 'mail-screen'] } as const
		const wrapper = "--config 'fixture with spaces.config.ts'"
		expect([
			classifyCaptureClosureLine(
				`capture frames pages:mail --no-bail --mode vue ${wrapper}`,
				frames,
			),
			classifyCaptureClosureLine(`capture frames pages:mail --mode vue ${wrapper}`, frames),
			classifyCaptureClosureLine(`capture registry ${wrapper}`, frames),
			classifyCaptureClosureLine(`capture journey pages:mail ${wrapper}`, frames),
			classifyCaptureClosureLine(`capture frames pages:mail ${wrapper}`, stale),
			classifyCaptureClosureLine(`capture stale pages:mail --state mail-screen ${wrapper}`, stale),
		]).toEqual(['own', 'other', 'registry', 'journey', 'frames', 'own'])
	})

	it('expects the commands the ruling gives an outcome, and names an unknown refusal or a disagreeing exit', () => {
		const primary = { command: 'stale', root: 'primary' } as const
		const standalone = { command: 'stale', root: 'standalone' } as const
		const journey = { command: 'journey', root: 'standalone' } as const
		const missing = 'Missing accepted registry'
		const rows: ReadonlyArray<{
			readonly code: number
			readonly refusal: string
			readonly statuses: readonly CaptureStatus[]
			readonly cell: Parameters<typeof resolveCaptureClosureCommands>[1]
		}> = [
			{ code: 1, refusal: missing, statuses: [], cell: primary },
			{ code: 1, refusal: missing, statuses: [], cell: standalone },
			{ code: 1, refusal: missing, statuses: [], cell: journey },
			{ code: 64, refusal: missing, statuses: [], cell: primary },
			{ code: 64, refusal: 'Unknown scope: "vue"', statuses: [], cell: journey },
			{ code: 1, refusal: 'Runner interrupted', statuses: [], cell: standalone },
			{
				code: 1,
				refusal: `Unattested producing variant\n${CAPTURE_CLOSURE_LAUNCHED} selected; no later stage ran.`,
				statuses: [],
				cell: primary,
			},
			{ code: 1, refusal: 'No such condition', statuses: [], cell: primary },
			{ code: 1, refusal: '', statuses: ['missing', 'current'], cell: primary },
			{ code: 1, refusal: '', statuses: ['orphan', 'current'], cell: primary },
			{ code: 1, refusal: '', statuses: ['missing'], cell: standalone },
		]
		expect(
			rows.map((row) =>
				resolveCaptureClosureCommands(
					{ code: row.code, next: [], refusal: row.refusal, statuses: row.statuses },
					row.cell,
				),
			),
		).toEqual([
			['registry'],
			[],
			['registry'],
			['exit'],
			[],
			['own'],
			['own', 'registry'],
			['unclassified'],
			['frames'],
			[],
			[],
		])
	})

	it('reads a rendered NEXT command back into its command and arguments, quoting undone', () => {
		const base = { config: resolve(CAPTURE_WORKSPACE_ROOT, READER_CONFIG), variants: [] }
		const lines = [
			renderCaptureCommand(
				'capture',
				{ ...base, variants: [COMPOSED_FIRST], mode: 'vue', case: QUOTED, state: 'mail-screen' },
				'pages:mail',
				CAPTURE_WORKSPACE_ROOT,
			),
			renderCaptureCommand('journey', { ...base, bail: false }, 'all', CAPTURE_WORKSPACE_ROOT),
			renderCaptureCommand('stale', { ...base, portfolio: 'vue' }, 'vue', CAPTURE_WORKSPACE_ROOT),
			renderCaptureCommand('registry', base, undefined, CAPTURE_WORKSPACE_ROOT),
		]
		expect(lines.map((line) => extractCaptureNextCommand(line))).toEqual([
			{
				command: 'capture',
				argv: [
					'pages:mail',
					'--variant',
					COMPOSED_FIRST,
					'--mode',
					'vue',
					'--case',
					QUOTED,
					'--state',
					'mail-screen',
					'--config',
					READER_CONFIG,
				],
			},
			{ command: 'journey', argv: ['all', '--no-bail', '--config', READER_CONFIG] },
			{ command: 'stale', argv: ['vue', '--portfolio', 'vue', '--config', READER_CONFIG] },
			{ command: 'registry', argv: ['--config', READER_CONFIG] },
		])
		for (const line of ['npm test', 'capture sheets all', ''])
			expect(() => extractCaptureNextCommand(line)).toThrow(
				'The NEXT line names no capture command',
			)
	})

	it('ends a cell at its first passing run, and follows each NEXT line until a run prints none', async () => {
		const workspaces = new CaptureClosureWorkspaces({ core, server })
		try {
			const traces: CaptureClosureTrace[] = []
			for (const title of [
				'stale lookup, primary root: journey pages:mail',
				'absent registry, primary root: stale pages:mail',
			]) {
				const cell = requireValue(
					matrix.cells.find((entry) => entry.title === title),
					title,
				)
				const workspace = await workspaces.open(cell)
				try {
					traces.push(await executeCaptureClosure(workspace, cell))
				} finally {
					workspace.destroy()
				}
			}
			expect(
				traces.map((trace) => ({
					repeated: trace.repeated,
					steps: trace.steps.map((step) => ({
						code: step.code,
						next: step.next,
						follows: step.follows.map((follow) => follow.code),
					})),
				})),
			).toEqual([
				{
					repeated: false,
					steps: [{ code: 0, next: [`capture journey all ${config}`], follows: [] }],
				},
				{
					repeated: false,
					steps: [
						{ code: 1, next: [`capture registry ${config}`], follows: [0] },
						{ code: 1, next: [`capture frames pages:mail ${config}`], follows: [0] },
						{ code: 0, next: [], follows: [] },
					],
				},
			])
		} finally {
			workspaces.destroy()
		}
	})

	it('reads a repeated outcome when a followed command leaves the condition, and applies a cell event to its first run alone', async () => {
		const workspaces = new CaptureClosureWorkspaces({ core, server })
		try {
			const absent = requireValue(
				matrix.cells.find(
					(entry) => entry.title === 'absent registry, primary root: stale pages:mail',
				),
				'the absent registry cell',
			)
			const interrupted = requireValue(
				matrix.cells.find(
					(entry) => entry.title === 'interrupt in discovery, primary root: stale pages:mail',
				),
				'the interrupted cell',
			)
			const failing = await workspaces.open(absent)
			const pending = await workspaces.open(interrupted)
			try {
				// A failing child fails the registry refresh, so the refusal it prints repeats.
				const repeated = await withEnvironment({ CAPTURE_PRODUCER_MODE: 'failed-child' }, () =>
					executeCaptureClosure(failing, absent),
				)
				const once = await executeCaptureClosure(pending, interrupted)
				expect({
					repeated: repeated.repeated,
					steps: repeated.steps.map((step) => step.follows.map((follow) => follow.code)),
				}).toEqual({ repeated: true, steps: [[1], []] })
				const [first, ...later] = once.steps
				expect({
					repeated: once.repeated,
					first: first?.refusal.includes('Runner interrupted'),
					next: first?.next,
					later: later.map((step) => step.refusal.includes('Runner interrupted')),
				}).toEqual({
					repeated: false,
					first: true,
					next: [`capture stale pages:mail ${config}`],
					later: expect.arrayContaining([false]),
				})
				expect(later.some((step) => step.refusal.includes('Runner interrupted'))).toBe(false)
			} finally {
				failing.destroy()
				pending.destroy()
			}
		} finally {
			workspaces.destroy()
		}
	})
})

describe('PNG', () => {
	it.each([
		{ name: 'IHDR', offset: 8, length: 13 },
		{ name: 'IDAT', offset: 33, length: 11 },
		{ name: 'IEND', offset: 56, length: 0 },
	])('carries a $name chunk whose checksum zlib agrees with', ({ name, offset, length }) => {
		expect(PNG.readUInt32BE(offset)).toBe(length)
		expect(PNG.subarray(offset + 4, offset + 8).toString('latin1')).toBe(name)
		const stored = PNG.readUInt32BE(offset + 8 + length)
		expect(crc32(PNG.subarray(offset + 4, offset + 8 + length))).toBe(stored)
	})

	it('ends at its last chunk', () => {
		expect(PNG.length).toBe(68)
	})

	it('inflates to one opaque white grey-and-alpha pixel', () => {
		expect([...inflateSync(PNG.subarray(41, 52))]).toEqual([1, 255, 255])
	})
})

describe('isFixturePicture', () => {
	it.each([true, false, MIXED_PICTURES, { 'mail-screen': { width: 1, height: 2048 } }])(
		'accepts %j',
		(value) => {
			expect(isFixturePicture(value)).toBe(true)
		},
	)

	it.each([
		{ 'mail-screen': { width: 0, height: 128 } },
		{ 'mail-screen': { width: 2049, height: 128 } },
		{ 'mail-screen': { width: 1.5, height: 128 } },
		{ 'mail-screen': { width: 128, height: 0 } },
		{ 'mail-screen': { width: 128, height: 2049 } },
		{ 'mail-screen': { width: 128 } },
		{ 'mail-screen': 3 },
		{},
		[],
		null,
		'picture',
	])('refuses %j', (value) => {
		expect(isFixturePicture(value)).toBe(false)
	})

	it('is total over hostile values', () => {
		for (const value of createHostileValues())
			expect(typeof isFixturePicture(value)).toBe('boolean')
	})

	it('is part of the transport guard', () => {
		const base = { variants: ['light-390'], report: 'r.json', records: {}, capture: true }
		expect(isFixtureWrite({ ...base, picture: MIXED_PICTURES })).toBe(true)
		expect(isFixtureWrite({ ...base, picture: { 'mail-screen': { width: 0, height: 1 } } })).toBe(
			false,
		)
	})
})

describe('encodeFixturePicture', () => {
	it('encodes a frame the decoder reads back at the requested size, above the reader floor', () => {
		const bytes = encodeFixturePicture(FIXTURE_GEOMETRY, 'mail-screen', 'light-390')
		expect(bytes.length).toBeGreaterThan(4000)
		const picture = decodeCapturePicture(bytes)
		expect([picture.width, picture.height]).toEqual([128, 128])
		expect(picture.pixels.length).toBe(128 * 128 * 3)
		const tall = decodeCapturePicture(
			encodeFixturePicture({ width: 128, height: 256 }, 'mail-screen', 'light-390'),
		)
		expect([tall.width, tall.height]).toEqual([128, 256])
	})

	it('derives its pixels from the state and the variant, so no two frames are identical', () => {
		const base = encodeFixturePicture(FIXTURE_GEOMETRY, 'mail-screen', 'light-390')
		expect(encodeFixturePicture(FIXTURE_GEOMETRY, 'mail-screen', 'light-390')).toEqual(base)
		expect(encodeFixturePicture(FIXTURE_GEOMETRY, 'mail-reader', 'light-390')).not.toEqual(base)
		expect(encodeFixturePicture(FIXTURE_GEOMETRY, 'mail-screen', 'dark-390')).not.toEqual(base)
	})
})

describe('the picture option of the producer child', { timeout: FIXTURE_TIMEOUT }, () => {
	it('writes the requested geometry per state and the default for the rest', async () => {
		const fixture = new IntegrityFixture({ core, server })
		try {
			fixture.seed()
			await fixture.capture({ selector: 'pages:mail', case: MAIL, picture: MIXED_PICTURES })
			const screen = decodeCapturePicture(
				fixture.read('tmp/captures/states/pages/mail-screen--light-390.png'),
			)
			const reader = decodeCapturePicture(
				fixture.read('tmp/captures/states/pages/mail-reader--light-390.png'),
			)
			expect([screen.width, screen.height]).toEqual([128, 256])
			expect([reader.width, reader.height]).toEqual([128, 128])
		} finally {
			fixture.destroy()
		}
	})

	it('keeps the tiny default frame without a picture and for a false picture', async () => {
		const fixture = new IntegrityFixture({ core, server })
		try {
			fixture.seed()
			await fixture.capture({ selector: 'pages:mail', case: MAIL })
			expect(fixture.read('tmp/captures/states/pages/mail-screen--light-390.png')).toEqual(PNG)
			await fixture.capture({ selector: 'pages:mail', case: MAIL, picture: false })
			expect(fixture.read('tmp/captures/states/pages/mail-screen--light-390.png')).toEqual(PNG)
		} finally {
			fixture.destroy()
		}
	})

	it.each(INVALID_PICTURE_WIDTHS)(
		'refuses invalid fixture pixel width %s before publication beside a valid restoration',
		async (width) => {
			const fixture = new IntegrityFixture({ core, server })
			try {
				fixture.seed()
				const anchor = fixture.read(fixture.options.registry)
				await expect(
					fixture.capture({
						selector: 'pages:mail',
						case: MAIL,
						picture: { 'mail-screen': { width, height: 128 } },
					}),
				).rejects.toThrow('Invalid private fixture transport')
				expect(readFixtureManifest(fixture.root)).toBeUndefined()
				await fixture.capture({
					selector: 'pages:mail',
					case: MAIL,
					picture: { 'mail-screen': { width: 128, height: 256 } },
				})
				const file = 'tmp/captures/states/pages/mail-screen--light-390.png'
				expect(fixture.read(file).length).toBeGreaterThan(4000)
				expect(decodeCapturePicture(fixture.read(file)).height).toBe(256)
				expect(
					(
						await fixture.engine.check({
							selector: 'pages:mail',
							case: MAIL,
							variants: ['light-390'],
						})
					).entries.every((entry) => entry.status === 'current'),
				).toBe(true)
				expect(fixture.read(fixture.options.registry)).toEqual(anchor)
			} finally {
				fixture.destroy()
			}
		},
	)

	it('refuses geometry for an undeclared fixture state without adding an output', async () => {
		const fixture = new IntegrityFixture({ core, server })
		try {
			fixture.seed()
			await expect(
				fixture.capture({
					selector: 'pages:mail',
					case: MAIL,
					picture: { 'mail-unknown': { width: 128, height: 128 } },
				}),
			).rejects.toThrow('Fixture geometry names an undeclared state')
			expect(readFixtureManifest(fixture.root)).toBeUndefined()
			expect(
				existsSync(resolve(fixture.root, 'tmp/captures/states/pages/mail-unknown--light-390.png')),
			).toBe(false)
			await fixture.capture({ selector: 'pages:mail', case: MAIL, picture: true })
			expect(
				(
					await fixture.engine.check({
						selector: 'pages:mail',
						case: MAIL,
						variants: ['light-390'],
					})
				).entries.every((entry) => entry.status === 'current'),
			).toBe(true)
		} finally {
			fixture.destroy()
		}
	})
})

describe('createReaderWrapper', () => {
	it.each(UNIFORM_DECLARATIONS)('preserves $title in every project', ({ uniform }) => {
		const wrapper = createReaderWrapper('/workspace', ['light-390'], uniform)
		const projects = readCaptureWrapperProjects(wrapper)
		if (!isRecord(projects) || !isRecord(projects.test) || !isArray(projects.test.projects))
			throw new Error('Missing projects')
		for (const project of projects.test.projects)
			expect(readCaptureProject(isRecord(project) ? project.test : undefined).uniform).toEqual(
				uniform,
			)
	})

	it('declares one project per producing variant with the host data every project shares', () => {
		const projects = readCaptureWrapperProjects(createReaderWrapper('/workspace'))
		if (!isRecord(projects) || !isRecord(projects.test) || !isArray(projects.test.projects))
			throw new Error('Missing projects')
		expect(projects.test.projects).toHaveLength(VARIANTS.length)
		const first: unknown = projects.test.projects[0]
		expect(readCaptureProject(isRecord(first) ? first.test : undefined)).toMatchObject({
			name: `journey:${VARIANTS[0]}`,
			variant: VARIANTS[0],
			first: VARIANTS[0],
			variants: [...VARIANTS],
			standalone: [READER_STANDALONE],
		})
	})

	it('declares only the producing variants it is given', () => {
		const projects = readCaptureWrapperProjects(createReaderWrapper('/workspace', ['dark-390']))
		if (!isRecord(projects) || !isRecord(projects.test) || !isArray(projects.test.projects))
			throw new Error('Missing projects')
		expect(projects.test.projects).toHaveLength(1)
		expect(READER_CONFIG).toBe('fixture with spaces.config.ts')
		expect(READER_COMMANDS).toEqual(['preflight', 'contact-sheets'])
	})

	it('declares the geometry of every producing variant beyond the fixture four, after them', () => {
		const projects = readCaptureWrapperProjects(
			createReaderWrapper('/workspace', buildFixtureVariants(6)),
		)
		if (!isRecord(projects) || !isRecord(projects.test) || !isArray(projects.test.projects))
			throw new Error('Missing projects')
		expect(projects.test.projects).toHaveLength(6)
		const last: unknown = projects.test.projects.at(-1)
		expect(readCaptureProject(isRecord(last) ? last.test : undefined)).toMatchObject({
			variant: 'tone1-128',
			first: VARIANTS[0],
			variants: [...VARIANTS, 'tone0-128', 'tone1-128'],
		})
	})
})

describe('buildFixtureVariants', () => {
	it('lists the fixture variants first and numbers the rest, and never fewer than the four', () => {
		expect(buildFixtureVariants(6)).toEqual([...VARIANTS, 'tone0-128', 'tone1-128'])
		expect(buildFixtureVariants(2)).toEqual([...VARIANTS])
	})
})

describe('createCaptureCountedPicture', () => {
	it('reports each read of its width, its height, and its gray pixel buffer by name', () => {
		const reads = createRecorder<readonly [keyof CapturePicture]>()
		const picture = createCaptureCountedPicture(2, 1, reads.handler)
		expect(reads.count).toBe(0)
		expect([picture.width, picture.height]).toEqual([2, 1])
		expect([...picture.pixels]).toEqual([128, 128, 128, 128, 128, 128])
		expect(picture.pixels).toBe(picture.pixels)
		expect(reads.calls).toEqual([['width'], ['height'], ['pixels'], ['pixels'], ['pixels']])
	})

	it('holds an empty pixel buffer for an empty geometry', () => {
		const reads = createRecorder<readonly [keyof CapturePicture]>()
		expect(createCaptureCountedPicture(0, 0, reads.handler).pixels).toHaveLength(0)
		expect(reads.calls).toEqual([['pixels']])
	})
})

describe('createComposedWrapper', () => {
	it('declares one project per producing variant, each with the owner tags and the shared host data', () => {
		const text = createComposedWrapper('/workspace')
		const projects: unknown = parseJSON(text.slice('export default '.length))
		if (!isRecord(projects) || !isRecord(projects.test) || !isArray(projects.test.projects))
			throw new Error('Missing projects')
		expect(projects.test.projects).toHaveLength(VARIANTS.length)
		for (const [index, project] of projects.test.projects.entries()) {
			expect(readCaptureProject(isRecord(project) ? project.test : undefined)).toMatchObject({
				name: `journey:${VARIANTS[index]}`,
				variant: VARIANTS[index],
				first: COMPOSED_FIRST,
				variants: [...VARIANTS],
				tags: COMPOSED_OWNERS.map((owner) => `owner:${owner}`),
				directory: resolve('/workspace', COMPOSED_DIRECTORY),
			})
		}
	})

	it('declares the viewport geometry the readers read for every variant', () => {
		const text = createComposedWrapper('/workspace')
		const projects: unknown = parseJSON(text.slice('export default '.length))
		if (!isRecord(projects) || !isRecord(projects.test) || !isArray(projects.test.projects))
			throw new Error('Missing projects')
		const first: unknown = projects.test.projects[0]
		expect(readCaptureViewport(isRecord(first) ? first.test : undefined)).toEqual({
			name: VARIANTS[0],
			width: 128,
			height: 128,
		})
	})

	it('stages the variant it is given first in every project, and COMPOSED_FIRST by default', () => {
		for (const [text, expected] of [
			[createComposedWrapper('/workspace', 'dark-1280'), 'dark-1280'],
			[createComposedWrapper('/workspace'), COMPOSED_FIRST],
		] as const) {
			const projects: unknown = parseJSON(text.slice('export default '.length))
			if (!isRecord(projects) || !isRecord(projects.test) || !isArray(projects.test.projects))
				throw new Error('Missing projects')
			const firsts = projects.test.projects.map((project: unknown) =>
				isRecord(project) ? readCaptureProject(project.test).first : undefined,
			)
			expect(firsts).toEqual(VARIANTS.map(() => expected))
		}
	})
})

describe('createStandIn', () => {
	it('bakes in the primary directory only, then loads the producer by its file URL', () => {
		const text = createStandIn()
		expect(text).toContain(
			`process.env.CAPTURE_PRODUCER_DIRECTORY = ${JSON.stringify(COMPOSED_DIRECTORY)}`,
		)
		expect(text).not.toContain('CAPTURE_PRODUCER_REQUESTS')
		expect(text).toContain(`await import(${JSON.stringify(pathToFileURL(COMPOSED_PRODUCER).href)})`)
		expect(existsSync(COMPOSED_PRODUCER)).toBe(true)
	})
})
describe('the producer child of a composed workspace', { timeout: FIXTURE_TIMEOUT }, () => {
	const REQUESTS = 'tmp/requests'
	const DIRECTORY = 'tmp/captures/states'

	it('writes the reporter and the final record of the stage its parent requested, capture-free for a journey', () => {
		const scratch = createScratch({ prefix: 'producer-' })
		try {
			const { report, args } = prepareCaptureProducer(scratch, 'journey', createRequestFixture)
			const child = launchCaptureProducer(scratch, {}, args)
			expect(child.status === 0 ? 0 : child.stderr).toBe(0)
			expect(
				readCaptureReport(parseJSON(scratch.read(report) ?? '')).assertions.length,
			).toBeGreaterThan(0)
			const run: unknown = parseJSON(
				scratch.read(`${DIRECTORY}/runs/run-1/narrow/light-390.json`) ?? '',
			)
			expect(isCaptureRun(run)).toBe(true)
			expect(isCaptureRun(run) ? run.entries : undefined).toEqual([])
			expect(scratch.has('ready.json')).toBe(false)
		} finally {
			scratch.destroy()
		}
	})

	it('writes frames for a capture and a larger picture on request', () => {
		const scratch = createScratch({ prefix: 'producer-' })
		try {
			const { args } = prepareCaptureProducer(scratch, 'capture', createRequestFixture)
			const child = launchCaptureProducer(scratch, { CAPTURE_PRODUCER_PICTURE: '1' }, args)
			expect(child.status === 0 ? 0 : child.stderr).toBe(0)
			const run: unknown = parseJSON(
				scratch.read(`${DIRECTORY}/runs/run-1/narrow/light-390.json`) ?? '',
			)
			const entries = isCaptureRun(run) ? run.entries : []
			expect(entries.length).toBeGreaterThan(0)
			for (const entry of entries) expect(scratch.has(entry.file)).toBe(true)
		} finally {
			scratch.destroy()
		}
	})

	it('injects the protocol fault the environment names', () => {
		const scratch = createScratch({ prefix: 'producer-' })
		try {
			const { args } = prepareCaptureProducer(scratch, 'journey', createRequestFixture)
			const environment = { CAPTURE_PRODUCER_MODE: 'failed-child' }
			const child = launchCaptureProducer(scratch, environment, args)
			expect(child.status).toBe(7)
		} finally {
			scratch.destroy()
		}
	})

	it('refuses a parent that wrote no request', () => {
		const scratch = createScratch({ prefix: 'producer-' })
		try {
			const child = launchCaptureProducer(scratch)
			expect(child.status).not.toBe(0)
			expect(child.stderr).toContain('selection')
		} finally {
			scratch.destroy()
		}
	})

	it('reports ready and then stays alive until it is ended, in hang mode', async () => {
		const scratch = createScratch({ prefix: 'producer-' })
		const { args } = prepareCaptureProducer(scratch, 'journey', createRequestFixture)
		const child = spawn(process.execPath, [COMPOSED_PRODUCER, ...args], {
			cwd: scratch.path,
			env: {
				...process.env,
				CAPTURE_REQUESTS: resolve(scratch.path, REQUESTS),
				CAPTURE_PRODUCER_DIRECTORY: DIRECTORY,
				CAPTURE_PRODUCER_MODE: 'hang',
			},
			stdio: 'ignore',
			windowsHide: true,
		})
		try {
			const ready = await waitForCaptureStatus(resolve(scratch.path, 'ready.json'), ['pid'])
			expect(isRecord(ready) ? ready.pid : undefined).toBe(child.pid)
			expect(child.exitCode).toBeNull()
		} finally {
			child.kill()
			await waitForCondition(
				'the producer has exited',
				() => child.exitCode !== null || child.signalCode !== null,
				{
					budget: 20_000,
				},
			)
			scratch.destroy()
		}
	})
})

describe('the discovery answer of a composed workspace', { timeout: FIXTURE_TIMEOUT }, () => {
	const REQUESTS = 'tmp/requests'
	const REQUEST = { id: 'run-1', nonce: 'nonce-1', config: READER_CONFIG }

	it('writes the projects of the wrapper, unjudged, with the echoes of the request, its parent, and itself', () => {
		const scratch = createScratch({ prefix: 'discovery-' })
		try {
			const child = launchCaptureDiscovery(scratch, prepareCaptureDiscovery(scratch))
			expect(child.status === 0 ? 0 : child.stderr).toBe(0)
			const description = readCaptureDiscoveryAnswer(scratch)
			expect(description).toMatchObject({ version: 2, ...REQUEST, parent: process.pid })
			expect(isRecord(description) ? description.pid : undefined).toEqual(expect.any(Number))
			const projects = isRecord(description) ? description.projects : undefined
			expect(isArray(projects) ? projects.length : 0).toBe(VARIANTS.length)
			expect(scratch.has('ready.json')).toBe(false)
		} finally {
			scratch.destroy()
		}
	})

	it('keeps its fault table complete: one refusal text per fault', () => {
		expect(Object.keys(FIXTURE_DISCOVERY_MESSAGES).toSorted()).toEqual(
			[...FIXTURE_DISCOVERY_FAULTS].toSorted(),
		)
	})

	it.each([
		{ fault: 'replay', field: 'nonce', expected: 'replayed' },
		{ fault: 'other-invocation', field: 'id', expected: 'foreign' },
		{ fault: 'other-config', field: 'config', expected: 'other.config.ts' },
		{ fault: 'empty', field: 'projects', expected: [] },
	])('injects the $fault fault into the $field it echoes', ({ fault, field, expected }) => {
		const scratch = createScratch({ prefix: 'discovery-' })
		try {
			const child = launchCaptureDiscovery(scratch, prepareCaptureDiscovery(scratch), fault)
			expect(child.status === 0 ? 0 : child.stderr).toBe(0)
			const description = readCaptureDiscoveryAnswer(scratch)
			expect(isRecord(description) ? description[field] : undefined).toEqual(expected)
		} finally {
			scratch.destroy()
		}
	})

	it('injects a parent that is not the process which spawned it', () => {
		const scratch = createScratch({ prefix: 'discovery-' })
		try {
			const config = prepareCaptureDiscovery(scratch)
			const child = launchCaptureDiscovery(scratch, config, 'other-parent')
			expect(child.status === 0 ? 0 : child.stderr).toBe(0)
			const written = readCaptureDiscoveryAnswer(scratch)
			expect(isRecord(written) ? written.parent : undefined).not.toBe(process.pid)
		} finally {
			scratch.destroy()
		}
	})

	it('injects a writer that is not the child the runner spawned, and keeps the real parent', () => {
		const scratch = createScratch({ prefix: 'discovery-' })
		try {
			const config = prepareCaptureDiscovery(scratch)
			const child = launchCaptureDiscovery(scratch, config, 'other-child')
			const written = readCaptureDiscoveryAnswer(scratch)
			expect(isRecord(written) ? written.pid : undefined).not.toBe(child.pid)
			expect(isRecord(written) ? written.parent : undefined).toBe(process.pid)
		} finally {
			scratch.destroy()
		}
	})

	it('exits 7 after writing the answer when it is told to fail', () => {
		const scratch = createScratch({ prefix: 'discovery-' })
		try {
			const child = launchCaptureDiscovery(scratch, prepareCaptureDiscovery(scratch), 'failed')
			expect(child.status).toBe(7)
			expect(scratch.has(`${REQUESTS}/runs/run-1/description.json`)).toBe(true)
		} finally {
			scratch.destroy()
		}
	})

	it('exits cleanly and writes nothing when it is told to stay silent', () => {
		const scratch = createScratch({ prefix: 'discovery-' })
		try {
			const child = launchCaptureDiscovery(scratch, prepareCaptureDiscovery(scratch), 'silent')
			expect(child.status === 0 ? 0 : child.stderr).toBe(0)
			expect(scratch.has(`${REQUESTS}/runs/run-1/description.json`)).toBe(false)
		} finally {
			scratch.destroy()
		}
	})
	it('writes an unreadable document when it is told to malform the answer', () => {
		const scratch = createScratch({ prefix: 'discovery-' })
		try {
			launchCaptureDiscovery(scratch, prepareCaptureDiscovery(scratch), 'malformed')
			expect(scratch.read(`${REQUESTS}/runs/run-1/description.json`)).toBe('{')
		} finally {
			scratch.destroy()
		}
	})

	it('reports ready and then stays alive until it is ended, when it is told to hang', async () => {
		const scratch = createScratch({ prefix: 'discovery-' })
		const config = prepareCaptureDiscovery(scratch)
		const child = spawn(
			process.execPath,
			[COMPOSED_PRODUCER, 'list', '--filesOnly', '--config', config],
			{
				cwd: scratch.path,
				env: {
					...process.env,
					CAPTURE_REQUESTS: resolve(scratch.path, REQUESTS),
					CAPTURE_PRODUCER_DISCOVERY: 'hang',
				},
				stdio: 'ignore',
				windowsHide: true,
			},
		)
		try {
			await waitForCaptureStatus(resolve(scratch.path, 'ready.json'), ['pid'])
			expect(child.exitCode).toBeNull()
			expect(scratch.has(`${REQUESTS}/runs/run-1/description.json`)).toBe(false)
		} finally {
			child.kill()
			await waitForCondition(
				'the producer has exited',
				() => child.exitCode !== null || child.signalCode !== null,
				{ budget: 20_000 },
			)
			scratch.destroy()
		}
	})

	it('writes through writeFixtureDescription for a wrapper that declares factories and promises', async () => {
		const scratch = createScratch({ prefix: 'discovery-' })
		try {
			const project = { test: { name: 'journey:wide' } }
			scratch.write(
				'wrapper.config.mjs',
				`export default { test: { projects: [() => (${JSON.stringify(project)}), Promise.resolve(${JSON.stringify(project)}), ${JSON.stringify(project)}] } }\n`,
			)
			await writeFixtureDescription({
				request: REQUEST,
				config: resolve(scratch.path, 'wrapper.config.mjs'),
				requests: resolve(scratch.path, REQUESTS),
			})
			const description = readCaptureDiscoveryAnswer(scratch)
			expect(isRecord(description) ? description.projects : undefined).toEqual([
				project,
				project,
				project,
			])
		} finally {
			scratch.destroy()
		}
	})

	it('reads a discovery request only when it carries a phase, an identity, and a challenge', () => {
		expect(isFixtureDiscovery({ phase: 'discover', ...REQUEST })).toBe(true)
		for (const patch of [
			{ phase: 'execute' },
			{ phase: undefined },
			{ id: 1 },
			{ nonce: undefined },
			{ config: undefined },
		])
			expect(isFixtureDiscovery({ phase: 'discover', ...REQUEST, ...patch })).toBe(false)
		for (const value of createHostileValues()) expect(isFixtureDiscovery(value)).toBe(false)
	})
})
describe('registry and executable fixtures', () => {
	it('places an ownerless failing case first or last, skipped under a tag filter, and fails an owned case', () => {
		const owned = {
			fullName: 'a',
			title: 'a',
			ancestorTitles: [],
			status: 'passed',
			duration: 1,
			meta: { owner: 'pages:mail' },
		}
		const first = placeFixtureFailure([owned], 'ownerless-before', false)
		const last = placeFixtureFailure([owned], 'ownerless-after', false)
		expect(first.map((entry) => entry.status)).toEqual(['failed', 'passed'])
		expect(last.map((entry) => entry.status)).toEqual(['passed', 'failed'])
		expect(first[0]?.meta).toEqual({})
		expect(placeFixtureFailure([owned], 'ownerless-after', true).at(-1)?.status).toBe('skipped')
		expect(placeFixtureFailure([owned], 'owned', true).map((entry) => entry.status)).toEqual([
			'failed',
		])
	})

	it('pairs every registry refusal with a fault the producer can inject', () => {
		for (const { fault } of REGISTRY_REFUSALS) expect(FIXTURE_FAULTS).toContain(fault)
	})

	it('names the brand entries the driver loads and prints one observation per claim', () => {
		expect(BRAND_ENTRIES).toEqual({
			import: 'dist/src/core/index.js',
			require: 'dist/src/core/index.cjs',
		})
		expect(BRAND_DRIVER).toContain(BRAND_ENTRIES.import)
		expect(BRAND_DRIVER).toContain(BRAND_ENTRIES.require)
		expect(Object.keys(BRAND_EXPECTED)).toEqual([
			'distinct',
			'own',
			'copyReadsInstalled',
			'installedReadsCopy',
			'requireReadsImport',
			'importReadsRequire',
			'subclass',
			'lookAlike',
			'proxy',
			'branded',
		])
	})

	it('lists distinct executable refusals, each with text to find', () => {
		expect(new Set(BIN_REFUSALS.map((entry) => entry.title)).size).toBe(BIN_REFUSALS.length)
		expect(BIN_REFUSALS.every((entry) => entry.reason !== '')).toBe(true)
	})
})

describe('readConsumerReport', () => {
	it('reads one named consumer report through LF and CRLF output', () => {
		for (const ending of ['\n', '\r\n'])
			expect(
				readConsumerReport(['child output', 'READER {"issues":[]}', ''].join(ending), 'READER'),
			).toEqual({ issues: [] })
	})

	it('refuses missing, malformed, and non-record consumer reports', () => {
		for (const text of ['', 'READER {', 'READER []', 'OTHER {}'])
			expect(() => readConsumerReport(text, 'READER')).toThrow('Missing READER report')
	})
})

describe('buildPopulationCases', () => {
	it('builds one case per state and spreads the states over the owners in turn', () => {
		expect(buildPopulationCases({ states: 3, owners: 2, inputs: 20 })).toEqual([
			{
				case: 'case 0 reaches s0',
				owner: 'pages:part0',
				state: 's0',
				part: 'part0',
				tags: ['owner:pages', 'owner:pages:part0', 'pages', 'pages:part0'],
			},
			{
				case: 'case 1 reaches s1',
				owner: 'pages:part1',
				state: 's1',
				part: 'part1',
				tags: ['owner:pages', 'owner:pages:part1', 'pages', 'pages:part1'],
			},
			{
				case: 'case 2 reaches s2',
				owner: 'pages:part0',
				state: 's2',
				part: 'part0',
				tags: ['owner:pages', 'owner:pages:part0', 'pages', 'pages:part0'],
			},
		])
	})
})

describe('writeCapturePopulation', () => {
	it.for(
		Object.entries(CAPTURE_ARMS).flatMap(([arm, variants]) =>
			Object.entries(CAPTURE_SCALES).map(([scale, size]) => ({
				title: `${arm} arm at the ${scale} scale`,
				population: { ...size, ...variants },
			})),
		),
	)(
		'writes the $title with its declared inputs, states, owners, and variants',
		async ({ population }) => {
			const scratch = createScratch({ prefix: 'capture-population-' })
			try {
				writeCapturePopulation(scratch.path, population)
				const inputs = Object.keys(readCaptureInputs(scratch.path, CAPTURE_POPULATION_INPUTS))
				expect(inputs).toHaveLength(population.inputs)
				expect(inputs).toEqual(
					expect.arrayContaining([
						'journey.config.ts',
						'specs/journey.ts',
						'specs/ConsumerJourney.ts',
						'src/shared.ts',
					]),
				)
				const constants: unknown = await import(
					pathToFileURL(resolve(scratch.path, 'specs/constants.ts')).href
				)
				if (!isRecord(constants) || !isArray(constants.CONSUMER_CASES))
					throw new Error('The generated constants declare no cases')
				const cases = constants.CONSUMER_CASES.filter(isRecord)
				expect(cases).toHaveLength(population.states)
				expect(new Set(cases.map((entry) => entry.state)).size).toBe(population.states)
				expect(new Set(cases.map((entry) => entry.owner)).size).toBe(population.owners)
				expect(cases.every((entry) => inputs.includes(`src/${String(entry.part)}.ts`))).toBe(true)
				expect(constants).toMatchObject({
					CONSUMER_SOURCES,
					CONSUMER_FIRST: population.first,
					CONSUMER_VARIANTS: population.variants,
					CONSUMER_INPUTS: CAPTURE_POPULATION_INPUTS,
				})
				for (const [source, targets] of CAPTURE_POPULATION_COPIES)
					for (const target of targets)
						expect(scratch.read(target)).toBe(
							readFileSync(resolve(CAPTURE_CONSUMER_FIXTURE, source), 'utf8'),
						)
			} finally {
				scratch.destroy()
			}
		},
	)

	it('declares the consumer fixture directory, shared sources, and test sources', () => {
		expect(CAPTURE_POPULATION_DIRECTORY).toBe(CONSUMER_DIRECTORY)
		expect(CAPTURE_POPULATION_SOURCES).toEqual(CONSUMER_SOURCES)
	})

	it('writes the veneer kind at the full scale with shared patterns that match most of its inputs', async () => {
		const scratch = createScratch({ prefix: 'capture-population-' })
		try {
			const population = {
				...CAPTURE_SCALES.full,
				...CAPTURE_ARMS.veneer,
				shared: CAPTURE_POPULATION_SHARED,
			}
			writeCapturePopulation(scratch.path, population)
			const inputs = Object.keys(readCaptureInputs(scratch.path, CAPTURE_POPULATION_INPUTS))
			const shared = Object.keys(readCaptureInputs(scratch.path, CAPTURE_POPULATION_SHARED))
			expect(inputs).toHaveLength(population.inputs)
			expect(shared.length * 2).toBeGreaterThan(inputs.length)
			expect(shared.every((file) => inputs.includes(file))).toBe(true)
			for (const pattern of CAPTURE_POPULATION_SHARED)
				expect(Object.keys(readCaptureInputs(scratch.path, [pattern])).length).toBeGreaterThan(0)
			// Each owner's own source and every spec stay outside the shared patterns.
			expect(
				shared.filter((file) => /^src\/part\d+\.ts$/u.test(file) || file.startsWith('specs/')),
			).toEqual([])
			const constants: unknown = await import(
				pathToFileURL(resolve(scratch.path, 'specs/constants.ts')).href
			)
			expect(constants).toMatchObject({
				CONSUMER_SOURCES: { shared: CAPTURE_POPULATION_SHARED, tests: CONSUMER_SOURCES.tests },
				CONSUMER_FIRST: CAPTURE_ARMS.veneer.first,
				CONSUMER_VARIANTS: CAPTURE_ARMS.veneer.variants,
			})
		} finally {
			scratch.destroy()
		}
	})

	it('writes no filler at the least input count its fixed files and owner sources need', () => {
		const scratch = createScratch({ prefix: 'capture-population-' })
		try {
			writeCapturePopulation(scratch.path, {
				...CAPTURE_SCALES.rehearsal,
				...CAPTURE_ARMS.base,
				inputs: 21,
			})
			expect(Object.keys(readCaptureInputs(scratch.path, CAPTURE_POPULATION_INPUTS))).toHaveLength(
				21,
			)
			expect(existsSync(resolve(scratch.path, 'src/filler'))).toBe(false)
		} finally {
			scratch.destroy()
		}
	})

	it.for(CAPTURE_POPULATION_REFUSALS)(
		'refuses $title before it writes',
		({ population, reason }) => {
			const scratch = createScratch({ prefix: 'capture-population-' })
			try {
				expect(() => writeCapturePopulation(scratch.path, population)).toThrow(reason)
				expect(readdirSync(scratch.path)).toEqual([])
			} finally {
				scratch.destroy()
			}
		},
	)
})

describe('PopulationFixture', { timeout: FIXTURE_TIMEOUT }, () => {
	it.for([
		{ title: 'base arm', population: { ...CAPTURE_SCALES.rehearsal, ...CAPTURE_ARMS.base } },
		{
			title: 'veneer kind',
			population: {
				...CAPTURE_SCALES.rehearsal,
				...CAPTURE_ARMS.veneer,
				shared: CAPTURE_POPULATION_SHARED,
			},
		},
	])(
		'stamps, reads, and checks every destination of the $title through the engine',
		async ({ population }) => {
			const fixture = new PopulationFixture({ core, server }, population)
			try {
				const variants = population.variants.map((variant) => variant.name)
				const total = population.states * variants.length
				const shared = Object.keys(
					readCaptureInputs(fixture.root, fixture.population.shared ?? CONSUMER_SOURCES.shared),
				)
				const stage = await fixture.engine.stamp(fixture.stage())
				expect(stage.entries).toHaveLength(total)
				expect(stage.lookups).toHaveLength(total)
				const manifest = server.readCaptureManifest(
					parseJSON(readFileSync(resolve(fixture.root, fixture.options.manifest), 'utf8')),
					fixture.options.manifest,
				)
				const stamps = Object.values(manifest.entries)
				expect(stamps).toHaveLength(total)
				expect(new Set(stamps.map((stamp) => stamp.variant))).toEqual(new Set(variants))
				for (const stamp of stamps)
					expect(Object.keys(stamp.shared.files).toSorted()).toEqual(shared)
				expect(manifest.lookups).toHaveLength(total)
				for (const lookup of manifest.lookups)
					expect(Object.keys(lookup.inputs)).toHaveLength(population.inputs)
				// A second stage replaces every stamp and lookup rather than adding to them.
				await fixture.engine.stamp(fixture.stage())
				const next = server.readCaptureManifest(
					parseJSON(readFileSync(resolve(fixture.root, fixture.options.manifest), 'utf8')),
					fixture.options.manifest,
				)
				expect(Object.keys(next.entries)).toHaveLength(total)
				expect(next.lookups).toHaveLength(total)
				const read = await fixture.engine.read({ selector: 'all' })
				expect(read.entries).toHaveLength(total)
				const check = await fixture.engine.check({ selector: 'all' })
				expect(check.entries).toHaveLength(total)
				expect(check.entries.filter((entry) => entry.status !== 'current')).toEqual([])
				expect(
					readdirSync(resolve(fixture.root, CAPTURE_POPULATION_DIRECTORY, 'pages')).toSorted(),
				).toEqual(
					buildPopulationCases(population)
						.flatMap(({ state }) => variants.map((variant) => `${state}--${variant}.png`))
						.toSorted(),
				)
			} finally {
				fixture.destroy()
			}
		},
	)

	it.for([
		{
			title: 'drifted on every destination of the veneer kind',
			population: {
				...CAPTURE_SCALES.rehearsal,
				...CAPTURE_ARMS.veneer,
				shared: CAPTURE_POPULATION_SHARED,
			},
			status: 'drifted',
		},
		{
			title: 'current on every destination of the base arm',
			population: { ...CAPTURE_SCALES.rehearsal, ...CAPTURE_ARMS.base },
			status: 'current',
		},
	])('reads a filler edit as $title', async ({ population, status }) => {
		const fixture = new PopulationFixture({ core, server }, population)
		try {
			await fixture.engine.stamp(fixture.stage())
			writeFileSync(resolve(fixture.root, 'src/filler/0.ts'), 'export const FILLER = -1\n')
			const check = await fixture.engine.check({ selector: 'all' })
			expect(check.entries).toHaveLength(population.states * population.variants.length)
			expect(check.entries.filter((entry) => entry.status !== status)).toEqual([])
		} finally {
			fixture.destroy()
		}
	})

	it.for(CAPTURE_POPULATION_REFUSALS)(
		'refuses $title with the population writer reason',
		({ population, reason }) => {
			expect(() => new PopulationFixture({ core, server }, population)).toThrow(reason)
		},
	)
})

describe('a consumer workspace at a population', { timeout: FIXTURE_TIMEOUT }, () => {
	it.for(Object.entries(CAPTURE_ARMS))(
		'declares the %s arm to capture discovery through its generated wrapper',
		async ([, arm]) => {
			const population = { ...CAPTURE_SCALES.rehearsal, ...arm }
			const consumer = new CaptureConsumer(undefined, population)
			const output: string[] = []
			const invocation = new server.CaptureInvocation({
				command: 'journey',
				root: consumer.root,
				requests: resolve(consumer.root, 'tmp/capture'),
				stdout: (text) => output.push(text),
				stderr: (text) => output.push(text),
			})
			const discovery = new server.CaptureDiscovery({
				root: consumer.root,
				config: resolve(consumer.root, 'journey.config.ts'),
				invocation,
			})
			invocation.attach()
			try {
				const { projects } = await discovery.describe()
				expect(projects.map((entry) => entry.viewport)).toEqual(arm.variants)
				expect(projects.map((entry) => entry.project.name)).toEqual(
					arm.variants.map((variant) => `journey:${variant.name}`),
				)
				for (const { project } of projects) {
					expect(project).toMatchObject({
						first: arm.first,
						inputs: CAPTURE_POPULATION_INPUTS,
						variants: arm.variants.map((variant) => variant.name),
					})
					expect(project.tags).toEqual(
						expect.arrayContaining([
							'owner:pages',
							...Array.from(
								{ length: population.owners },
								(_, index) => `owner:pages:part${String(index)}`,
							),
						]),
					)
				}
			} finally {
				await invocation.release()
				consumer.destroy()
			}
		},
	)

	it('refuses a population before it leaves a workspace behind', () => {
		requireCaptureBuild()
		const parent = createScratch({ prefix: 'capture-refusal-parent-' })
		try {
			for (const { population, reason } of CAPTURE_POPULATION_REFUSALS)
				expect(() => new CaptureConsumer(undefined, population, parent.path)).toThrow(reason)
			expect(readdirSync(parent.path)).toEqual([])
		} finally {
			parent.destroy()
		}
	})

	it('times every stdout line of a real capture command as the buffered run prints it', async () => {
		const consumer = new CaptureConsumer()
		try {
			const buffered = await consumer.execute(['stale', 'all'])
			const timing = await consumer.measure(['stale', 'all'])
			expect(timing.code).toBe(buffered.code)
			expect(timing.lines.map((line) => line.text.replaceAll(/\d+/gu, 'N'))).toEqual(
				buffered.stdout
					.split(/\r\n|\n/u)
					.slice(0, -1)
					.map((line) => line.replaceAll(/\d+/gu, 'N')),
			)
			expect(timing.lines.length).toBeGreaterThan(0)
			expect(
				timing.lines.every(
					(line, index) =>
						line.at > 0 &&
						line.at >= (timing.lines[index - 1]?.at ?? 0) &&
						line.at <= timing.duration,
				),
			).toBe(true)
			for (const host of [timing.before, timing.after]) {
				expect(host.load).toHaveLength(3)
				expect(host.free).toBeGreaterThan(0)
			}
			expect(() => extractCaptureSpans(timing)).toThrow(`exited ${String(buffered.code)}`)
		} finally {
			consumer.destroy()
		}
	})
})

describe('extractCaptureSpans', () => {
	it('divides each command at its stage, report, and closing lines and closes at the exit', () => {
		expect(CAPTURE_PASS_FIXTURE.map((timing) => extractCaptureSpans(timing))).toEqual([
			[
				{ phase: 'discovery', start: 0, end: 712 },
				{ phase: 'execution', start: 712, end: 4950 },
				{ phase: 'integrity', start: 4950, end: 5283 },
			],
			[
				{ phase: 'discovery', start: 0, end: 578 },
				{ phase: 'execution', start: 578, end: 4585 },
				{ phase: 'integrity', start: 4585, end: 6755 },
			],
			[
				{ phase: 'discovery', start: 0, end: 600 },
				{ phase: 'execution', start: 600, end: 3000 },
				{ phase: 'integrity', start: 3000, end: 4000 },
				{ phase: 'execution', start: 4000, end: 4100 },
				{ phase: 'execution', start: 4100, end: 8000 },
				{ phase: 'integrity', start: 8000, end: 9000 },
			],
			[{ phase: 'integrity', start: 0, end: 1081 }],
			[{ phase: 'image', start: 0, end: 9050 }],
			[{ phase: 'compose', start: 0, end: 23810 }],
		])
	})

	it.for(CAPTURE_SPAN_REFUSALS)('refuses $title', ({ timing, reason }) => {
		expect(() => extractCaptureSpans(timing)).toThrow(reason)
	})
})

describe('sumCaptureSpans', () => {
	it('sums every span of one phase and reads an absent phase as no time', () => {
		const [, , frames] = CAPTURE_PASS_FIXTURE
		if (frames === undefined) throw new Error('The pass fixture holds no frames command')
		const spans = extractCaptureSpans(frames)
		expect(sumCaptureSpans(spans, 'execution')).toBe(6400)
		expect(sumCaptureSpans(spans, 'integrity')).toBe(2000)
		expect(sumCaptureSpans(spans, 'compose')).toBe(0)
	})
})

describe('computeCapturePhases', () => {
	it('reads a pass by phase, moving the check sheets repeats from compose to image work', () => {
		const phases = computeCapturePhases(CAPTURE_PASS_FIXTURE)
		expect(phases).toEqual({
			discovery: 1890,
			execution: 14645,
			integrity: 5584,
			image: 18100,
			compose: 14760,
		})
		expect(Object.values(phases).reduce((total, value) => total + value, 0)).toBe(
			CAPTURE_PASS_FIXTURE.reduce((total, timing) => total + timing.duration, 0),
		)
	})

	it('reads a pass without sheets with no repeated check', () => {
		expect(
			computeCapturePhases(CAPTURE_PASS_FIXTURE.filter((timing) => timing.argv[0] !== 'sheets')),
		).toEqual({ discovery: 1890, execution: 14645, integrity: 5584, image: 9050, compose: 0 })
	})

	it.for(CAPTURE_PHASE_REFUSALS)('refuses $title', ({ timings, reason }) => {
		expect(() => computeCapturePhases(timings)).toThrow(reason)
	})
})

describe('renderCapturePass', () => {
	it('renders one row per command and a pass row with each phase share', () => {
		expect(renderCapturePass(CAPTURE_PASS_FIXTURE).split('\n')).toEqual(
			expect.arrayContaining([
				'| registry | 5283 | 712 | 4238 | 333 | 0 | 0 | 333 | 0.50 to 0.54 | 15396 to 15181 |',
				'| frames all | 9000 | 600 | 6400 | 2000 | 0 | 0 | 1000 + 1000 | 0.50 to 0.54 | 15396 to 15181 |',
				'| pass | 54979 | 1890 (3.4%) | 14645 (26.6%) | 5584 (10.2%) | 18100 (32.9%) | 14760 (26.8%) | | | |',
			]),
		)
	})

	it('refuses a pass the phase reader refuses', () => {
		expect(() => renderCapturePass([])).toThrow('A pass with no command is no reading')
	})
})

describe('image and byte fixture helpers', () => {
	it('builds deterministic thumbnail pictures, geometry, and sequence samples', () => {
		const sequence = new CaptureThumbnailSequence()
		expect(sequence.next().done).toBe(false)
		const thumb = createThumbnailPicture('rule', 18, 18)
		expect([thumb.width, thumb.height, thumb.pixels.length]).toEqual([18, 18, 18 * 18 * 3])
		const averaged = averageThumbnailPicture(thumb, 9, 400)
		expect([averaged.width, averaged.height]).toEqual([2, 2])
		expect(createCaptureGeometry(5, 7)).toEqual({ width: 5, height: 7, pixels: new Uint8Array(0) })
		expect(buildCaptureComposeRefusals({ side: 100, pixels: 10_000 }).length).toBeGreaterThan(0)
	})

	it('encodes PNG words, chunks, and split scanline bytes that decode back cleanly', () => {
		const word = encodeFixtureWord(0x01020304)
		expect([...word]).toEqual([1, 2, 3, 4])
		const chunk = encodeFixtureChunk('tEXt', Buffer.from('ok'))
		expect(chunk.subarray(4, 8).toString('latin1')).toBe('tEXt')
		const png = createPngBytes({ width: 1, height: 1, rows: [[0, 11, 22, 33]], split: true })
		expect([...decodeCapturePicture(png).pixels]).toEqual([11, 22, 33])
	})

	it('builds inert timing records and progress JSONL lines', () => {
		const timing = createCaptureTiming(['registry'], 100, [[10, 'pid=1']], 0)
		expect(timing.evidence).toBe('')
		const lines = buildCaptureProgressLines(77)
		expect(lines).toHaveLength(8)
		expect(parseJSON(lines[0] ?? '')).toMatchObject({ event: 'init', pid: 77 })
	})
})

describe('fault and argument fixture builders', () => {
	it('builds read, permanent, link, busy, and output-refusal faults', () => {
		const scratch = createScratch({ prefix: 'capture-setup-faults-' })
		try {
			const file = scratch.write('a.txt', 'hello')
			const readCalls: string[] = []
			const inactive = new AbortController()
			const reader = createCaptureReadFault('read', 'EACCES', readCalls, inactive.signal)
			expect(() => reader(file)).toThrow('EACCES')
			expect(reader(file)).toBe('hello')

			const permCalls: string[] = []
			expect(() => createCapturePermanentFault(permCalls, 'ENOSPC')()).toThrow('ENOSPC')
			expect(permCalls).toEqual(['ENOSPC'])

			const linkCalls: string[] = []
			const linker = createCaptureLinkFault('read', 'EBUSY', linkCalls)
			expect(() => linker(file)).toThrow('EBUSY')
			expect(linker(file)).toBe('hello')

			expect(() => throwCaptureBusy()).toThrow('busy')
			expect(buildCaptureArgumentFaults(server).length).toBe(3)
			expect(createCaptureImportInput(createReceiptFixture(), { ok: true }).outcome.code).toBe(0)
		} finally {
			scratch.destroy()
		}
	})

	it('parses runner, reader, and closure output helpers cleanly', () => {
		const stdout: string[] = []
		const stderr: string[] = []
		const writers = buildCaptureReaderWriters(
			{ root: '.', config: 'a', journeys: 'b', selection: { selector: 'all', variants: [] } },
			stdout,
			stderr,
		)
		writers.stdout?.('out')
		writers.stderr?.('err')
		expect([stdout, stderr]).toEqual([['out'], ['err']])
		expect(buildCaptureSheetArguments('contact-sheets', 's')).toEqual(['--output', 'tmp/s'])
		expect(buildCaptureSheetArguments('preflight', 's')).toEqual([])
		expect(describeCaptureReaderRun({ status: 1, stdout: 'a', stderr: 'b' })).toEqual({
			code: 1,
			failure: 'ab',
		})
		const id = '11111111-1111-4111-8111-111111111111'
		expect(readCaptureInvocationId(`runs/${id}/selected.json`)).toBe(id)
		expect(readCaptureTagFilter(['--tags-filter', 'owner:pages'])).toBe('owner:pages')
		expect(readCaptureRecoveries({ code: 1, stdout: 'NEXT a\n', stderr: 'NEXT b\n' })).toEqual({
			code: 1,
			stdout: ['NEXT a'],
			stderr: ['NEXT b'],
		})
		expect(readCaptureIntegrityReports('INTEGRITY {"a":1}\n')).toEqual([{ a: 1 }])
		expect(
			readCaptureIntegrationStatuses('INTEGRITY {"entries":[{"status":"missing"}]}\n'),
		).toEqual(['missing'])
		expect(readCaptureRunnerStatuses('INTEGRITY {"entries":[{"status":"current"}]}\n')).toEqual([
			'current',
		])
		expect(readCaptureRegistrySummary('REGISTRY {"entries":2}\n')).toEqual({ entries: 2 })
		expect(
			describeCaptureClosureSkip({
				condition: 'failed child',
				root: 'primary',
				flag: 'none',
				command: 'stale',
			}),
		).toBe('stale starts no stage child')
		expect(resolveCaptureClosureState('absent registry', 'primary')).toBe('empty')
		expect(
			resolveCaptureClosurePreludes({
				condition: 'stale',
				root: 'primary',
				flag: 'none',
				command: 'stale',
			}),
		).toEqual([{ command: 'capture', argv: ['all'] }])
	})
})

describe('workspace, process, and closure fixtures', { timeout: FIXTURE_TIMEOUT }, () => {
	it('drives integrity stale mutations, producer, discovery, and child mode logs', async () => {
		const fixture = await IntegrityFixture.current({ core, server })
		try {
			expect(readCaptureFixtureJSON(fixture, fixture.options.registry)).toBeDefined()
			expect(
				await readCaptureFixtureStatuses(fixture, {
					selector: 'pages:mail',
					variants: ['light-390'],
				}),
			).toEqual(['current', 'current', 'current'])
			applyStaleChange(fixture, 'own-bytes')
			expect(
				await readCaptureFixtureStatuses(fixture, {
					selector: 'pages:mail',
					variants: ['light-390'],
				}),
			).toEqual(['stale', 'stale', 'stale'])

			const transport = writeCaptureTransport(fixture, createRequestFixture)
			expect(transport.code).toBe(0)
			expect(Array.isArray(readCaptureChildModes(fixture))).toBe(true)

			const prodScratch = createScratch({ prefix: 'capture-prod-' })
			try {
				const prepared = prepareCaptureProducer(prodScratch, 'journey', createRequestFixture)
				expect(prepared.args[0]).toContain('--outputFile.json=')
				expect(launchCaptureProducer(prodScratch, {}, ['run']).status).not.toBeNull()
				const configPath = prepareCaptureDiscovery(prodScratch)
				expect(launchCaptureDiscovery(prodScratch, configPath).status).toBe(0)
				expect(readCaptureDiscoveryAnswer(prodScratch)).toBeDefined()
				expect(readCaptureWrapperProjects('export default {"ok":true}')).toEqual({ ok: true })
			} finally {
				prodScratch.destroy()
			}
		} finally {
			fixture.destroy()
		}
	})

	it('drives ReaderFixture, sheet index reading, and real discovery workspaces', async () => {
		const reader = new ReaderFixture({ core, server })
		try {
			reader.seed()
			await reader.capture({ selector: 'pages:mail', picture: true })
			const sheets = await reader.run('contact-sheets', [
				'pages:mail',
				'--variant',
				'light-390',
				'--output',
				'tmp/setup-sheets',
			])
			expect(sheets.status).toBe(0)
			expect(Array.isArray(readCaptureSheetIndex(reader, 'tmp/setup-sheets').sheets)).toBe(true)
		} finally {
			reader.destroy()
		}

		requireCaptureBuild()
		const realScratch = createCaptureRealWorkspace(CAPTURE_REAL_WRAPPER)
		try {
			expect(readCaptureFixtureFiles(realScratch.path, 'specs')).toEqual([
				'sentinel.test.ts',
				'setup.ts',
			])
			const real = await executeCaptureRealDiscovery(
				server.createCaptureRunner,
				realScratch.path,
				[],
			)
			expect(real.code).toBe(64)
		} finally {
			realScratch.destroy()
		}
	})

	it('drives InvocationFixture, process lifecycle helpers, and progress writer', async () => {
		const invFixture = new InvocationFixture({ core, server })
		try {
			expect(() => writeCaptureRefusedOutput(invFixture, 'pid=1\n')).not.toThrow()
			expect(() => writeCaptureRefusedOutput(invFixture, 'other')).toThrow('writer refused')
			const dead = await readExitedPid()
			expect(isRunning(dead)).toBe(false)
			const sleeper = await startSleeper()
			expect(sleeper.pid).toBeDefined()
			await stopFixtureChild(sleeper)
			const groupTarget = await startSleeper()
			try {
				expect(stopCaptureGroup(requireValue(groupTarget.pid, 'Missing sleeper pid'))).toBe(true)
			} finally {
				await stopFixtureChild(groupTarget).catch(() => undefined)
			}
			expect(typeof stopCaptureGroup(dead)).toBe('boolean')

			const writerScratch = createScratch({ prefix: 'capture-writer-' })
			try {
				const { writer, pid } = await startCaptureProgressWriter(writerScratch, 'progress.jsonl')
				expect(isRunning(pid)).toBe(true)
				await stopCaptureTree(pid)
				await stopFixtureChild(writer).catch(() => undefined)
			} finally {
				writerScratch.destroy()
			}

			const unconfirmedScratch = createScratch({ prefix: 'capture-unconfirmed-' })
			const unconfirmed = await leaveCaptureUnconfirmed(unconfirmedScratch.path, RUNNER_REQUESTS)
			try {
				await stopCaptureTree(unconfirmed.pid)
			} finally {
				await retryUntil(
					'release unconfirmed scratch',
					() => unconfirmedScratch.destroy(),
					() => true,
					{ budget: 5_000 },
				)
			}

			const survivorScratch = createScratch({ prefix: 'capture-survivor-' })
			const survivor = await leaveCaptureSurvivor(survivorScratch.path, RUNNER_REQUESTS)
			try {
				await stopCaptureTree(survivor.pid)
			} finally {
				await retryUntil(
					'release survivor scratch',
					() => survivorScratch.destroy(),
					() => true,
					{ budget: 5_000 },
				)
			}
		} finally {
			invFixture.destroy()
		}
	})

	it.skipIf(!existsSync('/proc/self/stat'))(
		'starts and reaps a real Linux zombie holder',
		async () => {
			const zombie = await startCaptureZombie()
			expect(zombie.pid).toBeGreaterThan(0)
			await stopFixtureChild(zombie.holder)
		},
	)

	it('drives ComposedFixture helpers, binary runner, and closure state builders', async () => {
		const composed = new ComposedFixture({ core, server })
		try {
			expect(readCaptureRuns(composed.root, composed.requests)).toEqual([])
			const refresh = await composed.refresh()
			expect(refresh.code).toBe(0)
			const registry = readCapturePublishedRegistry(composed)
			expect(readCaptureVariantReceipt(registry, 'light-390').variant).toBe('light-390')
			const run = await composed.run('journey', ['pages:mail', '--variant', 'light-390'])
			expect(run.code).toBe(0)
			expect(readCaptureStageRequest(composed, run.stdout, 'selected', 'light-390')?.command).toBe(
				'journey',
			)
			expect(readCaptureChildReceipt(composed)).toBeDefined()
			editCaptureFreshness(composed, 'stale')
			removeCaptureFixtureFile(composed, 'receipt.json')

			const discovered = await discoverCaptureFixture(composed)
			expect(discovered.description).toBeDefined()
			const binRun = executeCaptureBinary(composed, ['stale', 'pages:mail'])
			expect(binRun.status).toBe(64)

			const cellWorkspace = prepareCaptureClosureState(
				new ComposedFixture({ core, server }),
				'empty',
			)
			try {
				const outcome = readCaptureClosureOutcome(
					{ core, server },
					await cellWorkspace.run('stale', ['pages:mail']),
				)
				expect(outcome.code).toBe(1)
				const followed = await followCaptureClosure(cellWorkspace, outcome.next, 0)
				expect(Array.isArray(followed)).toBe(true)
			} finally {
				cellWorkspace.destroy()
			}
			const seededCell = await prepareCaptureClosureCell(
				prepareCaptureClosureState(new ComposedFixture({ core, server }), 'seeded'),
				{
					title: 'absent registry cell',
					condition: 'absent registry',
					root: 'primary',
					flag: 'none',
					command: 'stale',
					argv: ['pages:mail'],
					state: 'empty',
					preludes: [],
				},
			)
			try {
				const trace = await continueCaptureClosure(
					seededCell,
					{
						title: 'seeded cell',
						condition: 'absent registry',
						root: 'primary',
						flag: 'none',
						command: 'stale',
						argv: ['pages:mail'],
						state: 'empty',
						preludes: [],
					},
					[],
					{},
				)
				expect(trace.steps.length).toBeGreaterThan(0)
			} finally {
				seededCell.destroy()
			}
		} finally {
			composed.destroy()
		}
	})
})

describe('matrix fixture builders', { timeout: FIXTURE_TIMEOUT }, () => {
	it('builds all 64 freshness truth-table cases from the status precedence helper', () => {
		const cases = buildFreshnessCases(core.resolveCaptureStatus, server.CAPTURE_STATUS_RECOVERIES)
		expect(cases).toHaveLength(64)
		expect(cases[0]?.observed.status).toBe('current')
		expect(cases[0]?.observed.recovery).toBe('absent')
		expect(cases[63]?.observed.status).toBe('duplicate')
		expect(cases[63]?.observed.recovery).toBe('absent')
	})

	it('builds and executes real CaptureInvocation transition scenarios', async () => {
		const scenarios = buildInvocationScenarios({ core, server })
		expect(scenarios).toHaveLength(5)
		const fixtures: InvocationFixture[] = []
		try {
			await executeScenarios(scenarios, () => {
				const fixture = new InvocationFixture({ core, server })
				fixtures.push(fixture)
				return {
					fixture,
					invocation: fixture.next(),
					confirmed: new AbortController(),
				}
			})
		} finally {
			for (const fixture of fixtures) fixture.destroy()
		}
	})
})

describe('TLA_CASES', () => {
	it('resolves the tracked TLA-ts directory and deeply freezes sorted case definitions', () => {
		expect(existsSync(PACKAGE_ROOT)).toBe(true)
		expect(existsSync(TLA_DIRECTORY)).toBe(true)
		const names = TLA_CASES.map((entry) => entry.name)
		expect(names).toEqual(names.toSorted((left, right) => left.localeCompare(right, 'en')))
		expect(Object.isFrozen(TLA_CASES)).toBe(true)
		for (const entry of TLA_CASES) {
			expect(existsSync(resolve(TLA_DIRECTORY, `${entry.name}.tla.ts`))).toBe(true)
			expect(Object.isFrozen(entry)).toBe(true)
			expect(Object.isFrozen(entry.subjects)).toBe(true)
			expect(Object.isFrozen(entry.invariants)).toBe(true)
			expect(Object.isFrozen(entry.controls)).toBe(true)
			expect(entry.invariants.length).toBeGreaterThan(0)
			expect(entry.controls.length).toBeGreaterThan(0)
			for (const control of entry.controls) {
				expect(Object.isFrozen(control)).toBe(true)
			}
		}
	})
})
