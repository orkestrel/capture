import type * as CaptureCore from '@src/core'
import type { createRequestFixture } from './setup.js'
import type { ChildProcess } from 'node:child_process'
import type {
	CaptureDeclaration,
	CaptureReceipt,
	CaptureDestination,
	CaptureErrorCode,
	CaptureRegistry,
	CaptureRequest,
	CaptureRun,
	CaptureExpandedManifest,
	CaptureStatus,
	CaptureViewport,
} from '@src/core'
import type { ExecuteResult, ProcessCommand } from '@orkestrel/process'
import type { ScratchInterface } from '@orkestrel/test/server'
import type {
	CaptureReadOptions,
	CaptureRequestOptions,
	CapturePicture,
	CaptureExecutionResult,
	CaptureIntegrityInterface,
	CaptureIntegrityOptions,
	CaptureReceiptInput,
	CaptureStageOptions,
	CaptureStageResult,
	CaptureCommand,
	CaptureChildTerminationHandler,
	CaptureWriteHandler,
	CaptureOwnershipHost,
	CaptureInvocation,
	CaptureDiscovery,
	CaptureReaderOptions,
} from '@src/server'
import type * as CaptureBuild from '@src/server'
import { createHash, randomUUID } from 'node:crypto'
import { execFileSync, fork, spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import {
	cpSync,
	existsSync,
	globSync,
	linkSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	rmSync,
	statSync,
	utimesSync,
	writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { freemem, loadavg } from 'node:os'
import { basename, dirname, matchesGlob, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { crc32, deflateSync } from 'node:zlib'
import {
	arrayOf,
	attempt,
	holds,
	isArray,
	isError,
	isFiniteNumber,
	isFunction,
	isRecord,
	isString,
	parseJSON,
} from '@orkestrel/contract'
import {
	createProcess,
	execute,
	executeSync,
	detach,
	inspectProcess,
	killTree,
} from '@orkestrel/process/server'
import type { MatrixCase, MatrixSubject, StateScenario, TLACase } from '@orkestrel/test'
import {
	buildMatrixSubjects,
	retryUntil,
	waitForCondition,
	waitForEvent,
	requireValue,
} from '@orkestrel/test'
import { createScratch, isRunning, readProgress } from '@orkestrel/test/server'
// The plain Node writer imports this module; consumer readers load source guards only when called.

/** Anchors consumer fixture and tool paths to this checkout rather than a child workspace. */
export const CAPTURE_WORKSPACE_ROOT = fileURLToPath(new URL('../', import.meta.url))

/** Exercises ownership permission codes and host-independent contention on each host contract. */
export const CAPTURE_OWNERSHIP_CASES = (['linux', 'win32'] as const).flatMap((platform) =>
	['EPERM', 'EACCES', 'EBUSY', 'EMFILE'].map((code) => ({ platform, code })),
)

/** Supplies syntax, selection, and path usage refusals to every executable command. */
export const CAPTURE_USAGE_CASES = [
	['nope:x'],
	['pages:mail', '--variant', 'nope'],
	['pages:mail', '--portfolio', 'nope'],
	['pages:mail', '--case', 'no such case'],
	['pages:mail', '--state', 'nope'],
	['pages:mail', '--bogus'],
	['pages:mail', '--config', '../x.ts'],
	['pages:mail', '--config', 'nope.config.ts'],
] as const

/**
 * Bounds the real Vitest and Chromium consumer case under full-suite contention, in milliseconds.
 * Final npm test runs measured 18.33 s and 17.18 s. The required 2.5× budget is 45.825 s;
 * rounding up to a whole minute retains 60 s, with more than 3.27× headroom.
 */
export const CONSUMER_TIMEOUT = 60_000

/** Bounds, in milliseconds, a case that creates a Git workspace and spawns producer children. */
export const FIXTURE_TIMEOUT = 60_000

/** Supplies high-frequency frame features that expose thumbnail aliasing. */
export const THUMBNAIL_FEATURES = Object.freeze(['rule', 'stripe', 'speckle'] as const)

/** Creates deterministic RGB features with independent channel values. */
export function createThumbnailPicture(
	feature: string,
	width: number,
	height: number,
): CapturePicture {
	const sequence = new CaptureThumbnailSequence()
	const pixels = new Uint8Array(width * height * 3)
	for (const y of Array.from({ length: Math.ceil(height) }, (_, index) => index)) {
		for (const x of Array.from({ length: Math.ceil(width) }, (_, index) => index)) {
			const seed = sequence.next().value
			const bright =
				feature === 'rule'
					? x % 97 === 5 || y % 89 === 3
					: feature === 'stripe'
						? x % 128 >= 20 && x % 128 < 28
						: seed / 0x100000000 < 0.12
			const offset = (y * width + x) * 3
			pixels[offset] = bright ? 255 : 20
			pixels[offset + 1] = bright ? 30 : 180
			pixels[offset + 2] = bright ? 110 : 5
		}
	}
	return { width, height, pixels }
}

/** Computes an independent per-block reference, including incomplete edge blocks. */
export function averageThumbnailPicture(
	picture: CapturePicture,
	factor: number,
	limit: number,
): CapturePicture {
	const width = Math.max(1, Math.ceil(picture.width / factor))
	const height = Math.min(Math.max(1, Math.ceil(picture.height / factor)), limit)
	const pixels = Uint8Array.from({ length: width * height * 3 }, (_, index) => {
		const channel = index % 3
		const x = Math.floor(index / 3) % width
		const y = Math.floor(index / (width * 3))
		const columns = Math.min(factor, picture.width - x * factor)
		const rows = Math.min(factor, picture.height - y * factor)
		const rowIndices = Array.from({ length: rows }, (_row, row) => row)
		const columnIndices = Array.from({ length: columns }, (_column, column) => column)
		const sum = rowIndices.reduce(
			(total, row) =>
				columnIndices.reduce(
					(value, column) =>
						value +
						(picture.pixels[
							((y * factor + row) * picture.width + x * factor + column) * 3 + channel
						] ?? 0),
					total,
				),
			0,
		)
		return Math.round(sum / (rows * columns))
	})
	return { width, height, pixels }
}

/** Lists an invocation's run directories, including an absent runs parent. */
export function readCaptureRuns(root: string, requests = COMPOSED_REQUESTS): readonly string[] {
	const directory = resolve(root, requests, 'runs')
	return existsSync(directory) ? readdirSync(directory).toSorted() : []
}

/** Refuses a process proof whose built executable predates any source file. */
export function requireCaptureBuild(root = CAPTURE_WORKSPACE_ROOT): void {
	const file = resolve(root, 'dist/bin/main.js')
	if (
		!existsSync(file) ||
		Array.from(globSync('src/**/*', { cwd: root })).some((name) => {
			// The shared config proof writes and removes a `config-build-*` module here while tests run.
			if (/[\\/]config-build-/.test(name)) return false
			const source = statSync(resolve(root, name))
			return source.isFile() && source.mtimeMs > statSync(file).mtimeMs
		})
	)
		throw new Error('Capture process fixture requires current dist; run npm run build')
}

/** Loads the built server entry a plain Node fixture drives, typed by its source so a type check needs no build. */
export async function importCaptureBuild(): Promise<typeof CaptureBuild> {
	requireCaptureBuild()
	return await import(
		pathToFileURL(resolve(CAPTURE_WORKSPACE_ROOT, 'dist/src/server/index.js')).href
	)
}

/** Stops a recorded fixture process tree and confirms exit, returning false when it was already gone. */
export async function stopCaptureTree(pid: number): Promise<boolean> {
	if (!isRunning(pid)) return false
	const accepted = process.platform === 'win32' ? await killTree(pid, 5_000) : stopCaptureGroup(pid)
	return await waitForCondition('the fixture process tree root exits', () => !isRunning(pid), {
		budget: 5_000,
	}).then(
		() => accepted,
		() => false,
	)
}

/** Waits for a complete JSON status record with numeric process fields and returns that same read. */
export async function waitForCaptureStatus(
	file: string,
	fields: readonly string[],
): Promise<Readonly<Record<string, unknown>>> {
	return await retryUntil(
		`the fixture reports complete status: ${file}`,
		() => {
			const message = parseJSON(readFileSync(file, 'utf8'))
			if (!isRecord(message) || fields.some((field) => typeof message[field] !== 'number'))
				throw new Error(`Incomplete fixture status: ${file}`)
			return message
		},
		() => true,
		{ budget: 20_000 },
	)
}

/** Reads the retained marker that a real owner publishes through production release before exiting. */
export async function leaveCaptureUnconfirmed(
	root: string,
	requests: string,
): Promise<{ readonly owner: number; readonly pid: number; readonly published: boolean }> {
	requireCaptureBuild()
	detach(
		{
			file: process.execPath,
			arguments: [resolve(import.meta.dirname, 'fixtures/capture/Survivor.ts'), root, requests],
		},
		{ workspace: root },
	)
	const status = resolve(root, 'survivor-status.json')
	const message = await waitForCaptureStatus(status, ['owner', 'pid'])
	if (!isRecord(message) || typeof message.pid !== 'number' || typeof message.owner !== 'number')
		throw new Error('Survivor fixture returned no child pid')
	const owner = message.owner
	writeFileSync(resolve(root, 'survivor-exit'), '')
	// The leader reads exited while its other threads still run; the runner's reader waits for every thread.
	await waitForCondition('the survivor owner exits', () => inspectProcess(owner) === false, {
		budget: 20_000,
	})
	return { owner, pid: message.pid, published: message.published === true }
}

/**
 * Leaves a real detached child and its retained ownership protocol artifact after the owner exits.
 *
 * @remarks The fixture's own ready wait has a 20 s budget, so this wait's 30 s budget outlasts it:
 * a fixture that exits before reporting fails with its exit and its standard error, and a fixture
 * that hangs fails with this wait's description.
 * @param root - The workspace root
 * @param requests - The workspace-relative request directory
 * @returns The exited owner's process id and its surviving child's process id
 * @throws Thrown when the fixture exits before it reports its child, or reports no child pid.
 */
export async function leaveCaptureSurvivor(
	root: string,
	requests: string,
): Promise<{ readonly owner: number; readonly pid: number }> {
	requireCaptureBuild()
	const child = fork(
		resolve(import.meta.dirname, 'fixtures/capture/DetachedSurvivor.ts'),
		[root, requests],
		{ detached: true, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] },
	)
	const stderr: string[] = []
	child.stderr?.setEncoding('utf8').on('data', (text: string) => stderr.push(text))
	const exited = new AbortController()
	child.once('close', (code: number | null, signal: NodeJS.Signals | null) =>
		exited.abort(
			new Error(
				`The survivor fixture exited (${String(code ?? signal)}) before reporting its child:\n${stderr.join('')}`,
			),
		),
	)
	try {
		const [message] = await waitForEvent<readonly [unknown]>(
			(receive) => {
				child.once('message', receive)
				return () => child.off('message', receive)
			},
			'the survivor fixture reports its child',
			{ budget: 30_000, signal: exited.signal },
		)
		if (!isRecord(message) || typeof message.pid !== 'number' || child.pid === undefined)
			throw new Error('Survivor fixture returned no child pid')
		const closed = once(child, 'exit', { signal: AbortSignal.timeout(20_000) })
		child.send('exit')
		await closed
		return { owner: child.pid, pid: message.pid }
	} finally {
		if (child.exitCode === null && child.signalCode === null) child.kill()
	}
}

/** Crashes a real claim writer before linking its temporary file and returns its dead pid. */
export async function leaveCaptureTemporary(root: string, requests: string): Promise<number> {
	requireCaptureBuild()
	const child = fork(
		resolve(import.meta.dirname, 'fixtures/capture/Ownership.ts'),
		[root, requests, 'crash'],
		{ windowsHide: true, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] },
	)
	const stderr: string[] = []
	child.stderr?.setEncoding('utf8').on('data', (text: string) => stderr.push(text))
	try {
		const [code, signal] = await once(child, 'close', { signal: AbortSignal.timeout(20_000) })
		if (code !== 7 || child.pid === undefined)
			throw new Error(
				`Claim writer exited (${String(code ?? signal)}) instead of crashing before linking:\n${stderr.join('')}`,
			)
		return child.pid
	} finally {
		if (child.exitCode === null && child.signalCode === null) child.kill()
	}
}

/** Races real children while each winner samples active ownership, releases, and exits. */
export async function runCaptureOwnershipRace(
	root: string,
	requests: string,
): Promise<readonly unknown[]> {
	requireCaptureBuild()
	const children = Array.from({ length: 12 }, () =>
		fork(resolve(import.meta.dirname, 'fixtures/capture/Ownership.ts'), [root, requests], {
			windowsHide: true,
			stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
		}),
	)
	try {
		await Promise.all(
			children.map(async (child) => {
				const [ready] = await once(child, 'message', { signal: AbortSignal.timeout(20_000) })
				if (ready !== 'ready') throw new Error('Ownership child did not reach its ready barrier')
			}),
		)
		return await Promise.all(
			children.map(async (child) => {
				const result = once(child, 'message', { signal: AbortSignal.timeout(20_000) })
				child.send('claim')
				const [message] = await result
				return message
			}),
		)
	} finally {
		await Promise.all(
			children.map(async (child) => {
				if (child.exitCode !== null || child.signalCode !== null) return
				const closed = once(child, 'exit', { signal: AbortSignal.timeout(20_000) })
				child.kill()
				await closed
			}),
		)
	}
}

/** Lists the published request files held in one workspace request directory. */
export function readCaptureHeld(root: string, requests = COMPOSED_REQUESTS): readonly string[] {
	return !existsSync(resolve(root, requests))
		? []
		: readdirSync(resolve(root, requests)).filter(
				(name) =>
					name.startsWith('selection') ||
					name === '.capture-owner' ||
					name.startsWith('.capture-owner.'),
			)
}

/** Counts the children whose process ids the invocation announced. */
export function countCaptureChildren(stdout: string): number {
	return stdout.match(/^pid=\d+$/gmu)?.length ?? 0
}

/** Lists the producer faults a fixture child can inject, one per refusal the engine owns. */
export const FIXTURE_FAULTS = Object.freeze([
	'missing-record',
	'invalid-record',
	'identity',
	'observations',
	'projection',
	'declarations',
	'duration',
	'stale-record',
	'stale-image',
	'failed-child',
	'own-during',
	'shared-add-during',
	'test-during',
	'outside',
	'path',
	'signal',
	'complete',
	'reference',
	'artifact',
] as const)

/** Lists the authored declaration populations a fixture child can write. */
export const FIXTURE_POPULATIONS = Object.freeze([
	'changed',
	'partial',
	'files',
	'nested',
	'crowded',
] as const)

/** Lists the defective journey artifacts a fixture child can write. */
export const FIXTURE_JOURNALS = Object.freeze(['blind', 'foreign'] as const)

/** Lists where a failing case sits in a stage's reporter: an ownerless case first or last, or an owner-bearing one. */
export const FIXTURE_FAILURES = Object.freeze([
	'ownerless-before',
	'ownerless-after',
	'owned',
] as const)

/** Selects one deliberately invalid external protocol reading or real filesystem mutation. */
export type FixtureFault = (typeof FIXTURE_FAULTS)[number]

/** Selects the failing case a stage child reports. */
export type FixtureFailure = (typeof FIXTURE_FAILURES)[number]

/** Selects an authored declaration population with changed, partial, Files, or nested owners. */
export type FixturePopulation = (typeof FIXTURE_POPULATIONS)[number]

/** Selects a defective journey artifact: one without page trees, or one naming another run. */
export type FixtureJournal = (typeof FIXTURE_JOURNALS)[number]

/** Supplies inert declarations and output locations to the real external writer child. */
export interface FixtureWrite {
	readonly ending?: '\n' | '\r\n'
	readonly picture?: FixturePicture
	readonly population?: FixturePopulation
	readonly journal?: FixtureJournal
	readonly request?: CaptureRequest
	readonly variants: readonly string[]
	readonly report: string
	readonly records: Readonly<Record<string, string>>
	readonly capture: boolean
	readonly fault?: FixtureFault
	readonly failure?: FixtureFailure
	readonly filtered?: boolean
	readonly duplicate?: boolean
	readonly vue?: boolean
}

/** Selects a scratch stage while retaining the normal transaction and child boundary. */
export interface FixtureStage {
	readonly ending?: '\n' | '\r\n'
	readonly picture?: FixturePicture
	readonly population?: FixturePopulation
	readonly journal?: FixtureJournal
	readonly command?: 'journey' | 'capture'
	readonly selector?: string
	readonly variants?: readonly string[]
	readonly case?: string
	readonly state?: string
	readonly fault?: FixtureFault
	readonly signal?: AbortSignal
}

/** Selects complete producer receipts for an isolated registry refresh. */
export interface FixtureSeed {
	readonly population?: FixturePopulation
	readonly variants?: readonly string[]
	readonly duplicate?: boolean
	readonly vue?: boolean
}

/** Pairs an exact read refusal with its discriminating engine diagnostic. */
export interface FixtureReadRefusal {
	readonly selection: CaptureReadOptions
	readonly reason: string
}

/** Supplies the bounded host input patterns every fixture project shares. */
export const INPUTS = Object.freeze([
	'src/**',
	'behavior/**',
	'fixture with spaces.config.ts',
] as const)

/** Supplies the producing variants of the fixture wrapper, in an order unlike any real host's. */
export const VARIANTS = Object.freeze(['light-1280', 'dark-1280', 'light-390', 'dark-390'] as const)

/** Names the fixture case that declares the mail screen and reader states. */
export const MAIL = 'fixture journeys mail body'

/** Names the fixture case whose title carries quotes, parentheses, and a plus sign. */
export const QUOTED = 'fixture journeys retains \'mail\' (reader) + "quotes"'

/** Names the fixture case that declares the board screen state. */
export const BOARD = 'fixture journeys board'

/** Names the fixture case whose state lands in the auxiliary focused portfolio. */
export const FILES = 'fixture journeys files'

/** Names the fixture case that declares no state and only proves behavior. */
export const BEHAVIOR = 'fixture journeys behavior'

/** Supplies the fixture's authorized physical portfolio roots. */
export const PORTFOLIOS = Object.freeze([
	Object.freeze({ portfolio: 'states', directory: 'tmp/captures/states', scoped: true }),
	Object.freeze({
		portfolio: 'files-focused',
		directory: 'tmp/captures/files-focused',
		scoped: false,
	}),
] as const)

/** Names the physical frame of the mail screen state for the light phone variant. */
export const MAIL_IMAGE = 'tmp/captures/states/pages/mail-screen--light-390.png'

/** Holds the one valid image, a single pixel, that every fixture frame reuses. */
export const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
	'base64',
)

/** Supplies product input edits that retain distinct pixel stale classifications. */
export const PRODUCT_INPUTS = Object.freeze(['src/mail/view.ts', 'src/shared/theme.ts'] as const)

/** Supplies the two declaration populations refused at publication and read time. */
export const COLLECTION_POPULATIONS = Object.freeze(['changed', 'partial'] as const)

/** Supplies the collection receipt members whose exact bytes are bound. */
export const COLLECTION_MEMBERS = Object.freeze(['run', 'report'] as const)

/** Supplies the stale-classification edits and the status each one produces. */
export const STALE_CHANGES = Object.freeze([
	{ change: 'missing', status: 'missing' },
	{ change: 'unstamped', status: 'unstamped' },
	{ change: 'own-bytes', status: 'stale' },
	{ change: 'own-add', status: 'stale' },
	{ change: 'own-remove', status: 'stale' },
	{ change: 'shared-bytes', status: 'drifted' },
	{ change: 'shared-add', status: 'drifted' },
	{ change: 'shared-remove', status: 'drifted' },
	{ change: 'image-bytes', status: 'unstamped' },
	{ change: 'image-time', status: 'unstamped' },
	{ change: 'obsolete-owner', status: 'orphan' },
] as const)

const STALE_APPLIERS: Readonly<
	Record<(typeof STALE_CHANGES)[number]['change'], (fixture: IntegrityFixture) => void>
> = Object.freeze({
	missing: (fixture) => rmSync(resolve(fixture.root, MAIL_IMAGE)),
	'image-bytes': (fixture) =>
		fixture.write(MAIL_IMAGE, Buffer.concat([PNG, Buffer.from('changed')])),
	'image-time': (fixture) =>
		utimesSync(resolve(fixture.root, MAIL_IMAGE), new Date(), new Date(Date.now() + 2000)),
	'own-bytes': (fixture) => fixture.write('src/mail/view.ts', '// own drift\n'),
	'own-add': (fixture) => fixture.write('src/mail/new.ts', '// own added\n'),
	'own-remove': (fixture) => rmSync(resolve(fixture.root, 'src/mail/view.ts')),
	'shared-bytes': (fixture) => fixture.write('src/shared/theme.ts', '// shared drift\n'),
	'shared-add': (fixture) => fixture.write('src/shared/new.ts', '// shared added\n'),
	'shared-remove': (fixture) => rmSync(resolve(fixture.root, 'src/shared/theme.ts')),
	unstamped: (fixture) => {
		const manifest = fixture.modules.server.readCaptureManifest(
			readCaptureFixtureJSON(fixture, fixture.options.manifest),
			fixture.options.manifest,
		)
		fixture.write(
			fixture.options.manifest,
			JSON.stringify(
				fixture.modules.server.buildCaptureManifestDocument({
					...manifest,
					entries: Object.fromEntries(
						Object.entries(manifest.entries).filter(
							([key]) => key !== 'pages/mail-screen--light-390.png',
						),
					),
				}),
			),
		)
	},
	'obsolete-owner': (fixture) => {
		const manifest = fixture.modules.server.readCaptureManifest(
			readCaptureFixtureJSON(fixture, fixture.options.manifest),
			fixture.options.manifest,
		)
		fixture.write(
			fixture.options.manifest,
			JSON.stringify(
				fixture.modules.server.buildCaptureManifestDocument({
					...manifest,
					entries: Object.fromEntries(
						Object.entries(manifest.entries).map(([key, entry]) =>
							key !== 'pages/mail-screen--light-390.png'
								? [key, entry]
								: [key, { ...entry, part: 'obsolete' }],
						),
					),
				}),
			),
		)
	},
})

/** Applies one stale-classification mutation from `STALE_CHANGES` to a fixture workspace. */
export function applyStaleChange(
	fixture: IntegrityFixture,
	change: (typeof STALE_CHANGES)[number]['change'],
): void {
	STALE_APPLIERS[change](fixture)
}

/** Pairs each producer fault with the refusal text the engine must raise for it. */
export const FIXTURE_FAULT_MESSAGES: Readonly<Record<FixtureFault, string>> = Object.freeze({
	'missing-record': 'Missing or stale execution output: tmp/captures/states/runs/',
	'invalid-record': 'Invalid JSON document: tmp/captures/states/runs/',
	identity: 'Run identity differs from its request',
	observations: 'Run observations differ from full passed declarations',
	projection: 'Emitted entries differ from exact requested projection',
	declarations: 'Run declarations differ from full reporter declarations',
	duration: `Emitted duration differs from its producing case: ${MAIL}`,
	'stale-record': 'Missing or stale execution output: tmp/captures/states/runs/',
	'stale-image':
		'Missing or stale execution output: tmp/captures/states/pages/mail-screen--light-390.png',
	'failed-child': 'Capture stage child did not exit successfully',
	'own-during':
		'Attributed inputs or membership changed during execution: tmp/captures/states/pages/mail-screen--light-390.png',
	'shared-add-during':
		'Attribution outside the predeclared host population: tmp/captures/states/pages/mail-screen--light-390.png',
	'test-during':
		'Attributed inputs or membership changed during execution: tmp/captures/states/pages/mail-screen--light-390.png',
	outside: 'Collected registry declarations changed; run the explicit complete-registry refresh',
	path: 'Invalid or mismatched final record: tmp/captures/states/runs/',
	signal: 'Capture stage child did not exit successfully',
	complete: 'Run completeness differs from eligible results',
	reference: 'Reference completeness differs from declaring section results',
	artifact: 'Journey artifact differs from its record: tmp/journey/runs/',
})

/** Pairs each unchanged invalid read selection with its exact refusal reason. */
export const READ_REFUSALS: readonly FixtureReadRefusal[] = Object.freeze([
	{
		selection: { selector: 'pages:absent', variants: ['light-390'] },
		reason: 'selector: received',
	},
	{ selection: { selector: 'pages:mail', variants: [] }, reason: 'Invalid capture selection' },
	{
		selection: { selector: 'pages:mail', variants: ['absent'] },
		reason: 'Unknown or unattested selected variant',
	},
	{
		selection: { selector: 'pages:mail', variants: ['light-390'], state: 'board-screen' },
		reason: 'Empty selection',
	},
	{
		selection: { selector: 'pages:mail', variants: ['light-390'], case: BOARD },
		reason: 'Empty selection',
	},
	{
		selection: { selector: 'pages:mail', variants: ['light-390'], portfolio: 'files-focused' },
		reason: 'selector: received',
	},
	{ selection: { selector: 'vue', portfolio: 'vue' }, reason: 'selector: received' },
])

/** Pairs published inputs with their SHA-256 digests, from a source other than the code under test. */
export const HASH_VECTORS = Object.freeze([
	{ text: '', digest: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' },
	{ text: 'abc', digest: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' },
] as const)

/** Holds scanlines that use the Sub, Up, Average, and Paeth filters and the pixels they reconstruct. */
export const FILTERED_PICTURE = Object.freeze({
	width: 2,
	height: 4,
	rows: [
		[1, 10, 20, 30, 1, 2, 3],
		[2, 1, 1, 1, 1, 1, 1],
		[3, 0, 0, 0, 0, 0, 0],
		[4, 1, 2, 3, 4, 5, 6],
	],
	pixels: [
		10, 20, 30, 11, 22, 33, 11, 21, 31, 12, 23, 34, 5, 10, 15, 8, 16, 24, 6, 12, 18, 12, 21, 30,
	],
} as const)

/** Holds RGBA scanlines whose alpha channel the reader drops, and the RGB pixels it keeps. */
export const ALPHA_PICTURE = Object.freeze({
	width: 1,
	height: 2,
	rows: [
		[0, 10, 20, 30, 255],
		[0, 40, 50, 60, 128],
	],
	pixels: [10, 20, 30, 40, 50, 60],
} as const)

/**
 * Checks the private child fixture transport before it writes any output.
 *
 * @param value - The decoded fixture request
 * @returns True if the transport is complete; false otherwise
 */
export function isFixtureWrite(value: unknown): value is FixtureWrite {
	return holds(
		() =>
			isRecord(value) &&
			(value.request === undefined || isFixtureRequest(value.request)) &&
			arrayOf(isString)(value.variants) &&
			isString(value.report) &&
			isRecord(value.records) &&
			Object.values(value.records).every(isString) &&
			typeof value.capture === 'boolean' &&
			(value.picture === undefined || isFixturePicture(value.picture)) &&
			(value.population === undefined ||
				FIXTURE_POPULATIONS.some((name) => name === value.population)) &&
			(value.journal === undefined || FIXTURE_JOURNALS.some((name) => name === value.journal)) &&
			(value.ending === undefined || READER_ENDINGS.some((ending) => ending === value.ending)) &&
			(value.vue === undefined || typeof value.vue === 'boolean') &&
			(value.duplicate === undefined || typeof value.duplicate === 'boolean') &&
			(value.fault === undefined || FIXTURE_FAULTS.some((name) => name === value.fault)) &&
			(value.failure === undefined || FIXTURE_FAILURES.some((name) => name === value.failure)) &&
			(value.filtered === undefined || typeof value.filtered === 'boolean'),
	)
}

/**
 * Checks the request the private transport carries without importing the source under test.
 *
 * @param value - The decoded request
 * @returns True if the request carries every field the writer reads; false otherwise
 */
export function isFixtureRequest(value: unknown): value is CaptureRequest {
	return holds(
		() =>
			isRecord(value) &&
			value.version === 2 &&
			isString(value.id) &&
			isString(value.stage) &&
			typeof value.pid === 'number' &&
			isString(value.config) &&
			(value.command === 'journey' || value.command === 'capture') &&
			isString(value.selector) &&
			(value.case === undefined || isString(value.case)) &&
			(value.state === undefined || isString(value.state)) &&
			arrayOf(isString)(value.variants) &&
			arrayOf(isString)(value.args),
	)
}

/**
 * Supplies full fixture declarations, including behavior-only and inapplicable cases.
 *
 * @param variant - The producing variant
 * @param vue - If `true`, supplies the separate Vue population; if `false`, supplies browser owners
 * @returns The authored external case population
 */
export function fixtureDeclarations(variant: string, vue = false): readonly CaptureDeclaration[] {
	if (vue)
		return [
			{
				case: 'vue fixture home',
				owner: 'vue:home',
				variant,
				eligible: true,
				states: ['vue-home'],
			},
		]
	return [
		{
			case: MAIL,
			owner: 'pages:mail',
			variant,
			eligible: true,
			states: ['mail-screen', 'mail-reader'],
		},
		{ case: QUOTED, owner: 'pages:mail', variant, eligible: true, states: ['mail-quotes'] },
		{ case: BOARD, owner: 'examples:board', variant, eligible: true, states: ['board-screen'] },
		{
			case: FILES,
			owner: 'examples:files',
			variant,
			eligible: ['light-390', 'dark-1280'].includes(variant),
			states: ['files-reading'],
		},
		{
			case: BEHAVIOR,
			owner: 'pages:mail',
			variant,
			eligible: true,
			states: [],
		},
	]
}

/**
 * Supplies the fixture's physical mapping, independently of the engine's key and path helpers.
 *
 * @param declarations - The complete authored case population
 * @returns The eligible output population with explicit own, shared, and test attribution
 * @throws Thrown when a declaration owner is not a scope and part pair.
 */
export function fixtureDestinations(
	declarations: readonly CaptureDeclaration[],
): readonly CaptureDestination[] {
	return declarations
		.filter((entry) => entry.eligible)
		.flatMap((entry) =>
			entry.states.map((state) => {
				const [scope, part, section] = entry.owner.split(':')
				if (scope === undefined || part === undefined) throw new Error('Invalid fixture owner')
				const focused = entry.case === FILES && state === 'files-reading'
				const vue = scope === 'vue'
				const variant = focused ? `${entry.variant.split('-')[0]}-320` : entry.variant
				return {
					portfolio: vue ? 'vue' : focused ? 'files-focused' : 'states',
					state,
					scope,
					part,
					...(section === undefined ? {} : { section }),
					variant,
					project: `${vue ? 'vue' : 'journey'}:${entry.variant}`,
					case: entry.case,
					file: vue
						? `tmp/captures/vue/${state}--${variant}.png`
						: focused
							? `tmp/captures/files-focused/${state}--${variant}.png`
							: `tmp/captures/states/${scope}/${state}--${variant}.png`,
					sources: {
						own: [scope === 'pages' ? 'src/mail/**' : 'src/board/**'],
						shared: ['src/shared/**'],
						tests: ['behavior/**', 'fixture with spaces.config.ts'],
					},
				}
			}),
		)
}

/** Holds one reporter assertion the stage child writes. */
export interface FixtureAssertion {
	readonly fullName: string
	readonly title: string
	readonly ancestorTitles: readonly string[]
	readonly status: string
	readonly duration: number
	readonly meta: Readonly<Record<string, unknown>>
}

/**
 * Places the failing case a stage child reports among one file's assertions.
 *
 * @param assertions - The file's owner-bearing assertions
 * @param failure - Where the failing case sits
 * @param filtered - Whether the child received a tag filter, which keeps an ownerless case from running
 * @returns The assertions with an ownerless case first or last, or the first owned case failed
 */
export function placeFixtureFailure(
	assertions: readonly FixtureAssertion[],
	failure: FixtureFailure,
	filtered: boolean,
): readonly FixtureAssertion[] {
	if (failure === 'owned')
		return assertions.map((assertion, index) =>
			index === 0 ? { ...assertion, status: 'failed' } : assertion,
		)
	const ownerless: FixtureAssertion = {
		fullName: 'ownerless fixture case',
		title: 'ownerless fixture case',
		ancestorTitles: [],
		status: filtered ? 'skipped' : 'failed',
		duration: 1,
		meta: {},
	}
	return failure === 'ownerless-before' ? [ownerless, ...assertions] : [...assertions, ownerless]
}

/**
 * Writes a real external reporter, final records, and PNG bytes from inert fixture data.
 *
 * @param input - The requested external outputs and optional negative control
 * @remarks It implements only the producer protocol; the engine owns validation and publication.
 */
export function writeFixtureOutputs(input: FixtureWrite): void {
	const start = Date.now()
	const staged = input.variants.map((variant) => {
		const authored = fixtureDeclarations(variant, input.vue)
		const declarations =
			input.population === 'nested'
				? authored.map((entry) =>
						entry.case === MAIL ? { ...entry, owner: 'pages:mail:inbox' } : entry,
					)
				: input.population === 'partial'
					? authored.slice(1)
					: input.population === 'changed'
						? authored.map((entry) =>
								entry.case === MAIL ? { ...entry, states: [...entry.states, 'mail-extra'] } : entry,
							)
						: input.population === 'files'
							? authored.map((entry) =>
									entry.case === FILES
										? { ...entry, states: [...entry.states, 'files-empty'] }
										: entry,
								)
							: input.population === 'crowded'
								? authored.map((entry) =>
										entry.case === MAIL
											? { ...entry, states: [...entry.states, 'mail-draft', 'mail-sent'] }
											: entry,
									)
								: authored
		const full = input.duplicate
			? [
					...declarations,
					{
						...declarations[0],
						case: 'duplicate fixture case',
						owner: 'pages:mail',
						variant,
						eligible: true,
						states: ['mail-screen'],
					},
				]
			: declarations
		if (
			typeof input.picture === 'object' &&
			Object.keys(input.picture).some(
				(state) => !full.some((entry) => entry.states.includes(state)),
			)
		)
			throw new Error('Fixture geometry names an undeclared state')
		const registry = fixtureDestinations(full)
		const request = input.request
		const passed = full.filter(
			(entry) =>
				entry.eligible &&
				(request === undefined ||
					((request.selector === 'all' ||
						entry.owner === request.selector ||
						entry.owner.startsWith(`${request.selector}:`)) &&
						(request.case === undefined || request.case === entry.case) &&
						(request.command === 'journey' || entry.states.length > 0))),
		)
		const emitted = input.capture
			? registry
					.filter(
						(entry) =>
							passed.some((test) => test.case === entry.case) &&
							(request?.state === undefined || request.state === entry.state),
					)
					.map((entry) => ({ ...entry, duration: 1 }))
			: []
		if (input.fault !== 'stale-image')
			for (const entry of emitted) {
				mkdirSync(dirname(resolve(entry.file)), { recursive: true })
				const geometry =
					typeof input.picture === 'object'
						? (input.picture[entry.state] ?? FIXTURE_GEOMETRY)
						: FIXTURE_GEOMETRY
				writeFileSync(
					entry.file,
					input.picture === undefined || input.picture === false
						? PNG
						: encodeFixturePicture(geometry, entry.state, entry.variant),
				)
			}
		const record = input.records[variant]
		if (record === undefined) throw new Error('Missing fixture record path')
		const complete = full.filter((entry) => entry.eligible).length === passed.length
		// A capture runs only the cases that place states, so its header reads complete once every such case ran.
		const covered =
			request?.command === 'capture'
				? full.filter((entry) => entry.eligible && entry.states.length > 0).length === passed.length
				: complete
		// The artifact mirrors the final case's coverage header and record binding, in one file per
		// invocation beside the per-variant copy a later run replaces.
		const invocation =
			request === undefined ? basename(dirname(record)) : `${request.id}/${request.stage}`
		const artifact = `tmp/journey/runs/${invocation}/${variant}.txt`
		const copy = `tmp/journey/${variant}${complete ? '' : '-scoped'}.txt`
		const journal = [
			`# ${variant}`,
			`coverage=${covered ? 'complete' : request?.case === undefined ? 'scoped' : 'case-scoped'}`,
			`record=${input.journal === 'foreign' ? `${record}.foreign` : record}`,
			...(input.journal === 'foreign' ? [] : passed.map((entry) => `case-ran=${entry.case}`)),
			'',
		].join(input.ending ?? '\n')
		for (const file of [artifact, copy]) {
			mkdirSync(dirname(resolve(file)), { recursive: true })
			writeFileSync(file, journal)
		}
		const run: CaptureRun = {
			version: 2,
			...(request === undefined
				? {}
				: {
						request,
						identity: {
							id: request.id,
							stage: request.stage,
							pid: request.pid,
							config: request.config,
						},
					}),
			variant,
			time: new Date().toISOString(),
			complete,
			reference: false,
			artifact: {
				file: artifact,
				digest: createHash('sha256').update(journal).digest('hex'),
			},
			declarations: full,
			registry,
			passed: passed.map((entry) => entry.case),
			observed: passed.flatMap((entry) => entry.states),
			entries: emitted,
		}
		const mutated =
			input.fault === 'identity'
				? { ...run, identity: { ...run.identity, id: 'foreign' } }
				: input.fault === 'observations'
					? { ...run, observed: run.observed.slice(1) }
					: input.fault === 'projection'
						? { ...run, entries: run.entries.slice(1) }
						: input.fault === 'declarations'
							? { ...run, declarations: run.declarations.slice(1) }
							: input.fault === 'duration'
								? { ...run, entries: run.entries.map((entry) => ({ ...entry, duration: 2 })) }
								: input.fault === 'stale-record'
									? { ...run, time: new Date(0).toISOString() }
									: input.fault === 'outside'
										? {
												...run,
												registry: run.registry.map((entry) => ({
													...entry,
													sources: { ...entry.sources, own: ['outside.ts'] },
												})),
												entries: run.entries.map((entry) => ({
													...entry,
													sources: { ...entry.sources, own: ['outside.ts'] },
												})),
											}
										: input.fault === 'path'
											? {
													...run,
													entries: run.entries.map((entry) => ({
														...entry,
														file: '../escape.png',
													})),
												}
											: input.fault === 'complete'
												? { ...run, complete: !run.complete }
												: input.fault === 'reference'
													? { ...run, reference: !run.reference }
													: input.fault === 'artifact'
														? {
																...run,
																artifact: {
																	file: artifact,
																	digest: createHash('sha256')
																		.update(`${journal}another run\n`)
																		.digest('hex'),
																},
															}
														: run
		if (input.fault !== 'missing-record' || variant !== input.variants.at(-1)) {
			mkdirSync(dirname(resolve(record)), { recursive: true })
			writeFileSync(record, input.fault === 'invalid-record' ? '{' : JSON.stringify(mutated))
			if (input.fault === 'stale-record') utimesSync(record, new Date(0), new Date(0))
		}
		return {
			name: `fixture-${variant}.test.ts`,
			status: 'passed',
			startTime: start,
			endTime: Date.now(),
			assertionResults: full.map((entry) => ({
				fullName: entry.case,
				title: entry.case,
				ancestorTitles: [],
				status: passed.some((test) => test.case === entry.case) ? 'passed' : 'pending',
				duration: 1,
				meta: { owner: entry.owner, variant, eligible: entry.eligible, states: entry.states },
			})),
		}
	})
	const failing =
		input.failure !== undefined && (input.failure === 'owned' || input.filtered !== true)
	const reports = staged.map((report, index) =>
		index === 0 && input.failure !== undefined
			? {
					...report,
					assertionResults: placeFixtureFailure(
						report.assertionResults,
						input.failure,
						input.filtered === true,
					),
				}
			: report,
	)
	if (input.fault === 'own-during') writeFileSync('src/mail/view.ts', randomUUID())
	if (input.fault === 'shared-add-during') writeFileSync('src/shared/new.ts', randomUUID())
	if (input.fault === 'test-during') writeFileSync('behavior/journeys.ts', randomUUID())
	mkdirSync(dirname(resolve(input.report)), { recursive: true })
	writeFileSync(
		input.report,
		JSON.stringify({
			success: !failing,
			numFailedTests: failing ? 1 : 0,
			numFailedTestSuites: 0,
			startTime: start,
			testResults: reports,
		}),
	)
	if (input.fault === 'failed-child') process.exitCode = 7
	if (failing) process.exitCode = 1
	if (input.fault === 'signal') process.kill(process.pid, 'SIGTERM')
}

/**
 * Reads exact inherited manifest bytes for failure and journey comparisons.
 *
 * @param root - The scratch workspace
 * @returns The exact text, or `undefined` before the first capture
 */
export function readFixtureManifest(root: string): string | undefined {
	try {
		return readFileSync(resolve(root, 'tmp/captures/states/manifest.json'), 'utf8')
	} catch (error) {
		if (isError(error) && 'code' in error && error.code === 'ENOENT') return undefined
		throw error
	}
}

/**
 * Rewrites a workspace's registry and lookup journal in the version-1 shape capture 0.0.9 wrote.
 *
 * @remarks
 * Version 1 declares version 1 on the registry, on each receipt, and on the journal, and names the
 * journal's table `inputs`. The registry keeps the digest the refresh wrote: a reader refuses its
 * version before it reads that digest.
 *
 * @param root - The workspace root
 * @param directory - The workspace-relative evidence directory that holds both documents
 * @throws Thrown when either document is missing or is no record.
 */
export function downgradeCaptureFixture(root: string, directory: string): void {
	const registryFile = resolve(root, directory, 'registry.json')
	const journalFile = resolve(root, directory, 'lookups.json')
	const registry: unknown = parseJSON(readFileSync(registryFile, 'utf8'))
	const journal: unknown = parseJSON(readFileSync(journalFile, 'utf8'))
	if (!isRecord(registry) || !isArray(registry.receipts) || !isRecord(journal))
		throw new Error('The workspace holds no registry and lookup journal to downgrade')
	const { populations, ...rest } = journal
	writeFileSync(
		registryFile,
		JSON.stringify({
			...registry,
			version: 1,
			receipts: registry.receipts.map((receipt) =>
				isRecord(receipt) ? { ...receipt, version: 1 } : receipt,
			),
		}),
	)
	writeFileSync(journalFile, JSON.stringify({ ...rest, version: 1, inputs: populations }))
}

/** Names the request directory, relative to the workspace, that the non-Veneer consumer declares. */
export const RUNNER_REQUESTS = 'var/requests'

/** Holds the final case's full name, which carries regular-expression punctuation. */
export const RUNNER_FINAL = 'closes [all] (states) + writes a.b*'

/** Lists the commands that start a Vitest process, in the order the runner proofs cover them. */
export const RUNNER_COMMANDS = Object.freeze(['journey', 'capture'] as const)

/** Describes one command-line refusal the runner makes before it spawns an execution child. */
export interface RunnerRefusal {
	readonly title: string
	readonly args: readonly string[]
	readonly message: string
}

/** Lists the command-line refusals both Vitest commands make, each read through exit 64. */
export const RUNNER_REFUSALS: readonly RunnerRefusal[] = Object.freeze([
	{ title: 'bare invocation', args: [], message: 'Selectors:' },
	{ title: 'unknown scope', args: ['missing'], message: 'Unknown scope: "missing"' },
	{ title: 'unknown owner', args: ['pages:missing'], message: 'Unknown owner: "missing"' },
	{ title: 'unknown deep owner', args: ['pages:mail:deep'], message: 'Unknown owner: "deep"' },
	{
		title: 'unknown variant',
		args: ['pages:mail', '--variant', 'missing'],
		message: '--variant: received "missing"',
	},
	{
		title: 'repeated variant',
		args: ['pages:mail', '--variant', 'light-390', '--variant', 'light-390'],
		message: 'Repeated variant',
	},
	{
		title: 'invalid variant identity',
		args: ['pages:mail', '--variant', 'light 390'],
		message: 'Invalid variant identity',
	},
	{
		title: 'unsupported flag',
		args: ['pages:mail', '--output', 'sheets'],
		message: "Unknown option '--output'",
	},
	{
		title: 'missing option value',
		args: ['pages:mail', '--variant'],
		message: "Option '--variant <value>' argument missing",
	},
	{
		title: 'repeated option',
		args: ['pages:mail', '--case', 'a', '--case', 'b'],
		message: 'Repeated option: --case',
	},
	{
		title: 'second selector',
		args: ['pages:mail', 'examples'],
		message: 'Expected exactly one selector',
	},
	{ title: 'blank case', args: ['pages:mail', '--case', ' '], message: 'Empty case name' },
	{
		title: 'portfolio flag',
		args: ['pages:mail', '--portfolio', 'vue'],
		message: "Unknown option '--portfolio'",
	},
])

/**
 * Reports whether this host can deliver a signal that a process group receives.
 *
 * @remarks
 * Windows has no signal a process group can receive: `process.kill(pid, 'SIGINT')` ends the target
 * without running its handler (portability § Processes), so the external-signal reading needs a
 * POSIX host and is recorded as a limit elsewhere.
 */
export const SUPPORTS_GROUP_SIGNAL = process.platform !== 'win32'

/** Names the wrapper path every wire request fixture records. */
export const WIRE_CONFIG = 'configs/bench.config.ts'

/** Lists the owner paths the wire request fixtures' wrapper declares. */
export const WIRE_OWNERS = Object.freeze(['app:mail', 'app:board', 'tools:search'] as const)

/** Lists the variant names the wire request fixtures' wrapper declares. */
export const WIRE_VARIANTS = Object.freeze(['wide', 'compact', 'phone'] as const)

/** Lists request file bytes that are not a record, each of which a wrapper refuses and names. */
export const WIRE_BYTES = Object.freeze(['{"pid":', 'null', '[]', '42', '"text"'] as const)

/**
 * Creates the plain record a runner writes for its child, with fields replaced by a patch.
 *
 * @param ppid - The runner process id the request names
 * @param argv - The exact child arguments the request records
 * @param patch - Fields that replace or add to the defaults; an `undefined` value omits the field
 * @returns A request record that passes every check for a capture of `app:mail`
 */
export function createWireRequest(
	ppid: number,
	argv: readonly string[],
	patch: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
	return Object.fromEntries(
		Object.entries({
			version: 2,
			id: 'wire-1',
			stage: 'narrow',
			config: WIRE_CONFIG,
			pid: ppid,
			command: 'capture',
			selector: 'app:mail',
			variants: ['compact'],
			args: argv,
			...patch,
		}).filter(([, value]) => value !== undefined),
	)
}

/**
 * Creates the options a wrapper passes to read its parent's request, for the wire fixtures' wrapper.
 *
 * @param directory - The absolute directory that holds request files
 * @param ppid - The parent process id
 * @param argv - The process arguments the request must record
 * @returns Options naming the wire fixtures' owners, variants, and wrapper path
 */
export function createWireOptions(
	directory: string,
	ppid: number,
	argv: readonly string[],
): CaptureRequestOptions {
	return {
		ppid,
		argv,
		directory,
		config: WIRE_CONFIG,
		owners: [...WIRE_OWNERS],
		variants: [...WIRE_VARIANTS],
	}
}

/** Describes one field patch that a wrapper refuses in an otherwise valid request. */
export interface WireRefusal {
	readonly title: string
	readonly patch: Readonly<Record<string, unknown>>
	readonly message: string
}

/** Lists the field patches a wrapper refuses, each with the refusal it names. */
export const WIRE_REFUSALS: readonly WireRefusal[] = Object.freeze([
	{ title: 'a different version', patch: { version: 1 }, message: 'invalid version' },
	{ title: 'a missing version', patch: { version: undefined }, message: 'invalid version' },
	{
		title: 'an identity with a separator',
		patch: { id: '../request' },
		message: 'invalid identity',
	},
	{ title: 'a reserved device identity', patch: { id: 'CON' }, message: 'invalid identity' },
	{ title: 'an empty stage', patch: { stage: '' }, message: 'invalid identity' },
	{ title: 'a numeric stage', patch: { stage: 4 }, message: 'invalid identity' },
	{
		title: 'another wrapper',
		patch: { config: 'configs/other.config.ts' },
		message: 'invalid config',
	},
	{ title: 'an empty state', patch: { state: '' }, message: 'invalid state' },
	{ title: 'a numeric state', patch: { state: 42 }, message: 'invalid state' },
	{
		title: 'a state on a journey',
		patch: { command: 'journey', state: 'inbox' },
		message: 'invalid state',
	},
	{
		title: 'an unknown command',
		patch: { command: 'stale' },
		message: 'invalid command, selector, variants, or case',
	},
	{
		title: 'a selector no owner carries',
		patch: { selector: 'app:missing' },
		message: 'invalid command, selector, variants, or case',
	},
	{
		title: 'a selector that only shares a prefix',
		patch: { selector: 'app:mai' },
		message: 'invalid command, selector, variants, or case',
	},
	{
		title: 'a blank selector',
		patch: { selector: ' ' },
		message: 'invalid command, selector, variants, or case',
	},
	{
		title: 'an undeclared variant',
		patch: { variants: ['missing'] },
		message: 'invalid command, selector, variants, or case',
	},
	{
		title: 'no variant',
		patch: { variants: [] },
		message: 'invalid command, selector, variants, or case',
	},
	{
		title: 'a repeated variant',
		patch: { variants: ['wide', 'wide'] },
		message: 'invalid command, selector, variants, or case',
	},
	{
		title: 'a numeric case',
		patch: { case: 42 },
		message: 'invalid command, selector, variants, or case',
	},
	{
		title: 'a blank case',
		patch: { case: ' ' },
		message: 'invalid command, selector, variants, or case',
	},
])

/**
 * Creates a Vitest project `test` configuration for a non-Veneer wrapper, with fields replaced.
 *
 * @param overrides - A replacement `name` or `tags`, and fields that replace the provided values; an `undefined` value omits the field
 * @returns A configuration that passes every check
 */
export function createProjectFixture(
	overrides: {
		readonly name?: unknown
		readonly tags?: unknown
		readonly provide?: Readonly<Record<string, unknown>>
	} = {},
): Record<string, unknown> {
	return {
		name: 'name' in overrides ? overrides.name : 'bench:wide',
		tags: 'tags' in overrides ? overrides.tags : [{ name: 'owner:app' }, { name: 'app' }],
		provide: {
			variant: 'wide',
			variants: [{ name: 'wide' }, { name: 'compact' }],
			directory: '/workspace/out/frames',
			record: 'out/frames/runs/direct-1/wide.json',
			inputs: ['lib/**'],
			final: RUNNER_FINAL,
			first: 'compact',
			portfolios: [{ portfolio: 'frames', directory: 'out/frames', scoped: true }],
			...overrides.provide,
		},
	}
}

/** Describes one malformed project configuration and the refusal it earns. */
export interface ProjectRefusal {
	readonly title: string
	readonly overrides: Parameters<typeof createProjectFixture>[0]
	readonly message: string
	readonly code: 'HOST' | 'EVIDENCE'
}

/** Lists the malformed project configurations a runner refuses, each with its refusal and code. */
export const PROJECT_REFUSALS: readonly ProjectRefusal[] = Object.freeze([
	{
		title: 'a numeric name',
		overrides: { name: 42 },
		message: 'Unsupported journey project name',
		code: 'HOST',
	},
	{
		title: 'a label that is not a string',
		overrides: { name: { label: 1 } },
		message: 'Unsupported journey project name',
		code: 'HOST',
	},
	{
		title: 'no name',
		overrides: { name: undefined },
		message: 'Unsupported journey project name',
		code: 'HOST',
	},
	{
		title: 'a tag with a space',
		overrides: { tags: [{ name: 'bad tag' }] },
		message: 'invalid tag name',
		code: 'HOST',
	},
	{
		title: 'a tag with an operator character',
		overrides: { tags: [{ name: 'a&b' }] },
		message: 'invalid tag name',
		code: 'HOST',
	},
	{
		title: 'a tag that is a filter word',
		overrides: { tags: [{ name: 'and' }] },
		message: 'invalid tag name',
		code: 'HOST',
	},
	{
		title: 'a tag that is not a string',
		overrides: { tags: [{ name: 1 }] },
		message: 'invalid tag name',
		code: 'HOST',
	},
	{
		title: 'no variants',
		overrides: { provide: { variants: undefined } },
		message: 'provides no variants',
		code: 'HOST',
	},
	{
		title: 'a nameless variant',
		overrides: { provide: { variants: [{}] } },
		message: 'variant has no name',
		code: 'HOST',
	},
	{
		title: 'no directory',
		overrides: { provide: { directory: undefined } },
		message: 'no bounded integrity host declaration',
		code: 'HOST',
	},
	{
		title: 'no record',
		overrides: { provide: { record: 3 } },
		message: 'no bounded integrity host declaration',
		code: 'HOST',
	},
	{
		title: 'an input that leaves the repository',
		overrides: { provide: { inputs: ['../outside/**'] } },
		message: 'no bounded integrity host declaration',
		code: 'HOST',
	},
	{
		title: 'a variant that is no portable identity',
		overrides: { provide: { variants: [{ name: 'wide 1' }, { name: 'compact' }] } },
		message: 'invalid identity',
		code: 'HOST',
	},
	{
		title: 'variants that differ only by case',
		overrides: { provide: { variants: [{ name: 'wide' }, { name: 'Wide' }, { name: 'compact' }] } },
		message: 'Duplicate journey variants',
		code: 'EVIDENCE',
	},
	{
		title: 'an own variant the wrapper does not declare',
		overrides: { provide: { variant: 'phone' } },
		message: 'provides no declared variant',
		code: 'HOST',
	},
	{
		title: 'no own variant',
		overrides: { provide: { variant: undefined } },
		message: 'provides no declared variant',
		code: 'HOST',
	},
	{
		title: 'a first variant the wrapper does not declare',
		overrides: { provide: { first: 'phone' } },
		message: 'no first-stage variant',
		code: 'HOST',
	},
	{
		title: 'no final case',
		overrides: { provide: { final: undefined } },
		message: 'no final case',
		code: 'HOST',
	},
	{
		title: 'a blank final case',
		overrides: { provide: { final: ' ' } },
		message: 'no final case',
		code: 'HOST',
	},
	{
		title: 'a uniform declaration that is not a list',
		overrides: { provide: { uniform: 'pages' } },
		message: 'uniform scopes must be a list of valid owner selectors',
		code: 'HOST',
	},
	{
		title: 'a null uniform declaration',
		overrides: { provide: { uniform: null } },
		message: 'uniform scopes must be a list of valid owner selectors',
		code: 'HOST',
	},
	{
		title: 'a non-string uniform scope',
		overrides: { provide: { uniform: [42] } },
		message: 'uniform scopes must be a list of valid owner selectors',
		code: 'HOST',
	},
	{
		title: 'an empty uniform selector',
		overrides: { provide: { uniform: [''] } },
		message: 'uniform scopes must be a list of valid owner selectors',
		code: 'HOST',
	},
	{
		title: 'a malformed uniform selector',
		overrides: { provide: { uniform: ['pages::mail'] } },
		message: 'uniform scopes must be a list of valid owner selectors',
		code: 'HOST',
	},
	{
		title: 'a uniform scope with whitespace',
		overrides: { provide: { uniform: ['pages mail'] } },
		message: 'uniform scopes must be a list of valid owner selectors',
		code: 'HOST',
	},
	{
		title: 'a repeated uniform scope',
		overrides: { provide: { uniform: ['pages', 'pages'] } },
		message: 'Duplicate uniform scopes',
		code: 'EVIDENCE',
	},
	{
		title: 'no portfolio list',
		overrides: { provide: { portfolios: undefined } },
		message: 'provides no portfolios',
		code: 'HOST',
	},
	{
		title: 'an empty portfolio list',
		overrides: { provide: { portfolios: [] } },
		message: 'no portfolio roots',
		code: 'HOST',
	},
	{
		title: 'a portfolio name that is no portable identity',
		overrides: {
			provide: { portfolios: [{ portfolio: 'a b', directory: 'out/a', scoped: true }] },
		},
		message: 'invalid portfolios root',
		code: 'HOST',
	},
	{
		title: 'a portfolio directory that leaves the repository',
		overrides: { provide: { portfolios: [{ portfolio: 'a', directory: '../a', scoped: true }] } },
		message: 'invalid portfolios root',
		code: 'HOST',
	},
	{
		title: 'a portfolio without a scoped flag',
		overrides: { provide: { portfolios: [{ portfolio: 'a', directory: 'out/a' }] } },
		message: 'invalid portfolios root',
		code: 'HOST',
	},
	{
		title: 'portfolios that differ only by case',
		overrides: {
			provide: {
				portfolios: [
					{ portfolio: 'a', directory: 'out/a', scoped: true },
					{ portfolio: 'A', directory: 'out/b', scoped: false },
				],
			},
		},
		message: 'Duplicate portfolios',
		code: 'EVIDENCE',
	},
	{
		title: 'a malformed standalone root',
		overrides: { provide: { standalone: [{ portfolio: 'g' }] } },
		message: 'invalid standalone portfolios root',
		code: 'HOST',
	},
	{
		title: 'a standalone root that is not a list',
		overrides: { provide: { standalone: 'gallery' } },
		message: 'provides no standalone portfolios',
		code: 'HOST',
	},
	{
		title: 'a standalone root named like a primary one',
		overrides: {
			provide: { standalone: [{ portfolio: 'frames', directory: 'out/other', scoped: false }] },
		},
		message: 'Duplicate portfolio names',
		code: 'EVIDENCE',
	},
])

/** Describes one command line the argument reader refuses. */
export interface ArgumentRefusal {
	readonly title: string
	readonly command: 'journey' | 'capture' | 'stale'
	readonly argv: readonly string[]
	readonly message: string
}

/** Lists the command lines the argument reader refuses, each with the command that refuses it. */
export const ARGUMENT_REFUSALS: readonly ArgumentRefusal[] = Object.freeze([
	{
		title: 'a state under journey',
		command: 'journey',
		argv: ['app', '--state', 'inbox'],
		message: "Unknown option '--state'",
	},
	{
		title: 'a portfolio under journey',
		command: 'journey',
		argv: ['app', '--portfolio', 'gallery'],
		message: "Unknown option '--portfolio'",
	},
	{
		title: 'a portfolio under capture',
		command: 'capture',
		argv: ['app', '--portfolio', 'gallery'],
		message: "Unknown option '--portfolio'",
	},
	{
		title: 'an unknown flag',
		command: 'stale',
		argv: ['app', '--output', 'sheets'],
		message: "Unknown option '--output'",
	},
	{
		title: 'a flag at the end',
		command: 'journey',
		argv: ['app', '--case'],
		message: "Option '--case <value>' argument missing",
	},
	{
		title: 'a flag followed by a flag',
		command: 'journey',
		argv: ['app', '--case', '--variant', 'wide'],
		message: "Option '--case' argument is ambiguous",
	},
	{
		title: 'a flag with an empty value',
		command: 'journey',
		argv: ['app', '--variant', ''],
		message: 'Missing value: --variant',
	},
	{
		title: 'a repeated single flag',
		command: 'capture',
		argv: ['app', '--state', 'a', '--state', 'b'],
		message: 'Repeated option: --state',
	},
	{
		title: 'a repeated config',
		command: 'journey',
		argv: ['app', '--config', 'a', '--config', 'b'],
		message: 'Repeated option: --config',
	},
	{
		title: 'two selectors',
		command: 'journey',
		argv: ['app', 'tools'],
		message: 'Expected exactly one selector',
	},
	{
		title: 'a repeated variant',
		command: 'stale',
		argv: ['app', '--variant', 'wide', '--variant', 'wide'],
		message: 'Repeated variant',
	},
	{
		title: 'a variant that is no portable identity',
		command: 'journey',
		argv: ['app', '--variant', 'wide/1'],
		message: 'Invalid variant identity',
	},
	{
		title: 'a state that is no portable identity',
		command: 'capture',
		argv: ['app', '--state', 'a b'],
		message: 'Invalid state identity',
	},
	{
		title: 'a blank case',
		command: 'journey',
		argv: ['app', '--case', '  '],
		message: 'Empty case name',
	},
])

/**
 * Runs a callback with environment variables set, then restores each one to its earlier value.
 *
 * @param overrides - The variables to set for the callback
 * @param callback - The work that reads the process environment
 * @returns The callback's result after the environment is restored
 */
export async function withEnvironment<T>(
	overrides: Readonly<Record<string, string>>,
	callback: () => Promise<T>,
): Promise<T> {
	const previous = Object.keys(overrides).map((name) => ({ name, value: process.env[name] }))
	for (const [name, value] of Object.entries(overrides)) process.env[name] = value
	try {
		return await callback()
	} finally {
		for (const { name, value } of previous) {
			if (value === undefined) delete process.env[name]
			else process.env[name] = value
		}
	}
}

/** Supplies test-only encoded pixel dimensions, without declaring a capture mode. */
export interface FixtureGeometry {
	readonly width: number
	readonly height: number
}

/** Keeps the tiny default image choice or varies the geometry of existing fixture states. */
export type FixturePicture = boolean | Readonly<Record<string, FixtureGeometry>>

/** Holds the geometry every fixture frame has when a picture is requested without a state map. */
export const FIXTURE_GEOMETRY: FixtureGeometry = Object.freeze({ width: 128, height: 128 })

/** Lists the readers the reader proofs drive, each against the same selection. */
export const READER_COMMANDS = Object.freeze(['preflight', 'contact-sheets'] as const)

/** Lists the artifact terminators the readers must treat identically. */
export const READER_ENDINGS = Object.freeze(['\n', '\r\n'] as const)

/** Lists malformed host-check modules and their expected refusal subjects. */
export const READER_CHECK_REFUSALS = Object.freeze([
	{
		title: 'a module that does not exist',
		file: 'fixture-checks/MissingChecks.ts',
		message: 'Cannot load the checks module',
	},
	{
		title: 'a module that exports no list',
		file: 'fixture-checks/ScalarChecks.ts',
		message: 'exports no CAPTURE_CHECKS list of readers',
	},
	{
		title: 'a module whose list holds a non-function',
		file: 'fixture-checks/MixedChecks.ts',
		message: 'exports no CAPTURE_CHECKS list of readers',
	},
	{
		title: 'a reader that returns something other than findings',
		file: 'fixture-checks/WrongChecks.ts',
		message: 'returned something other than a list of findings',
	},
])

/** Names one reader the reader proofs drive. */
export type ReaderCommand = (typeof READER_COMMANDS)[number]

/** Supplies distinct image dimensions for mixed observations and contact-sheet artifacts. */
export const MIXED_PICTURES: Readonly<Record<string, FixtureGeometry>> = Object.freeze({
	'mail-screen': Object.freeze({ width: 128, height: 256 }),
	'mail-reader': Object.freeze({ width: 128, height: 128 }),
})

/** Describes one uniform declaration beside the observations it admits. */
export interface UniformDeclaration {
	readonly title: string
	readonly uniform: readonly string[] | undefined
	readonly observations: readonly string[]
}

/** Supplies uniform declarations beside the observations each admits over mixed owner families. */
export const UNIFORM_DECLARATIONS: readonly UniformDeclaration[] = Object.freeze([
	{
		title: 'an absent declaration',
		uniform: undefined,
		observations: [
			'Mixed framing: states/pages:mail@128: page, viewport',
			'Mixed framing: states/examples:board@128: page, viewport',
		],
	},
	{
		title: 'one declared scope',
		uniform: ['pages'],
		observations: ['Mixed framing: states/pages:mail@128: page, viewport'],
	},
	{
		title: 'a declared owner prefix',
		uniform: ['pages:mail'],
		observations: ['Mixed framing: states/pages:mail@128: page, viewport'],
	},
	{ title: 'a prefix without a colon boundary', uniform: ['page'], observations: [] },
	{ title: 'an empty declaration', uniform: [], observations: [] },
])

/** Supplies invalid pixel widths beside valid image restoration controls. */
export const INVALID_PICTURE_WIDTHS = Object.freeze([0, 2049, 1.5] as const)

/** Names the wrapper file the reader fixture writes into its workspace. */
export const READER_CONFIG = 'fixture with spaces.config.ts'

/** Names the journey artifact directory, relative to the workspace, the producer child writes. */
export const READER_JOURNEYS = 'tmp/journey'

/** Names the standalone portfolio root the reader fixture's wrapper declares beside its primary roots. */
export const READER_STANDALONE = Object.freeze({
	portfolio: 'vue',
	directory: 'tmp/captures/vue',
	scoped: false,
} as const)

/** Names the final case of the reader fixture's wrapper, which the producer never runs. */
export const READER_FINAL = 'fixture journeys close the run'

/**
 * Checks bounded test pixel dimensions while preserving the boolean image choices.
 *
 * @param value - The private writer's image data
 * @returns True for a boolean or a nonempty state map with integer axes from 1 through 2048
 */
export function isFixturePicture(value: unknown): value is FixturePicture {
	return holds(
		() =>
			typeof value === 'boolean' ||
			(isRecord(value) &&
				Object.keys(value).length > 0 &&
				Object.values(value).every(
					(geometry) =>
						isRecord(geometry) &&
						isFiniteNumber(geometry.width) &&
						Number.isSafeInteger(geometry.width) &&
						geometry.width >= 1 &&
						geometry.width <= 2048 &&
						isFiniteNumber(geometry.height) &&
						Number.isSafeInteger(geometry.height) &&
						geometry.height >= 1 &&
						geometry.height <= 2048,
				)),
	)
}

/**
 * Encodes one four-byte big-endian word, with no import from the source under test.
 *
 * @param value - An integer from 0 through 4294967295
 * @returns The four bytes, most significant first
 */
export function encodeFixtureWord(value: number): Buffer {
	return Buffer.from([24, 16, 8, 0].map((shift) => (value >>> shift) & 255))
}

/**
 * Encodes one checked PNG chunk, with no import from the source under test.
 *
 * @param name - The four-byte chunk name
 * @param data - The chunk payload
 * @returns Header, payload, and checksum bytes
 */
export function encodeFixtureChunk(name: string, data: Buffer): Buffer {
	const body = Buffer.concat([Buffer.from(name, 'latin1'), data])
	return Buffer.concat([encodeFixtureWord(data.length), body, encodeFixtureWord(crc32(body) >>> 0)])
}

/**
 * Encodes a deterministic RGB frame whose bytes depend on its state and variant, stored uncompressed.
 *
 * @remarks
 * The producer child runs in plain Node, so this encoder imports no source module. Stored
 * scanlines keep a 128 pixel frame above the reader's four kilobyte floor, and the bytes differ
 * between states and variants so no two frames are identical.
 *
 * @param geometry - The frame's pixel dimensions
 * @param state - The state the frame shows
 * @param variant - The output variant the frame belongs to
 * @returns A PNG file
 */
export function encodeFixturePicture(
	geometry: FixtureGeometry,
	state: string,
	variant: string,
): Buffer {
	const stride = geometry.width * 3
	const pixels = Uint8Array.from(
		{ length: stride * geometry.height },
		(_, index) =>
			(index * 17 +
				(state.codePointAt(index % state.length) ?? 0) +
				(variant.codePointAt(index % variant.length) ?? 0)) %
			256,
	)
	const raw = Buffer.concat(
		Array.from({ length: geometry.height }, (_, row) =>
			Buffer.concat([Buffer.from([0]), pixels.subarray(row * stride, (row + 1) * stride)]),
		),
	)
	return Buffer.concat([
		Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
		encodeFixtureChunk(
			'IHDR',
			Buffer.concat([
				encodeFixtureWord(geometry.width),
				encodeFixtureWord(geometry.height),
				Buffer.from([8, 2, 0, 0, 0]),
			]),
		),
		encodeFixtureChunk('IDAT', deflateSync(raw, { level: 0 })),
		encodeFixtureChunk('IEND', Buffer.alloc(0)),
	])
}

/**
 * Builds the wrapper a reader loads: one project per producing variant, all declaring the same host data.
 *
 * @remarks
 * The module is plain data, so Vite reads it with no dependency. It declares the fixture's variants
 * in an order unlike any real host's, then every other producing variant, the fixture's portfolio
 * roots, and one standalone root.
 *
 * @param root - The absolute workspace path, which the primary directory resolves against
 * @param producers - The producing variants that get a project. Default: every fixture variant.
 * @param uniform - The optional owner selectors the preflight judges for mixed observations; an empty list judges none
 * @returns The wrapper module's source text
 */
export function createReaderWrapper(
	root: string,
	producers: readonly string[] = VARIANTS,
	uniform?: readonly string[],
): string {
	const projects = producers.map((variant) => ({
		test: {
			name: { label: `journey:${variant}`, color: 'green' },
			tags: COMPOSED_OWNERS.map((owner) => ({ name: `owner:${owner}` })),
			provide: {
				directory: resolve(root, 'tmp/captures/states'),
				record: `tmp/captures/states/runs/reader/${variant}.json`,
				inputs: INPUTS,
				variant,
				variants: [...new Set([...VARIANTS, ...producers])].map((name) => ({
					name,
					width: 128,
					height: 128,
				})),
				final: READER_FINAL,
				first: VARIANTS[0],
				...(uniform === undefined ? {} : { uniform }),
				portfolios: PORTFOLIOS,
				standalone: [READER_STANDALONE],
			},
		},
	}))
	return `export default ${JSON.stringify({ test: { projects } })}\n`
}

/**
 * Builds the fixture's variants followed by numbered tone variants, up to the requested count.
 *
 * @param count - The number of variants; the fixture's four come first
 * @returns The variant names, the first-stage variant first
 */
export function buildFixtureVariants(count: number): readonly string[] {
	return [
		...VARIANTS,
		...Array.from(
			{ length: Math.max(0, count - VARIANTS.length) },
			(_, index) => `tone${String(index)}-128`,
		),
	]
}

/** Names the request directory, relative to the workspace, that the composed workspace's wrapper declares. */
export const COMPOSED_REQUESTS = 'tmp/requests'

/** Names the primary portfolio directory the composed workspace's producer writes its run records under. */
export const COMPOSED_DIRECTORY = 'tmp/captures/states'

/** Names the variant the composed workspace's wrapper stages alone before the rest. */
export const COMPOSED_FIRST = 'light-390'

/** Lists the owner paths the composed workspace's wrapper declares, ancestors included. */
export const COMPOSED_OWNERS = Object.freeze([
	'pages',
	'pages:mail',
	'examples',
	'examples:board',
	'examples:files',
] as const)

/** Names the producer entry, a plain Node process, that the composed workspace's Vitest stand-in loads. */
export const COMPOSED_PRODUCER = resolve(import.meta.dirname, 'fixtures/capture/Producer.ts')

/** Carries what one composed execution printed and the exit it returned. */
export interface ComposedRun {
	readonly code: number
	readonly stdout: string
	readonly stderr: string
}

/**
 * Selects the environment of a composed execution, how to interrupt it once its child is up, and the
 * discovery deadline in milliseconds.
 */
export interface ComposedExecution {
	readonly environment?: Readonly<Record<string, string>>
	readonly interrupt?: 'emit' | 'signal'
	readonly deadline?: number
}

/**
 * Builds the wrapper a composed workspace loads: owner tags, viewports, and the fixture's host data.
 *
 * @remarks
 * The module is plain data, so Vite reads it with no dependency. Its projects, inputs, and portfolio
 * roots are the ones the integrity fixture's engine is bound to, so the runner and the real engine
 * agree on every declaration.
 *
 * @param root - The absolute workspace path, which the primary directory resolves against
 * @param first - The variant every project stages alone before the rest. Default: `COMPOSED_FIRST`
 * @returns The wrapper module's source text
 */
export function createComposedWrapper(root: string, first: string = COMPOSED_FIRST): string {
	const projects = VARIANTS.map((variant) => ({
		test: {
			name: { label: `journey:${variant}`, color: 'green' },
			tags: COMPOSED_OWNERS.map((owner) => ({ name: `owner:${owner}` })),
			provide: {
				directory: resolve(root, COMPOSED_DIRECTORY),
				record: `${COMPOSED_DIRECTORY}/runs/composed/${variant}.json`,
				inputs: INPUTS,
				variant,
				variants: VARIANTS.map((name) => ({ name, width: 128, height: 128 })),
				final: READER_FINAL,
				first,
				portfolios: PORTFOLIOS,
				standalone: [READER_STANDALONE],
			},
		},
	}))
	return `export default ${JSON.stringify({ test: { projects } })}\n`
}

/**
 * Builds the Vitest entry stand-in a composed workspace spawns: it loads the producer in this package.
 *
 * @remarks
 * The stand-in names no request directory. The producer reads the one the runner hands every child in
 * `CAPTURE_REQUESTS`, so each composed proof also proves that propagation.
 *
 * @returns The stand-in module's source text
 */
export function createStandIn(): string {
	return [
		`process.env.CAPTURE_PRODUCER_DIRECTORY = ${JSON.stringify(COMPOSED_DIRECTORY)}`,
		`await import(${JSON.stringify(pathToFileURL(COMPOSED_PRODUCER).href)})`,
		'',
	].join('\n')
}

/** Lists the producer faults a registry refresh refuses, each with the refusal text it must raise. */
export const REGISTRY_REFUSALS = Object.freeze([
	{
		fault: 'failed-child',
		reason: `The registry journey for ${VARIANTS.join(', ')} in stage registry did not exit successfully (7)`,
	},
	{ fault: 'complete', reason: 'Run completeness differs from eligible results' },
	{ fault: 'invalid-record', reason: 'Invalid or mismatched final record' },
	{ fault: 'declarations', reason: 'Run declarations differ from full reporter declarations' },
] as const)

/** Pairs a refused registry command line with the text its refusal must carry. */
export interface RegistryArgumentRefusal {
	readonly title: string
	readonly argv: readonly string[]
	readonly reason: string
}

/** Lists the registry command lines the parser refuses as usage, each with its discriminating text. */
export const REGISTRY_ARGUMENT_REFUSALS: readonly RegistryArgumentRefusal[] = Object.freeze([
	{
		title: 'a selector',
		argv: ['pages:mail'],
		reason: 'the registry command takes no selector',
	},
	{ title: 'an unknown flag', argv: ['--state', 'inbox'], reason: "Unknown option '--state'" },
	{
		title: 'a flag with no value',
		argv: ['--variant'],
		reason: "Option '--variant <value>' argument missing",
	},
	{
		title: 'a flag whose value opens with two dashes',
		argv: ['--mode', '--config', 'x'],
		reason: "Option '--mode' argument is ambiguous",
	},
	{
		title: 'a repeated config',
		argv: ['--config', 'a.ts', '--config', 'b.ts'],
		reason: 'Repeated option: --config',
	},
	{
		title: 'a repeated mode',
		argv: ['--mode', 'a', '--mode', 'b'],
		reason: 'Repeated option: --mode',
	},
	{
		title: 'a repeated variant',
		argv: ['--variant', 'wide', '--variant', 'wide'],
		reason: 'Repeated variant',
	},
	{
		title: 'a variant that is not a portable identity',
		argv: ['--variant', 'wide screen'],
		reason: 'Invalid variant identity',
	},
])

/** Pairs a refused executable command line with the text its refusal must carry on the error stream. */
export interface BinRefusal {
	readonly title: string
	readonly argv: readonly string[]
	readonly reason: string
}

/** Lists the executable command lines refused as usage, each with its discriminating text. */
export const BIN_REFUSALS: readonly BinRefusal[] = Object.freeze([
	{ title: 'no command', argv: [], reason: 'No command given' },
	{ title: 'an unknown command', argv: ['frobnicate'], reason: 'Unknown command "frobnicate"' },
	{ title: 'a bare journey', argv: ['journey'], reason: 'Usage: capture journey <selector>' },
	{ title: 'a bare frames', argv: ['frames'], reason: 'Usage: capture frames <selector>' },
	{ title: 'a bare stale', argv: ['stale'], reason: 'Usage: capture stale <selector>' },
	{
		title: 'a state on a journey',
		argv: ['journey', 'pages:mail', '--state', 'mail-screen'],
		reason: "Unknown option '--state'",
	},
	{
		title: 'an unknown flag on stale',
		argv: ['stale', 'pages:mail', '--bogus', 'x'],
		reason: "Unknown option '--bogus'",
	},
	{
		title: 'an unknown scope',
		argv: ['journey', 'nope'],
		reason: 'Unknown scope: "nope"',
	},
	{
		title: 'an unknown owner',
		argv: ['frames', 'pages:none'],
		reason: 'Unknown owner: "none"',
	},
	{ title: 'a bare preflight', argv: ['preflight'], reason: 'Usage: capture preflight <selector>' },
	{
		title: 'an unknown reader flag',
		argv: ['preflight', 'pages:mail', '--bogus', 'x'],
		reason: "Unknown option '--bogus'",
	},
	{
		title: 'an output on a preflight',
		argv: ['preflight', 'pages:mail', '--output', 'tmp/sheets'],
		reason: "Unknown option '--output'",
	},
	{
		title: 'sheets without an output',
		argv: ['sheets', 'pages:mail'],
		reason: 'requires --output',
	},
	{
		title: 'a selector on the registry',
		argv: ['registry', 'pages:mail'],
		reason: 'the registry command takes no selector',
	},
])

/**
 * Names the module the brand proof loads from each copy of the installed package, as plain data
 * the driver script reads: the core entry for the `import` condition and for the `require` one.
 */
export const BRAND_ENTRIES = Object.freeze({
	import: 'dist/src/core/index.js',
	require: 'dist/src/core/index.cjs',
} as const)

/**
 * Holds the consumer script that proves the `CaptureError` brand across copies of the package.
 *
 * @remarks
 * The script loads the `import` entry of the installed package, the same entry from a copy of its
 * files at a second path, and the `require` entry of the installed package. It prints one JSON line
 * of observations: each guard reading the other copies' errors, that the copies are distinct, and
 * that the guard accepts a subclass and refuses a look-alike, a transparent proxy, and a plain object
 * that only carries the brand. The two paths arrive as arguments.
 */
export const BRAND_DRIVER = `import { strictEqual } from 'node:assert'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const [installed, copy] = process.argv.slice(2)
const first = await import(pathToFileURL(join(installed, ${JSON.stringify(BRAND_ENTRIES.import)})).href)
const second = await import(pathToFileURL(join(copy, ${JSON.stringify(BRAND_ENTRIES.import)})).href)
const required = createRequire(import.meta.url)(join(installed, ${JSON.stringify(BRAND_ENTRIES.require)}))
const constructors = [first.CaptureError, second.CaptureError, required.CaptureError]
strictEqual(new Set(constructors).size, constructors.length)
const error = new first.CaptureError('first', { code: 'USAGE' })
class Narrowed extends first.CaptureError {}
const brand = Symbol.for('@orkestrel/capture.CaptureError')
process.stdout.write(JSON.stringify({
	distinct: [first.CaptureError !== second.CaptureError, first.CaptureError !== required.CaptureError, second.CaptureError !== required.CaptureError],
	own: first.isCaptureError(error),
	copyReadsInstalled: second.isCaptureError(error),
	installedReadsCopy: first.isCaptureError(new second.CaptureError('second', { code: 'HOST' })),
	requireReadsImport: required.isCaptureError(error),
	importReadsRequire: first.isCaptureError(new required.CaptureError('third', { code: 'STAGE' })),
	subclass: [first.isCaptureError(new Narrowed('narrow', { code: 'EVIDENCE' })), second.isCaptureError(new Narrowed('narrow', { code: 'EVIDENCE' }))],
	lookAlike: first.isCaptureError(Object.assign(new Error('same code'), { code: 'USAGE' })),
	proxy: first.isCaptureError(new Proxy(error, {})),
	branded: first.isCaptureError({ [brand]: true, code: 'USAGE', message: 'plain', name: 'Error' }),
}))
`

/** Holds the observations the brand driver must print, in the order it prints them. */
export const BRAND_EXPECTED = Object.freeze({
	distinct: [true, true, true],
	own: true,
	copyReadsInstalled: true,
	installedReadsCopy: true,
	requireReadsImport: true,
	importReadsRequire: true,
	subclass: [true, true],
	lookAlike: false,
	proxy: false,
	branded: false,
})

/** Lists the faults a discovery child can inject, one per refusal the runner owns. */
export const FIXTURE_DISCOVERY_FAULTS = Object.freeze([
	'silent',
	'failed',
	'hang',
	'replay',
	'other-invocation',
	'other-config',
	'other-parent',
	'other-child',
	'malformed',
	'empty',
] as const)

/** Selects one deliberately invalid discovery answer: none, a failed exit, a hang, or a mismatched echo. */
export type FixtureDiscoveryFault = (typeof FIXTURE_DISCOVERY_FAULTS)[number]

/** Pairs each discovery fault with the refusal text the runner must raise for it. */
export const FIXTURE_DISCOVERY_MESSAGES: Readonly<Record<FixtureDiscoveryFault, string>> =
	Object.freeze({
		silent: 'answered no discovery request',
		failed: 'did not exit successfully (7)',
		hang: 'did not finish within',
		replay: 'answers another challenge',
		'other-invocation': 'answers another invocation',
		'other-config': 'names another wrapper',
		'other-parent': 'written for another parent process',
		'other-child': 'not written by the discovery child',
		malformed: 'The host description is malformed',
		empty: 'The wrapper declares no projects',
	})

/** Carries the fields of a discovery request the stand-in echoes in its answer. */
export interface FixtureDiscovery {
	readonly id: string
	readonly nonce: string
	readonly config: string
}

/**
 * Checks the discovery request a stand-in reads from its parent, without importing the source.
 *
 * @param value - The decoded request file
 * @returns True if the file is a discovery request carrying the fields the answer echoes; false otherwise
 */
export function isFixtureDiscovery(value: unknown): value is FixtureDiscovery {
	return holds(
		() =>
			isRecord(value) &&
			value.phase === 'discover' &&
			isString(value.id) &&
			isString(value.nonce) &&
			isString(value.config),
	)
}

/** Configures one discovery answer the stand-in writes. */
export interface FixtureDescription {
	readonly request: FixtureDiscovery
	readonly config: string
	readonly requests: string
	readonly fault?: FixtureDiscoveryFault
}

/**
 * Writes the description a wrapper writes for a discovery request, from the wrapper's own projects.
 *
 * @remarks
 * It imports the wrapper as plain data, resolves its projects the way Vitest does, and writes them
 * unjudged, so every refusal a proof reads comes from the runner. It implements only the answering
 * protocol; the package's `answerCaptureDiscovery` is proved in process and through a real Vitest.
 *
 * @param input - The request, the wrapper path, the request directory, and an optional fault
 */
export async function writeFixtureDescription(input: FixtureDescription): Promise<void> {
	const imported: unknown = await import(pathToFileURL(input.config).href)
	const exported: unknown = isRecord(imported) ? imported.default : undefined
	const test: unknown = isRecord(exported) ? exported.test : undefined
	const declared: unknown = isRecord(test) ? test.projects : undefined
	const projects =
		input.fault === 'empty' || !isArray(declared)
			? []
			: await Promise.all(
					declared.map(async (entry): Promise<unknown> => {
						return isFunction(entry) ? await entry({ command: 'serve', mode: 'test' }) : await entry
					}),
				)
	const { fault, request } = input
	if (fault === 'hang') {
		writeFileSync('ready.json', JSON.stringify({ pid: process.pid }))
		setInterval(() => undefined, 1_000)
		await new Promise(() => undefined)
	}
	if (fault === 'silent') return
	const file = resolve(input.requests, 'runs', request.id, 'description.json')
	mkdirSync(dirname(file), { recursive: true })
	writeFileSync(
		file,
		fault === 'malformed'
			? '{'
			: JSON.stringify({
					version: 2,
					id: fault === 'other-invocation' ? 'foreign' : request.id,
					nonce: fault === 'replay' ? 'replayed' : request.nonce,
					config: fault === 'other-config' ? 'other.config.ts' : request.config,
					parent: fault === 'other-parent' ? process.ppid + 1 : process.ppid,
					pid: fault === 'other-child' ? process.pid + 1 : process.pid,
					projects,
				}),
	)
	if (fault === 'failed') process.exitCode = 7
}

/**
 * Owns an isolated consumer workspace using the checkout's built capture and installed test tools.
 *
 * @remarks
 * Without a population the workspace is the consumer fixture as written. With one, the population
 * writer generates the cases, owners, inputs, and variants it declares.
 */
export class CaptureConsumer {
	readonly #scratch: ScratchInterface
	readonly #controller = new AbortController()
	readonly #signal: AbortSignal

	constructor(
		signal?: AbortSignal,
		population?: CapturePopulation,
		parent = resolve(CAPTURE_WORKSPACE_ROOT, 'tmp'),
		root = CAPTURE_WORKSPACE_ROOT,
	) {
		requireCaptureBuild(root)
		this.#signal =
			signal === undefined
				? this.#controller.signal
				: AbortSignal.any([signal, this.#controller.signal])
		for (const file of [
			'dist/bin/main.js',
			'dist/src/server/index.js',
			'node_modules/vitest/vitest.mjs',
			'node_modules/@vitest/browser-playwright/package.json',
			'node_modules/playwright/package.json',
		]) {
			if (!existsSync(resolve(CAPTURE_WORKSPACE_ROOT, file)))
				throw new Error(
					`Consumer proof requires ${file}; run npm run build, install the browser provider and Chromium runtime, then run npm test or npm run test:integration`,
				)
		}
		const vitest = parseJSON(
			readFileSync(resolve(CAPTURE_WORKSPACE_ROOT, 'node_modules/vitest/package.json'), 'utf8'),
		)
		const provider = parseJSON(
			readFileSync(
				resolve(CAPTURE_WORKSPACE_ROOT, 'node_modules/@vitest/browser-playwright/package.json'),
				'utf8',
			),
		)
		if (
			!isRecord(vitest) ||
			!isRecord(provider) ||
			!isRecord(provider.peerDependencies) ||
			provider.peerDependencies.vitest !== vitest.version
		)
			throw new Error(
				'The installed browser provider must declare the installed Vitest version as its peer',
			)
		mkdirSync(parent, { recursive: true })
		this.#scratch = createScratch({ parent, prefix: 'capture-consumer-' })
		try {
			executeSync({
				file: 'git',
				arguments: [
					'clone',
					'--shared',
					'--no-checkout',
					'--quiet',
					CAPTURE_WORKSPACE_ROOT,
					this.#scratch.path,
				],
			})
			if (population === undefined) {
				cpSync(CAPTURE_CONSUMER_FIXTURE, this.#scratch.path, { recursive: true })
				this.#scratch.ensure('specs')
				for (const file of ['journey.ts', 'ConsumerJourney.ts', 'constants.ts', 'types.ts'])
					cpSync(resolve(this.#scratch.path, file), resolve(this.#scratch.path, 'specs', file))
			} else writeCapturePopulation(this.#scratch.path, population)
			this.#scratch.write('package.json', JSON.stringify({ type: 'module' }))
			this.#scratch.write('.gitignore', 'node_modules/\ntmp/\n')
			this.#scratch.link(
				'node_modules/vitest',
				resolve(CAPTURE_WORKSPACE_ROOT, 'node_modules/vitest'),
			)
			// Shared package roots keep Vitest's runner and provider on one module instance.
			for (const name of [
				'@vitest/browser-playwright',
				'@vitest/browser',
				'playwright',
				'@orkestrel/contract',
			]) {
				const require = createRequire(resolve(CAPTURE_WORKSPACE_ROOT, 'package.json'))
				this.#scratch.link(`node_modules/${name}`, dirname(require.resolve(`${name}/package.json`)))
			}
			this.#scratch.link('node_modules/@orkestrel/capture', CAPTURE_WORKSPACE_ROOT)
			this.#scratch.ensure('tmp')
		} catch (error) {
			this.#scratch.destroy()
			throw error
		}
	}

	get root(): string {
		return this.#scratch.path
	}

	async execute(argv: readonly string[]): Promise<ExecuteResult> {
		const started = performance.now()
		const result = await execute(this.#command(argv), {
			workspace: this.root,
			timeout: CONSUMER_TIMEOUT,
			signal: this.#signal,
			limit: 4_194_304,
			strict: false,
		})
		console.log(
			`${argv.join(' ')}: exit=${result.code} durationMs=${Math.round(performance.now() - started)}`,
		)
		if (result.failed) console.log(result.stdout + result.stderr)
		this.#scratch.write(
			`tmp/command-${String(argv[0])}-${String(performance.now())}.json`,
			JSON.stringify(result),
		)
		return result
	}

	// Runs a Node entry, such as the consumer's own Vitest, in the workspace with no runner as its parent.
	async drive(argv: readonly string[]): Promise<ExecuteResult> {
		return await execute(
			{
				file: process.execPath,
				arguments: [...argv],
				environment: { FORCE_COLOR: '0', NO_COLOR: '1', CI: '1' },
			},
			{
				workspace: this.root,
				timeout: CONSUMER_TIMEOUT,
				signal: this.#signal,
				limit: 4_194_304,
				strict: false,
			},
		)
	}

	// Times each stdout line on arrival, with no deadline but the consumer's signal, for a bench.
	async measure(argv: readonly string[]): Promise<CaptureTiming> {
		const before = { load: loadavg(), free: freemem() }
		const started = performance.now()
		const child = createProcess({
			command: this.#command(argv),
			workspace: this.root,
			signal: this.#signal,
		})
		try {
			const lines: CaptureTimedLine[] = []
			for await (const text of child.lines) lines.push({ at: performance.now() - started, text })
			const exit = await child.exit
			return {
				argv,
				code: exit.code,
				duration: performance.now() - started,
				lines,
				before,
				after: { load: loadavg(), free: freemem() },
				evidence: child.evidence,
			}
		} finally {
			await child.destroy()
		}
	}

	read(file: string): unknown {
		return parseJSON(readFileSync(resolve(this.root, file), 'utf8'))
	}

	async registry(): Promise<CaptureRegistry> {
		const { isCaptureRegistry } = await import('@src/core')
		const registry = this.read('tmp/captures/states/registry.json')
		if (!isCaptureRegistry(registry)) throw new Error('Consumer emitted an invalid registry')
		return registry
	}

	async manifest(): Promise<CaptureExpandedManifest> {
		const { readCaptureManifest } = await import('@src/server')
		const file = 'tmp/captures/states/manifest.json'
		return readCaptureManifest(this.read(file), file)
	}

	async run(file: string): Promise<CaptureRun> {
		const { isCaptureRun } = await import('@src/core')
		const run = this.read(file)
		if (!isCaptureRun(run)) throw new Error(`Consumer emitted an invalid run: ${file}`)
		return run
	}

	destroy(): void {
		this.#controller.abort()
		this.#scratch.destroy()
	}

	#command(argv: readonly string[]): ProcessCommand {
		return {
			file: process.execPath,
			arguments: [
				resolve(CAPTURE_WORKSPACE_ROOT, 'dist/bin/main.js'),
				...argv,
				'--config',
				'journey.config.ts',
			],
			environment: { FORCE_COLOR: '0', NO_COLOR: '1', CI: '1' },
		}
	}
}

/** Reads an emitted JSON report line, refusing absent or malformed reports. */
export function readConsumerReport(
	stdout: string,
	prefix: string,
): Readonly<Record<string, unknown>> {
	const line = stdout.split(/\r\n|\n/u).find((entry) => entry.startsWith(`${prefix} `))
	const report = line === undefined ? undefined : parseJSON(line.slice(prefix.length + 1))
	if (!isRecord(report)) throw new Error(`Missing ${prefix} report in ${stdout}`)
	return report
}

/** Holds a control wrapper: the consumer fixture's wrapper with its root plugins removed. */
export const CAPTURE_CONTROL_CONFIG = `import type { ConfigEnv } from 'vite'
import wrapper from './journey.config.ts'

export default async (env: ConfigEnv) => ({ ...(await wrapper(env)), plugins: [] })
`

/** Locates the consumer fixture a consumer workspace is built from. */
export const CAPTURE_CONSUMER_FIXTURE = resolve(
	CAPTURE_WORKSPACE_ROOT,
	'tests/fixtures/capture/consumer',
)

/** Declares how many states, owners, and input files a consumer workspace holds. */
export interface CaptureScale {
	readonly states: number
	readonly owners: number
	readonly inputs: number
}

/** Declares the browser variants a consumer workspace runs and the variant its frames take first. */
export interface CaptureArm {
	readonly first: string
	readonly variants: readonly CaptureViewport[]
}

/**
 * Declares one consumer workspace population: its scale, its variant arm, and the shared source
 * patterns every destination reads. Default `shared`: the consumer fixture's one shared source.
 */
export interface CapturePopulation extends CaptureScale, CaptureArm {
	readonly shared?: readonly string[]
}

/** Describes one generated consumer case: its title, owner, state, source part, and Vitest tags. */
export interface CapturePopulationCase {
	readonly case: string
	readonly owner: string
	readonly state: string
	readonly part: string
	readonly tags: readonly string[]
}

/**
 * Declares the workspace scales the bench reads: a rehearsal that reads one pass's own cost cheaply,
 * and the population veneer declares, which the cost map's run x1 measured.
 */
export const CAPTURE_SCALES: Readonly<Record<'rehearsal' | 'full', CaptureScale>> = Object.freeze({
	rehearsal: Object.freeze({ states: 10, owners: 7, inputs: 24 }),
	full: Object.freeze({ states: 185, owners: 131, inputs: 310 }),
})

/**
 * Declares the variant arms the bench reads: the one square variant run x1 measured, and veneer's
 * four variants at its two viewports with its narrow variant first.
 */
export const CAPTURE_ARMS: Readonly<Record<'base' | 'veneer', CaptureArm>> = Object.freeze({
	base: Object.freeze({
		first: 'narrow',
		variants: Object.freeze([{ name: 'narrow', width: 320, height: 320 }]),
	}),
	veneer: Object.freeze({
		first: 'light-390',
		variants: Object.freeze([
			{ name: 'light-1280', width: 1280, height: 800 },
			{ name: 'dark-1280', width: 1280, height: 800 },
			{ name: 'light-390', width: 390, height: 844 },
			{ name: 'dark-390', width: 390, height: 844 },
		]),
	}),
})

/** Names the input patterns of a population workspace, as the consumer fixture's wrapper declares them. */
export const CAPTURE_POPULATION_INPUTS = Object.freeze(['*.ts', 'src/**', 'specs/**'])

/** Names the portfolio directory of a population workspace, as the consumer fixture declares it. */
export const CAPTURE_POPULATION_DIRECTORY = 'tmp/captures/states'

/** Names the shared and test sources of a population workspace, as the consumer fixture declares them. */
export const CAPTURE_POPULATION_SOURCES = Object.freeze({
	shared: Object.freeze(['src/shared.ts']),
	tests: Object.freeze(['specs/**']),
})

/**
 * Declares a shared pattern list that, as veneer's `CAPTURE_SHARED` does, matches most of a
 * population's inputs: every root module, the shared source, and every filler source, leaving each
 * owner's own source and the specs out.
 */
export const CAPTURE_POPULATION_SHARED = Object.freeze(['*.ts', 'src/shared.ts', 'src/filler/**'])

/**
 * Names each consumer fixture file a population workspace copies unchanged, with the workspace
 * paths it lands at. The fixture's own constants land as `fixture.ts`, which the generated
 * constants re-export from, and the fixture's wrapper reads its declarations from the generated
 * constants.
 */
export const CAPTURE_POPULATION_COPIES: ReadonlyArray<readonly [string, readonly string[]]> =
	Object.freeze([
		['ConsumerJourney.ts', ['ConsumerJourney.ts', 'specs/ConsumerJourney.ts']],
		['checks.ts', ['checks.ts']],
		['commands.ts', ['commands.ts']],
		['types.ts', ['types.ts', 'specs/types.ts']],
		['constants.ts', ['fixture.ts', 'specs/fixture.ts']],
		['journey.config.ts', ['journey.config.ts']],
	])

/** Holds the population journey: one case per generated state, then the final case that persists the run. */
export const CAPTURE_POPULATION_JOURNEY = `import { expect, inject, test } from 'vitest'
import { ConsumerJourney } from './ConsumerJourney.js'
import { CONSUMER_CASES, CONSUMER_FINAL, CONSUMER_TAGS } from './constants.js'

const journey = new ConsumerJourney()
const variant = inject('variant')

for (const entry of CONSUMER_CASES)
	test(
		entry.case,
		{
			tags: [...entry.tags],
			meta: { owner: entry.owner, variant, states: [entry.state] },
		},
		async (context) => {
			expect((await journey.observe(context, entry.case)).isConnected).toBe(true)
		},
	)
test(CONSUMER_FINAL, { tags: [...CONSUMER_TAGS] }, async (context) => {
	expect((await journey.finish(context)).length).toBeGreaterThan(0)
})
`

/** Builds one case per declared state, spreading the states over the declared owners in turn. */
export function buildPopulationCases(scale: CaptureScale): readonly CapturePopulationCase[] {
	return Array.from({ length: scale.states }, (_, index): CapturePopulationCase => {
		const part = `part${String(index % scale.owners)}`
		return {
			case: `case ${String(index)} reaches s${String(index)}`,
			owner: `pages:${part}`,
			state: `s${String(index)}`,
			part,
			tags: ['owner:pages', `owner:pages:${part}`, 'pages', `pages:${part}`],
		}
	})
}

/**
 * Writes a consumer workspace's own files at a population: the unchanged consumer fixture files,
 * its wrapper included, generated constants and journey, one source file per owner beside a shared
 * one, and filler sources until the input patterns match the declared input count.
 *
 * @remarks
 * Every refusal is thrown before the first write.
 */
export function writeCapturePopulation(root: string, population: CapturePopulation): void {
	const { states, owners, inputs, first, variants, shared } = population
	if (![states, owners, inputs].every((count) => Number.isSafeInteger(count) && count > 0))
		throw new Error(
			`A population declares whole positive counts; it declares states=${String(states)}, owners=${String(owners)}, inputs=${String(inputs)}`,
		)
	if (owners > states)
		throw new Error(
			`A population declares at least one state per owner; it declares ${String(owners)} owners over ${String(states)} states`,
		)
	const names = variants.map((variant) => variant.name)
	if (names.length === 0 || new Set(names).size !== names.length || !names.includes(first))
		throw new Error(
			`A population declares each variant once and takes its first from them; it declares ${JSON.stringify(names)} with first ${JSON.stringify(first)}`,
		)
	if (
		variants.some(
			(variant) =>
				!Number.isSafeInteger(variant.width) ||
				!Number.isSafeInteger(variant.height) ||
				variant.width <= 0 ||
				variant.height <= 0,
		)
	)
		throw new Error(
			`A population declares whole positive viewports; it declares ${JSON.stringify(variants)}`,
		)
	const cases = buildPopulationCases(population)
	const sources = {
		...CAPTURE_POPULATION_SOURCES,
		shared: shared ?? CAPTURE_POPULATION_SOURCES.shared,
	}
	const constants = [
		"import type { CaptureSources, CaptureViewport } from '@orkestrel/capture'",
		'',
		"export { CONSUMER_DIRECTORY, CONSUMER_FINAL } from './fixture.js'",
		`export const CONSUMER_SOURCES: Pick<CaptureSources, 'shared' | 'tests'> = Object.freeze(${JSON.stringify(sources)})`,
		`export const CONSUMER_FIRST = ${JSON.stringify(first)}`,
		`export const CONSUMER_INPUTS = Object.freeze(${JSON.stringify(CAPTURE_POPULATION_INPUTS)})`,
		`export const CONSUMER_VARIANTS: readonly CaptureViewport[] = Object.freeze(${JSON.stringify(variants)})`,
		`export const CONSUMER_CASES = Object.freeze(${JSON.stringify(cases)})`,
		`export const CONSUMER_OWNERS = Object.freeze(${JSON.stringify([...new Set(cases.map((entry) => entry.owner))])})`,
		`export const CONSUMER_TAGS = Object.freeze(${JSON.stringify([...new Set(cases.flatMap((entry) => entry.tags))])})`,
		'',
	].join('\n')
	const fixed: ReadonlyArray<readonly [string, string]> = [
		...CAPTURE_POPULATION_COPIES.flatMap(([source, targets]) =>
			targets.map(
				(target) =>
					[target, readFileSync(resolve(CAPTURE_CONSUMER_FIXTURE, source), 'utf8')] as const,
			),
		),
		['constants.ts', constants],
		['specs/constants.ts', constants],
		['journey.ts', CAPTURE_POPULATION_JOURNEY],
		['specs/journey.ts', CAPTURE_POPULATION_JOURNEY],
		['src/shared.ts', "export const SHARED_LABEL = 'shared'\n"],
		...[...new Set(cases.map((entry) => entry.part))].map(
			(part) => [`src/${part}.ts`, `export const PART_LABEL = '${part}'\n`] as const,
		),
	]
	if (inputs < fixed.length)
		throw new Error(
			`A population of ${String(owners)} owners needs at least ${String(fixed.length)} input files; it declares ${String(inputs)}`,
		)
	const filler = Array.from(
		{ length: inputs - fixed.length },
		(_, index) =>
			[`src/filler/${String(index)}.ts`, `export const FILLER = ${String(index)}\n`] as const,
	)
	const unmatched = sources.shared.filter(
		(pattern) => ![...fixed, ...filler].some(([path]) => matchesGlob(path, pattern)),
	)
	if (unmatched.length > 0)
		throw new Error(
			`A population's shared patterns each match an input file; ${JSON.stringify(unmatched)} match none of its ${String(inputs)} inputs`,
		)
	for (const [path, text] of [...fixed, ...filler]) {
		const file = resolve(root, path)
		mkdirSync(dirname(file), { recursive: true })
		writeFileSync(file, text)
	}
}

/** Lists populations the population writer refuses, each with the reason its refusal names. */
export const CAPTURE_POPULATION_REFUSALS: ReadonlyArray<{
	readonly title: string
	readonly population: CapturePopulation
	readonly reason: string
}> = Object.freeze([
	{
		title: 'no states',
		population: { ...CAPTURE_SCALES.rehearsal, ...CAPTURE_ARMS.base, states: 0 },
		reason: 'whole positive counts',
	},
	{
		title: 'a fractional owner count',
		population: { ...CAPTURE_SCALES.rehearsal, ...CAPTURE_ARMS.base, owners: 2.5 },
		reason: 'whole positive counts',
	},
	{
		title: 'a non-finite input count',
		population: { ...CAPTURE_SCALES.rehearsal, ...CAPTURE_ARMS.base, inputs: Number.NaN },
		reason: 'whole positive counts',
	},
	{
		title: 'more owners than states',
		population: { ...CAPTURE_SCALES.rehearsal, ...CAPTURE_ARMS.base, states: 3, owners: 4 },
		reason: 'at least one state per owner',
	},
	{
		title: 'no variants',
		population: { ...CAPTURE_SCALES.rehearsal, first: 'narrow', variants: [] },
		reason: 'each variant once',
	},
	{
		title: 'a repeated variant',
		population: {
			...CAPTURE_SCALES.rehearsal,
			first: 'narrow',
			variants: [...CAPTURE_ARMS.base.variants, ...CAPTURE_ARMS.base.variants],
		},
		reason: 'each variant once',
	},
	{
		title: 'a first variant it does not declare',
		population: { ...CAPTURE_SCALES.rehearsal, ...CAPTURE_ARMS.base, first: 'light-390' },
		reason: 'takes its first from them',
	},
	{
		title: 'an empty viewport',
		population: {
			...CAPTURE_SCALES.rehearsal,
			first: 'narrow',
			variants: [{ name: 'narrow', width: 0, height: 320 }],
		},
		reason: 'whole positive viewports',
	},
	{
		title: 'fewer inputs than its fixed files and owner sources',
		population: { ...CAPTURE_SCALES.rehearsal, ...CAPTURE_ARMS.base, inputs: 20 },
		reason: 'needs at least 21 input files; it declares 20',
	},
	{
		title: 'a shared pattern that matches no input',
		population: {
			...CAPTURE_SCALES.rehearsal,
			...CAPTURE_ARMS.veneer,
			inputs: 21,
			shared: CAPTURE_POPULATION_SHARED,
		},
		reason: '["src/filler/**"] match none of its 21 inputs',
	},
])

/**
 * Owns a committed Git workspace written at a population, an accepted registry whose receipts
 * attest every variant of the population, and the in-process integrity engine over it, and stages
 * `capture` runs that frame every destination of every variant.
 *
 * @remarks
 * Each destination reads its part's own source, the population's shared patterns, and the specs.
 * A stage's child is this process: it writes each variant's journal, a one-pixel frame per
 * destination, each variant's final record, and the Vitest JSON report, as a producer writes them.
 */
export class PopulationFixture {
	readonly root: string
	readonly population: CapturePopulation
	readonly options: CaptureIntegrityOptions
	readonly engine: CaptureIntegrityInterface
	readonly #modules: CaptureFixtureModules
	readonly #scratch: ScratchInterface

	/**
	 * Writes and commits the population workspace, then accepts a registry over its variants.
	 *
	 * @throws Thrown when the population writer refuses the population, Git fails, or the engine
	 * refuses the registry; the scratch workspace is released first.
	 */
	constructor(modules: CaptureFixtureModules, population: CapturePopulation) {
		this.#modules = modules
		this.population = population
		this.#scratch = createScratch({ prefix: 'population-' })
		this.root = this.#scratch.path
		try {
			writeCapturePopulation(this.root, population)
			this.#write('.gitignore', 'tmp/\n')
			execFileSync('git', ['init', '--quiet'], { cwd: this.root, windowsHide: true })
			execFileSync('git', ['config', 'core.autocrlf', 'false'], {
				cwd: this.root,
				windowsHide: true,
			})
			execFileSync('git', ['add', '.'], { cwd: this.root, windowsHide: true })
			execFileSync(
				'git',
				[
					'-c',
					'user.name=Population Fixture',
					'-c',
					'user.email=fixture@example.invalid',
					'commit',
					'--quiet',
					'--no-gpg-sign',
					'-m',
					'population',
				],
				{ cwd: this.root, windowsHide: true },
			)
			this.options = {
				root: this.root,
				inputs: CAPTURE_POPULATION_INPUTS,
				directory: CAPTURE_POPULATION_DIRECTORY,
				registry: `${CAPTURE_POPULATION_DIRECTORY}/registry.json`,
				manifest: `${CAPTURE_POPULATION_DIRECTORY}/manifest.json`,
				lookups: `${CAPTURE_POPULATION_DIRECTORY}/lookups.json`,
				portfolios: [
					{ portfolio: 'states', directory: CAPTURE_POPULATION_DIRECTORY, scoped: true },
				],
			}
			this.engine = modules.server.createCaptureIntegrity(this.options)
			const report = `tmp/evidence/${randomUUID()}/report.json`
			const text = JSON.stringify(this.#report(Date.now()))
			this.#write(report, text)
			const inputs = modules.server.readCaptureInputs(this.root, CAPTURE_POPULATION_INPUTS)
			const registry = modules.server.buildCaptureRegistry(
				population.variants.map(({ name }) => ({
					receipt: {
						version: modules.core.CAPTURE_VERSION,
						variant: name,
						time: new Date().toISOString(),
						report: { file: report, digest: createHash('sha256').update(text).digest('hex') },
						inputs,
						declarations: this.#declarations(name),
						registry: this.#destinations(name),
						complete: true,
					},
					report: text,
					outcome: { code: 0, signal: null },
					capped: false,
				})),
			)
			this.#write(this.options.registry, JSON.stringify(registry))
		} catch (error) {
			// A throwing constructor returns no instance, so no caller's finally block can destroy it.
			this.#scratch.destroy()
			throw error
		}
	}

	/**
	 * Builds one `capture` stage over every variant, selecting every owner.
	 *
	 * @returns The stage passed directly to the engine's `stamp` method
	 */
	stage(): CaptureStageOptions {
		const id = randomUUID()
		const report = `tmp/stages/${id}/narrow.json`
		const request: CaptureRequest = {
			version: this.#modules.core.CAPTURE_VERSION,
			id,
			stage: 'narrow',
			pid: process.pid,
			config: 'journey.config.ts',
			command: 'capture',
			selector: 'all',
			variants: this.population.variants.map((variant) => variant.name),
			args: [`--outputFile.json=${resolve(this.root, report)}`],
		}
		const projects = request.variants.map((variant) => ({
			name: `journey:${variant}`,
			variant,
			inputs: CAPTURE_POPULATION_INPUTS,
			record: `${CAPTURE_POPULATION_DIRECTORY}/runs/${id}/narrow/${variant}.json`,
		}))
		return {
			request,
			report,
			projects,
			execute: async () => {
				const start = Date.now()
				const journals = projects.map((project) => ({
					project,
					file: `tmp/journey/runs/${id}/narrow/${project.variant}.txt`,
					text: `# ${project.variant}\ncoverage=complete\nrecord=${project.record}\n`,
				}))
				// File times come from a coarser clock than `Date.now()`, and the engine refuses an output
				// stamped before its snapshot, so the outputs wait for that clock to pass.
				await waitForCondition('the file clock passes the stage start', () =>
					journals.every((journal) => {
						this.#write(journal.file, journal.text)
						const stat = statSync(resolve(this.root, journal.file))
						return stat.mtimeMs >= start && stat.ctimeMs >= start
					}),
				)
				for (const { project, file, text } of journals) {
					const registry = this.#destinations(project.variant)
					for (const destination of registry) this.#write(destination.file, PNG)
					const declarations = this.#declarations(project.variant)
					this.#write(
						project.record,
						JSON.stringify({
							version: this.#modules.core.CAPTURE_VERSION,
							request,
							identity: { id, stage: request.stage, pid: request.pid, config: request.config },
							variant: project.variant,
							time: new Date().toISOString(),
							complete: true,
							reference: false,
							artifact: { file, digest: createHash('sha256').update(text).digest('hex') },
							declarations,
							registry,
							passed: declarations.map((declaration) => declaration.case),
							observed: declarations.flatMap((declaration) => declaration.states),
							entries: registry.map((destination) => ({ ...destination, duration: 1 })),
						}),
					)
				}
				this.#write(report, JSON.stringify(this.#report(start)))
				return { code: 0, signal: null }
			},
		}
	}

	/** Releases the scratch workspace this instance created. */
	destroy(): void {
		this.#scratch.destroy()
	}

	#write(file: string, bytes: string | Uint8Array): void {
		const path = resolve(this.root, file)
		mkdirSync(dirname(path), { recursive: true })
		writeFileSync(path, bytes)
	}

	#declarations(variant: string): readonly CaptureDeclaration[] {
		return buildPopulationCases(this.population).map((entry) => ({
			case: entry.case,
			owner: entry.owner,
			variant,
			eligible: true,
			states: [entry.state],
		}))
	}

	#destinations(variant: string): readonly CaptureDestination[] {
		return buildPopulationCases(this.population).map((entry) => ({
			portfolio: 'states',
			state: entry.state,
			scope: 'pages',
			part: entry.part,
			variant,
			project: `journey:${variant}`,
			file: `${CAPTURE_POPULATION_DIRECTORY}/pages/${entry.state}--${variant}.png`,
			case: entry.case,
			sources: {
				own: [`src/${entry.part}.ts`],
				shared: this.population.shared ?? CAPTURE_POPULATION_SOURCES.shared,
				tests: CAPTURE_POPULATION_SOURCES.tests,
			},
		}))
	}

	// Every case of every variant passes in one file, as one Vitest run reports every project.
	#report(start: number): unknown {
		return {
			success: true,
			numFailedTests: 0,
			numFailedTestSuites: 0,
			startTime: start,
			testResults: [
				{
					name: 'specs/journey.ts',
					status: 'passed',
					startTime: start,
					endTime: Date.now(),
					assertionResults: this.population.variants.flatMap(({ name }) =>
						this.#declarations(name).map((declaration) => ({
							fullName: declaration.case,
							title: declaration.case,
							ancestorTitles: [],
							status: 'passed',
							duration: 1,
							meta: {
								owner: declaration.owner,
								variant: name,
								eligible: true,
								states: declaration.states,
							},
						})),
					),
				},
			],
		}
	}
}

/** Names the integrity operations the population bench reads, in the order a pass calls them. */
export const INTEGRITY_OPERATIONS = Object.freeze(['stamp', 'read', 'check'] as const)

/**
 * Declares the populations the integrity bench reads at each scale, with the calls each reading
 * takes: the base arm's one variant with the fixture's one shared file, and the veneer kind, which
 * runs veneer's four variants over a shared list that matches most inputs.
 */
export const INTEGRITY_POPULATIONS: ReadonlyArray<{
	readonly label: string
	readonly population: CapturePopulation
	readonly iterations: number
}> = Object.freeze(
	Object.entries(CAPTURE_SCALES).flatMap(([scale, size]) => [
		{
			label: `base ${scale}`,
			population: { ...size, ...CAPTURE_ARMS.base },
			iterations: scale === 'full' ? 3 : 10,
		},
		{
			label: `kind ${scale}`,
			population: { ...size, ...CAPTURE_ARMS.veneer, shared: CAPTURE_POPULATION_SHARED },
			iterations: scale === 'full' ? 3 : 10,
		},
	]),
)

/** Creates an inert timed command from its arguments, duration, lines as arrival and text pairs, and exit code. */
export function createCaptureTiming(
	argv: readonly string[],
	duration: number,
	lines: ReadonlyArray<readonly [number, string]>,
	code: number | null = 0,
): CaptureTiming {
	return {
		argv,
		code,
		duration,
		lines: lines.map(([at, text]) => ({ at, text })),
		before: { load: [0.5, 0.82, 0.56], free: 16_143_634_432 },
		after: { load: [0.54, 0.83, 0.56], free: 15_918_194_688 },
		evidence: code === 0 ? '' : 'Capture refused the selection',
	}
}

/**
 * Holds an inert six-command pass shaped on run x1's recorded lines, with frames read over two
 * stages, so each phase's sum can be derived by hand.
 */
export const CAPTURE_PASS_FIXTURE: readonly CaptureTiming[] = Object.freeze([
	createCaptureTiming(['registry'], 5283, [
		[97, 'pid=101'],
		[
			712,
			'registry registry: narrow; all; report=/w/tmp/capture/runs/a/registry.json; records=tmp/captures/states/runs/a/registry/<variant>.json',
		],
		[715, 'pid=102'],
		[1639, ' RUN  v5.1.0 /w'],
		[4950, 'JSON report written to /w/tmp/capture/runs/a/registry.json'],
		[5275, 'REGISTRY {"entries":185}'],
	]),
	createCaptureTiming(['journey', 'all'], 6755, [
		[95, 'pid=103'],
		[
			578,
			'journey selected: narrow; all; report=/w/tmp/capture/runs/b/journey-selected.json; records=tmp/captures/states/runs/b/selected/<variant>.json',
		],
		[4585, 'JSON report written to /w/tmp/capture/runs/b/journey-selected.json'],
		[6738, 'INTEGRITY {"command":"journey","stage":"selected"}'],
		[6739, 'STAGES {"run":["selected"]}'],
	]),
	createCaptureTiming(['frames', 'all'], 9000, [
		[
			600,
			'capture narrow: light-390; all; report=/w/tmp/capture/runs/c/capture-narrow.json; records=tmp/captures/states/runs/c/narrow/<variant>.json',
		],
		[3000, 'JSON report written to /w/tmp/capture/runs/c/capture-narrow.json'],
		[4000, 'INTEGRITY {"command":"capture","stage":"narrow"}'],
		[
			4100,
			'capture rest: light-1280, dark-1280; all; report=/w/tmp/capture/runs/c/capture-rest.json; records=tmp/captures/states/runs/c/rest/<variant>.json',
		],
		[8000, 'JSON report written to /w/tmp/capture/runs/c/capture-rest.json'],
		[8900, 'INTEGRITY {"command":"capture","stage":"rest"}'],
	]),
	createCaptureTiming(['stale', 'all'], 1081, [
		[74, 'pid=104'],
		[1073, 'INTEGRITY {"command":"stale"}'],
	]),
	createCaptureTiming(['preflight', 'all', '--checks', 'checks.ts'], 9050, [
		[9030, 'READER {"issues":[]}'],
	]),
	createCaptureTiming(['sheets', 'all', '--checks', 'checks.ts', '--output', 'tmp/sheets'], 23810, [
		[23790, 'SHEETS {"issues":[]}'],
	]),
])

/** Lists timed commands the span reader refuses, each with the reason its refusal names. */
export const CAPTURE_SPAN_REFUSALS: ReadonlyArray<{
	readonly title: string
	readonly timing: CaptureTiming
	readonly reason: string
}> = Object.freeze([
	{
		title: 'a failed command',
		timing: createCaptureTiming(['stale', 'all'], 600, [[500, 'INTEGRITY {}']], 1),
		reason: 'exited 1, so it is no reading: Capture refused the selection',
	},
	{
		title: 'a command a signal ended',
		timing: createCaptureTiming(['stale', 'all'], 600, [[500, 'INTEGRITY {}']], null),
		reason: 'exited null',
	},
	{
		title: 'a command a pass does not read',
		timing: createCaptureTiming(['progress'], 600, [[500, 'INTEGRITY {}']]),
		reason: 'names no command a pass reads',
	},
	{
		title: 'a command with no arguments',
		timing: createCaptureTiming([], 600, []),
		reason: 'names no command a pass reads',
	},
	{
		title: 'a non-finite duration',
		timing: createCaptureTiming(['stale', 'all'], Number.NaN, [[500, 'INTEGRITY {}']]),
		reason: 'no finite positive duration',
	},
	{
		title: 'a zero duration',
		timing: createCaptureTiming(['stale', 'all'], 0, []),
		reason: 'no finite positive duration',
	},
	{
		title: 'a line after the exit',
		timing: createCaptureTiming(['stale', 'all'], 600, [[700, 'INTEGRITY {}']]),
		reason: 'a line timed outside its run or out of order',
	},
	{
		title: 'a line before the spawn',
		timing: createCaptureTiming(['stale', 'all'], 600, [[-1, 'INTEGRITY {}']]),
		reason: 'a line timed outside its run or out of order',
	},
	{
		title: 'lines out of arrival order',
		timing: createCaptureTiming(['stale', 'all'], 600, [
			[500, 'pid=1'],
			[400, 'INTEGRITY {}'],
		]),
		reason: 'a line timed outside its run or out of order',
	},
	{
		title: 'no closing line',
		timing: createCaptureTiming(['preflight', 'all'], 600, [[500, 'pid=1']]),
		reason: 'printed no READER line',
	},
	{
		title: 'a staged command with no stage line',
		timing: createCaptureTiming(['journey', 'all'], 600, [[500, 'INTEGRITY {}']]),
		reason: 'printed its stage lines out of order: close',
	},
	{
		title: 'a report line before its stage line',
		timing: createCaptureTiming(['journey', 'all'], 600, [
			[100, 'JSON report written to /w/report.json'],
			[200, 'journey selected: narrow; all; report=/w/report.json; records=/w/runs'],
			[500, 'INTEGRITY {}'],
		]),
		reason: 'out of order: report stage close',
	},
	{
		title: 'a stage with no report line',
		timing: createCaptureTiming(['journey', 'all'], 600, [
			[200, 'journey selected: narrow; all; report=/w/report.json; records=/w/runs'],
			[500, 'INTEGRITY {}'],
		]),
		reason: 'out of order: stage close',
	},
	{
		title: 'a later stage with no closing line',
		timing: createCaptureTiming(['frames', 'all'], 900, [
			[100, 'capture narrow: narrow; all; report=/w/narrow.json; records=/w/runs'],
			[300, 'JSON report written to /w/narrow.json'],
			[400, 'INTEGRITY {}'],
			[500, 'capture rest: wide; all; report=/w/rest.json; records=/w/runs'],
			[800, 'JSON report written to /w/rest.json'],
		]),
		reason: 'out of order: stage report close stage report',
	},
])

/** Lists passes the phase reader refuses, each with the reason its refusal names. */
export const CAPTURE_PHASE_REFUSALS: ReadonlyArray<{
	readonly title: string
	readonly timings: readonly CaptureTiming[]
	readonly reason: string
}> = Object.freeze([
	{ title: 'an empty pass', timings: [], reason: 'A pass with no command is no reading' },
	{
		title: 'a sheets command with no preflight command',
		timings: CAPTURE_PASS_FIXTURE.filter((timing) => timing.argv[0] !== 'preflight'),
		reason: 'this pass holds 0',
	},
	{
		title: 'a sheets command with two preflight commands',
		timings: [
			...CAPTURE_PASS_FIXTURE,
			createCaptureTiming(['preflight', 'all'], 9000, [[8990, 'READER {}']]),
		],
		reason: 'this pass holds 2',
	},
	{
		title: 'a sheets run shorter than its preflight run',
		timings: [
			createCaptureTiming(['preflight', 'all'], 9000, [[8990, 'READER {}']]),
			createCaptureTiming(['sheets', 'all'], 8000, [[7990, 'SHEETS {}']]),
		],
		reason: 'leaves no compose reading: -1000 ms',
	},
	{
		title: 'a pass holding a failed command',
		timings: [
			...CAPTURE_PASS_FIXTURE,
			createCaptureTiming(['stale', 'all'], 600, [[500, 'INTEGRITY {}']], 1),
		],
		reason: 'exited 1',
	},
])

/** Lists the six commands of one capture pass, in the order the cost map's run x1 read them. */
export const CAPTURE_PASS: ReadonlyArray<readonly string[]> = Object.freeze([
	['registry'],
	['journey', 'all'],
	['frames', 'all'],
	['stale', 'all'],
	['preflight', 'all', '--checks', 'checks.ts'],
	['sheets', 'all', '--checks', 'checks.ts', '--output', 'tmp/sheets'],
])

/**
 * Bounds one bench arm, in milliseconds. Run x1 read 67.9 s for the base arm at full scale. The
 * veneer arm is unmeasured; the cost map derives about 93 s for one preflight decode at its
 * viewports, which a pass pays twice, beside about 42 s of screenshots, so the bound takes 15
 * minutes. The lane's cap stops a run sooner.
 */
export const CAPTURE_BENCH_TIMEOUT = 900_000

/** Names the phases a capture pass divides into. */
export const CAPTURE_PHASES = Object.freeze([
	'discovery',
	'execution',
	'integrity',
	'image',
	'compose',
] as const)

/** Names one phase of a capture pass. */
export type CapturePhase = (typeof CAPTURE_PHASES)[number]

/** Records one capture stdout line with its arrival, in milliseconds after the spawn. */
export interface CaptureTimedLine {
	readonly at: number
	readonly text: string
}

/** Records the host's load averages and free memory in bytes at one moment. */
export interface CaptureHostLoad {
	readonly load: readonly number[]
	readonly free: number
}

/** Records one timed capture command: its arguments, exit, duration, lines, host load, and stderr tail. */
export interface CaptureTiming {
	readonly argv: readonly string[]
	readonly code: number | null
	readonly duration: number
	readonly lines: readonly CaptureTimedLine[]
	readonly before: CaptureHostLoad
	readonly after: CaptureHostLoad
	readonly evidence: string
}

/** Records one span of a command's run, in milliseconds after its spawn, and the phase it belongs to. */
export interface CaptureSpan {
	readonly phase: CapturePhase
	readonly start: number
	readonly end: number
}

/** Names the report line that closes a capture command, and the phase its whole run reads as when its lines mark no stage. */
export interface CaptureCommandLines {
	readonly close: string
	readonly whole?: CapturePhase
}

/**
 * Names, per capture command, the report line that closes it and the phase a command without stage
 * lines reads as. Stale prints its discovery and integrity check as one span, preflight its
 * discovery, check, decode, and thumbnails, and sheets that whole preflight check before it
 * composes.
 */
export const CAPTURE_COMMAND_LINES: Readonly<Record<string, CaptureCommandLines>> = Object.freeze({
	registry: { close: 'REGISTRY' },
	journey: { close: 'INTEGRITY' },
	frames: { close: 'INTEGRITY' },
	stale: { close: 'INTEGRITY', whole: 'integrity' },
	preflight: { close: 'READER', whole: 'image' },
	sheets: { close: 'SHEETS', whole: 'compose' },
})

/** Matches the line capture prints when it opens a stage, before it spawns the stage's Vitest. */
export const CAPTURE_STAGE_LINE = /^\S+ \S+: .+; report=.+; records=/u

/** Opens the line Vitest prints after it writes a stage's JSON report. */
export const CAPTURE_REPORT_LINE = 'JSON report written to '

/**
 * Divides one timed command into phase spans from its lines.
 *
 * @remarks
 * Discovery runs from the spawn to the first stage line, execution from a stage line to its
 * Vitest report line, and integrity from that report line to the command's closing report line;
 * the gap before a later stage is execution, and the last span closes at the exit. A command whose
 * lines mark no stage reads as one span of its `whole` phase.
 *
 * Thrown when the command is not one the pass reads, exited other than 0, carries no finite positive
 * duration, carries a line timed outside its run or out of order, or printed no closing line or its
 * stage lines out of order.
 */
export function extractCaptureSpans(timing: CaptureTiming): readonly CaptureSpan[] {
	const { argv, code, duration, lines } = timing
	const [command = ''] = argv
	const label = `capture ${argv.join(' ')}`
	const known = Object.hasOwn(CAPTURE_COMMAND_LINES, command)
		? CAPTURE_COMMAND_LINES[command]
		: undefined
	if (known === undefined) throw new Error(`${label} names no command a pass reads`)
	if (code !== 0)
		throw new Error(`${label} exited ${String(code)}, so it is no reading: ${timing.evidence}`)
	if (!Number.isFinite(duration) || duration <= 0)
		throw new Error(`${label} carries no finite positive duration: ${String(duration)}`)
	if (
		lines.some(
			(line, index) =>
				!Number.isFinite(line.at) || line.at < (lines[index - 1]?.at ?? 0) || line.at > duration,
		)
	)
		throw new Error(`${label} carries a line timed outside its run or out of order`)
	if (!lines.some((line) => line.text.startsWith(`${known.close} `)))
		throw new Error(`${label} printed no ${known.close} line`)
	if (known.whole !== undefined) return [{ phase: known.whole, start: 0, end: duration }]
	const marks = lines.flatMap((line) =>
		CAPTURE_STAGE_LINE.test(line.text)
			? [{ mark: 'stage', at: line.at }]
			: line.text.startsWith(CAPTURE_REPORT_LINE)
				? [{ mark: 'report', at: line.at }]
				: line.text.startsWith(`${known.close} `)
					? [{ mark: 'close', at: line.at }]
					: [],
	)
	const order = marks.map((entry) => entry.mark).join(' ')
	if (
		order !==
		Array.from({ length: Math.max(1, marks.length / 3) }, () => 'stage report close').join(' ')
	)
		throw new Error(`${label} printed its stage lines out of order: ${order}`)
	return marks.map((entry, index): CaptureSpan => ({
		phase: entry.mark === 'close' ? 'integrity' : index === 0 ? 'discovery' : 'execution',
		start: marks[index - 1]?.at ?? 0,
		end: index === marks.length - 1 ? duration : entry.at,
	}))
}

/** Sums the milliseconds of every span of one phase. */
export function sumCaptureSpans(spans: readonly CaptureSpan[], phase: CapturePhase): number {
	return spans
		.filter((span) => span.phase === phase)
		.reduce((total, span) => total + span.end - span.start, 0)
}

/**
 * Computes the milliseconds a pass spends in each phase.
 *
 * @remarks
 * A sheets command repeats the preflight check before it composes, so the pass reads that part of
 * each sheets run as the pass's one preflight run, and moves it from compose to image work.
 *
 * Thrown when the pass holds no command, when a command is refused by `extractCaptureSpans`, when
 * a sheets command has no single preflight command beside it, or when a sheets run is shorter than
 * that preflight run.
 */
export function computeCapturePhases(
	timings: readonly CaptureTiming[],
): Readonly<Record<CapturePhase, number>> {
	if (timings.length === 0) throw new Error('A pass with no command is no reading')
	const spans = timings.flatMap((timing) => extractCaptureSpans(timing))
	const checks = timings.filter((timing) => timing.argv[0] === 'preflight')
	const sheets = timings.filter((timing) => timing.argv[0] === 'sheets').length
	const [check] = checks
	if (sheets > 0 && (checks.length !== 1 || check === undefined))
		throw new Error(
			`A sheets command repeats the preflight check, so its pass reads one preflight command; this pass holds ${String(checks.length)}`,
		)
	const repeated = sheets * (check?.duration ?? 0)
	const compose = sumCaptureSpans(spans, 'compose') - repeated
	if (compose < 0)
		throw new Error(
			`A sheets run shorter than its preflight run leaves no compose reading: ${String(compose)} ms`,
		)
	return {
		discovery: sumCaptureSpans(spans, 'discovery'),
		execution: sumCaptureSpans(spans, 'execution'),
		integrity: sumCaptureSpans(spans, 'integrity'),
		image: sumCaptureSpans(spans, 'image') + repeated,
		compose,
	}
}

/**
 * Renders a pass as a Markdown table: one row per command with its phase spans, integrity per
 * stage, 1-minute load before and after, and free memory, then the pass row with each phase's share.
 */
export function renderCapturePass(timings: readonly CaptureTiming[]): string {
	const phases = computeCapturePhases(timings)
	const total = timings.reduce((sum, timing) => sum + timing.duration, 0)
	const rows = timings.map((timing) => {
		const spans = extractCaptureSpans(timing)
		return [
			timing.argv.join(' '),
			Math.round(timing.duration),
			...CAPTURE_PHASES.map((phase) => Math.round(sumCaptureSpans(spans, phase))),
			spans
				.filter((span) => span.phase === 'integrity')
				.map((span) => Math.round(span.end - span.start))
				.join(' + '),
			`${timing.before.load[0]?.toFixed(2) ?? '?'} to ${timing.after.load[0]?.toFixed(2) ?? '?'}`,
			`${Math.round(timing.before.free / 1_048_576)} to ${Math.round(timing.after.free / 1_048_576)}`,
		].join(' | ')
	})
	return [
		`| command | total ms | ${CAPTURE_PHASES.join(' | ')} | integrity per stage | load 1 min | free MB |`,
		`| ${Array.from({ length: CAPTURE_PHASES.length + 5 }, () => '---').join(' | ')} |`,
		...rows.map((row) => `| ${row} |`),
		`| pass | ${Math.round(total)} | ${CAPTURE_PHASES.map((phase) => `${Math.round(phases[phase])} (${((phases[phase] / total) * 100).toFixed(1)}%)`).join(' | ')} | | | |`,
		'',
		'The pass row moves one preflight run from compose to image for each sheets command, because sheets repeats the preflight check.',
	].join('\n')
}

/** Supplies the real source modules from the test host without importing them in plain Node fixture children. */
export interface CaptureFixtureModules {
	readonly core: typeof CaptureCore
	readonly server: typeof CaptureBuild
}

/**
 * Owns a real isolated Git workspace, producer children, and the engine under test.
 *
 * @remarks
 * The producer is a plain Node child that writes the reporter, the final records, and the frames
 * from inert fixture data. It validates nothing the engine owns, so every refusal the tests read
 * comes from the engine.
 */
export class IntegrityFixture {
	readonly modules: CaptureFixtureModules
	readonly root: string
	readonly options: CaptureIntegrityOptions
	readonly engine: CaptureIntegrityInterface
	readonly #scratch: ScratchInterface
	readonly #imports: CaptureReceiptInput[] = []

	/**
	 * Creates the passing baseline used beside every filesystem and record control.
	 *
	 * @returns A caller-owned fixture with actual successful child stamps
	 */
	static async current(modules: CaptureFixtureModules): Promise<IntegrityFixture> {
		const fixture = new IntegrityFixture(modules)
		try {
			fixture.seed()
			await fixture.capture()
			return fixture
		} catch (error) {
			fixture.destroy()
			throw error
		}
	}

	/**
	 * Creates a private committed Git workspace holding the fixture's sources.
	 *
	 * @param parent - The directory the scratch workspace sits in. Default: the host's temporary directory
	 * @param source - A workspace to copy whole, Git history and evidence included, in place of new sources
	 */
	constructor(modules: CaptureFixtureModules, parent?: string, source?: string) {
		this.modules = modules
		if (parent !== undefined) mkdirSync(parent, { recursive: true })
		this.#scratch = createScratch({
			prefix: 'integrity-',
			...(parent === undefined ? {} : { parent }),
		})
		this.root = this.#scratch.path
		try {
			if (source === undefined) {
				for (const path of [
					'src/mail/view.ts',
					'src/board/view.ts',
					'src/shared/theme.ts',
					'behavior/journeys.ts',
				])
					this.write(path, `// ${path}\n`)
				this.write('outside.ts', '// deliberately outside the bounded inputs\n')
				this.write('fixture with spaces.config.ts', 'export default {}\n')
				this.write('.gitignore', 'tmp/\n')
				execFileSync('git', ['init', '--quiet'], { cwd: this.root, windowsHide: true })
				execFileSync('git', ['config', 'core.autocrlf', 'false'], {
					cwd: this.root,
					windowsHide: true,
				})
				execFileSync('git', ['add', '.'], { cwd: this.root, windowsHide: true })
				execFileSync(
					'git',
					[
						'-c',
						'user.name=Integrity Fixture',
						'-c',
						'user.email=fixture@example.invalid',
						'commit',
						'--quiet',
						'--no-gpg-sign',
						'-m',
						'fixture',
					],
					{ cwd: this.root, windowsHide: true },
				)
			} else cpSync(source, this.root, { recursive: true })
			this.options = {
				root: this.root,
				inputs: INPUTS,
				directory: 'tmp/captures/states',
				registry: 'tmp/captures/states/registry.json',
				manifest: 'tmp/captures/states/manifest.json',
				lookups: 'tmp/captures/states/lookups.json',
				portfolios: PORTFOLIOS,
			}
			this.engine = this.modules.server.createCaptureIntegrity(this.options)
		} catch (error) {
			// A throwing constructor returns no instance, so no caller's finally block can destroy it.
			this.#scratch.destroy()
			throw error
		}
	}

	/** Lists every complete-run receipt the producer imported, in the order it seeded them. */
	get imports(): readonly CaptureReceiptInput[] {
		return this.#imports
	}

	/**
	 * Writes exact bytes within the owned scratch tree.
	 *
	 * @param file - The fixture-relative path
	 * @param bytes - The desired bytes
	 */
	write(file: string, bytes: string | Uint8Array): void {
		const path = resolve(this.root, file)
		mkdirSync(dirname(path), { recursive: true })
		writeFileSync(path, bytes)
	}

	/**
	 * Reads exact bytes without decoding or normalizing them.
	 *
	 * @param file - The fixture-relative path
	 * @returns The original bytes
	 */
	read(file: string): Buffer {
		return readFileSync(resolve(this.root, file))
	}

	/**
	 * Reads the native glob population through a separate SHA-256 implementation.
	 *
	 * @returns Exact file membership and byte hashes
	 */
	hashes(): Readonly<Record<string, string>> {
		return Object.fromEntries(
			globSync([...INPUTS], { cwd: this.root })
				.map((file) => file.replaceAll('\\', '/'))
				.filter((file) => statSync(resolve(this.root, file)).isFile())
				.toSorted()
				.map((file) => [file, createHash('sha256').update(this.read(file)).digest('hex')]),
		)
	}

	/**
	 * Runs an actual producer child and imports its complete report and raw declarations.
	 *
	 * @param options - The complete variants and optional separate portfolio or collision control
	 * @throws Thrown when the producer fails or the bounded inputs drift while it runs.
	 */
	seed(options: FixtureSeed = {}): void {
		const variants = options.variants ?? VARIANTS
		const id = randomUUID()
		const report = `tmp/evidence/${id}/report.json`
		const records = Object.fromEntries(
			variants.map((variant) => [variant, `tmp/evidence/${id}/${variant}.json`]),
		)
		const inputs = this.hashes()
		const outcome = this.execute({
			...options,
			variants,
			report,
			records,
			capture: options.vue ?? false,
		})
		if (outcome.code !== 0 || outcome.signal !== null)
			throw new Error('Complete fixture producer failed')
		if (JSON.stringify(inputs) !== JSON.stringify(this.hashes()))
			throw new Error('Fixture inputs drifted while seeding')
		const text = this.read(report).toString('utf8')
		const receipts: readonly CaptureReceipt[] = variants.map((variant) => {
			const run: unknown = parseJSON(this.read(records[variant] ?? '').toString('utf8'))
			if (!this.modules.core.isCaptureRun(run)) throw new Error('Invalid complete fixture record')
			return {
				version: this.modules.core.CAPTURE_VERSION,
				variant,
				time: run.time,
				report: { file: report, digest: createHash('sha256').update(text).digest('hex') },
				inputs,
				declarations: run.declarations,
				registry: run.registry,
				complete: run.complete,
			}
		})
		const imports = receipts.map((receipt) => ({ receipt, report: text, outcome, capped: false }))
		this.#imports.push(...imports)
		// Collision controls deliberately bypass the importer so check() sees the malformed external population.
		const raw: Pick<CaptureRegistry, 'version' | 'receipts' | 'entries'> = {
			version: this.modules.core.CAPTURE_VERSION,
			receipts,
			entries: receipts.flatMap((receipt) => receipt.registry),
		}
		const registry = options.duplicate
			? { ...raw, digest: this.modules.server.computeRegistryDigest(raw) }
			: this.modules.server.buildCaptureRegistry(imports)
		this.write(
			`tmp/captures/${options.vue ? 'vue' : 'states'}/registry.json`,
			JSON.stringify(registry),
		)
	}

	/**
	 * Builds a complete stage contract without running it, for boundary mutations.
	 *
	 * @param options - The selected work and optional producer fault
	 * @returns The stage passed directly to the engine
	 */
	stage(options: FixtureStage = {}): CaptureStageOptions {
		const id = randomUUID()
		const variants = options.variants ?? ['light-390']
		const stage = options.command === 'journey' ? 'selected' : 'narrow'
		const report = `tmp/stages/${id}/${stage}.json`
		const request: CaptureRequest = {
			version: this.modules.core.CAPTURE_VERSION,
			id,
			stage,
			pid: process.pid,
			config: 'fixture with spaces.config.ts',
			command: options.command ?? 'capture',
			selector: options.selector ?? 'all',
			...(options.case === undefined ? {} : { case: options.case }),
			...(options.state === undefined ? {} : { state: options.state }),
			variants,
			args: [`--outputFile.json=${resolve(this.root, report)}`],
		}
		const projects = variants.map((variant) => ({
			name: `journey:${variant}`,
			variant,
			inputs: INPUTS,
			record: `tmp/captures/states/runs/${id}/${stage}/${variant}.json`,
		}))
		const input: FixtureWrite = {
			...(options.ending === undefined ? {} : { ending: options.ending }),
			request,
			variants,
			report,
			capture: request.command === 'capture',
			...(options.fault === undefined ? {} : { fault: options.fault }),
			...(options.picture === undefined ? {} : { picture: options.picture }),
			...(options.population === undefined ? {} : { population: options.population }),
			...(options.journal === undefined ? {} : { journal: options.journal }),
			records: Object.fromEntries(projects.map((project) => [project.variant, project.record])),
		}
		return {
			request,
			report,
			projects,
			...(options.signal === undefined ? {} : { signal: options.signal }),
			execute: async () => this.execute(input),
		}
	}

	/**
	 * Executes the engine over a fresh external child.
	 *
	 * @param options - The selected work and optional producer fault
	 * @returns The engine's committed result
	 */
	async capture(options: FixtureStage = {}): Promise<CaptureStageResult> {
		return this.engine.stamp(this.stage(options))
	}

	/**
	 * Executes the protocol producer without replacing any engine operation.
	 *
	 * @param input - The child transport
	 * @returns The actual child exit and signal
	 * @throws Thrown when the child cannot start, or fails without an injected fault that explains it.
	 */
	execute(input: FixtureWrite): CaptureExecutionResult {
		const file = `tmp/fixture-input-${randomUUID()}.json`
		this.write(file, JSON.stringify(input))
		const child = spawnSync(
			process.execPath,
			[resolve(import.meta.dirname, 'fixtures/capture/Writer.ts'), resolve(this.root, file)],
			{
				cwd: this.root,
				windowsHide: true,
				encoding: 'utf8',
				timeout: 15000,
			},
		)
		if (child.error !== undefined) throw child.error
		if (child.status !== 0 && input.fault !== 'failed-child' && input.fault !== 'signal')
			throw new Error(child.stderr)
		return { code: child.status, signal: child.signal }
	}

	/** Releases the scratch workspace this instance created. */
	destroy(): void {
		this.#scratch.destroy()
	}
}

/**
 * Owns an integrity workspace that also holds a wrapper and a Vitest stand-in, and runs the real
 * runner, the real engine, and the registry refresh over it in this process.
 *
 * @remarks
 * The runner and the engine are the subjects, so both run here for real with their output captured
 * through the writers. The producer is a real Node child that writes real files and the wrapper is a
 * real module that Vite loads from the workspace. Nothing stands in for the engine.
 */
export class ComposedFixture extends IntegrityFixture {
	/** Holds the workspace-relative wrapper path the workspace carries and its runs load. */
	readonly config: string
	/** Holds the workspace-relative request directory the stand-in reads and the runs write. */
	readonly requests: string

	/**
	 * Creates the committed workspace and writes the wrapper and the Vitest stand-in it spawns.
	 *
	 * @param options - The wrapper path and request directory to use in place of the fixture's own, as
	 * an executable's built-in defaults need, the variant the wrapper stages alone first, whether
	 * to commit the wrapper as the Git baseline for changed-selection proofs, and a composed workspace
	 * to copy whole, whose wrapper is rewritten for this root
	 */
	constructor(
		modules: CaptureFixtureModules,
		options: {
			readonly config?: string
			readonly requests?: string
			readonly first?: string
			readonly committed?: boolean
			readonly source?: string
		} = {},
	) {
		super(modules, undefined, options.source)
		this.config = options.config ?? READER_CONFIG
		this.requests = options.requests ?? COMPOSED_REQUESTS
		try {
			this.write(this.config, createComposedWrapper(this.root, options.first))
			this.write('node_modules/vitest/vitest.mjs', createStandIn())
			this.write('node_modules/vitest/package.json', JSON.stringify({ version: '5.1.0' }))
			if (options.committed) {
				execFileSync('git', ['add', '--', this.config], { cwd: this.root, windowsHide: true })
				execFileSync(
					'git',
					[
						'-c',
						'user.name=Fixture',
						'-c',
						'user.email=fixture@example.invalid',
						'commit',
						'--quiet',
						'--no-gpg-sign',
						'-m',
						'wrapper baseline',
					],
					{ cwd: this.root, windowsHide: true },
				)
			}
		} catch (error) {
			// A throwing constructor returns no instance, so no caller's finally block can destroy it.
			this.destroy()
			throw error
		}
	}

	/** Lists the requests observed by actual execution children, excluding discovery. */
	get stages(): readonly CaptureRequest[] {
		const file = resolve(this.root, 'tmp/stage-children.jsonl')
		if (!existsSync(file)) return []
		return readFileSync(file, 'utf8')
			.split(/\r\n|\n/u)
			.filter((line) => line !== '')
			.map((line) => {
				const request: unknown = parseJSON(line)
				if (!this.modules.core.isCaptureRequest(request))
					throw new Error('Invalid recorded stage request')
				return request
			})
	}

	/**
	 * Runs one runner command over the workspace with the real engine.
	 *
	 * @param command - The runner command
	 * @param argv - The command line after the subcommand
	 * @param options - The environment, how to interrupt once the child is up, and the discovery deadline
	 * @returns The exit and what the runner printed
	 */
	async run(
		command: CaptureCommand,
		argv: readonly string[],
		options: ComposedExecution = {},
	): Promise<ComposedRun> {
		const { createCaptureRunner } = this.modules.server
		const stdout: string[] = []
		const stderr: string[] = []
		const code = await this.#watch(
			async () =>
				await createCaptureRunner({
					command,
					root: this.root,
					config: this.config,
					requests: this.requests,
					argv,
					stdout: (text) => stdout.push(text),
					stderr: (text) => stderr.push(text),
					...(options.deadline === undefined ? {} : { deadline: options.deadline }),
				}).execute(),
			options,
		)
		return { code, stdout: stdout.join(''), stderr: stderr.join('') }
	}

	/**
	 * Runs the registry refresh over the workspace.
	 *
	 * @param argv - The command line after the subcommand
	 * @param options - The environment, how to interrupt once the child is up, and the discovery deadline
	 * @returns The exit and what the refresh printed
	 */
	async refresh(
		argv: readonly string[] = [],
		options: ComposedExecution = {},
	): Promise<ComposedRun> {
		const { createCaptureRegistrar } = this.modules.server
		const stdout: string[] = []
		const stderr: string[] = []
		const code = await this.#watch(
			async () =>
				await createCaptureRegistrar({
					root: this.root,
					config: this.config,
					requests: this.requests,
					argv,
					stdout: (text) => stdout.push(text),
					stderr: (text) => stderr.push(text),
					...(options.deadline === undefined ? {} : { deadline: options.deadline }),
				}).execute(),
			options,
		)
		return { code, stdout: stdout.join(''), stderr: stderr.join('') }
	}

	/**
	 * Reads the process ids the producer reported once its stage child and descendant were up.
	 *
	 * @returns The child and, when it had one, its descendant; empty before the producer reported ready
	 */
	readReady(): readonly number[] {
		const ready = resolve(this.root, 'ready.json')
		if (!existsSync(ready)) return []
		const result: unknown = parseJSON(readFileSync(ready, 'utf8'))
		if (!isRecord(result)) return []
		return [result.pid, result.descendant].filter((pid): pid is number => typeof pid === 'number')
	}

	async #watch(start: () => Promise<number>, options: ComposedExecution): Promise<number> {
		const ready = resolve(this.root, 'ready.json')
		rmSync(ready, { force: true })
		const running = withEnvironment(options.environment ?? {}, start)
		if (options.interrupt !== undefined) {
			await waitForCaptureStatus(ready, ['pid'])
			// A real signal reaches the installed handler only on a POSIX host, so a proof that asks for
			// one runs only there; the emitted signal runs the same handler on every host.
			if (options.interrupt === 'emit') process.emit('SIGINT')
			else process.kill(process.pid, 'SIGINT')
		}
		const code = await running
		const pids = this.readReady()
		if (pids.length > 0)
			await waitForCondition(
				'the producer and its descendant have exited',
				() => pids.every((pid) => !isRunning(pid)),
				{ budget: 20_000 },
			)
		return code
	}
}

/** Carries what one reader execution printed and the exit it returned. */
export interface ReaderRun {
	readonly status: number
	readonly stdout: string
	readonly stderr: string
}

/**
 * Owns an integrity workspace that also holds a wrapper, and runs the real readers over it in this process.
 *
 * @remarks
 * The readers are the subject, so they run here with their output captured through their writers. The
 * producer is still a real Node child writing real files, and the wrapper is a real module that the
 * Vitest stand-in imports when a reader discovers it, so the readers import no Vite.
 */
export class ReaderFixture extends IntegrityFixture {
	/** Creates the committed workspace and writes the wrapper the readers discover and the stand-in that answers. */
	constructor(modules: CaptureFixtureModules) {
		// Vite's environment loader only imports files beneath this checkout; each checks module
		// must also sit inside the consumer root whose containment the reader validates.
		super(modules, resolve(CAPTURE_WORKSPACE_ROOT, 'tmp'))
		try {
			this.write(READER_CONFIG, createReaderWrapper(this.root))
			this.write('node_modules/vitest/vitest.mjs', createStandIn())
			this.write('node_modules/vitest/package.json', JSON.stringify({ version: '5.1.0' }))
			for (const file of [
				'fixture-checks/Checks.ts',
				...READER_CHECK_REFUSALS.map((entry) => entry.file),
			]) {
				const source = resolve(CAPTURE_WORKSPACE_ROOT, 'tests/fixtures/capture', basename(file))
				if (existsSync(source)) this.write(file, readFileSync(source))
			}
		} catch (error) {
			// A throwing constructor returns no instance, so no caller's finally block can destroy it.
			this.destroy()
			throw error
		}
	}

	/**
	 * Runs one reader over the workspace and gathers its output.
	 *
	 * @param command - The reader to run
	 * @param args - The selector and flags after the entry name; the wrapper and artifact directory are added
	 * @returns The exit, the output, and the refusals
	 * @throws Thrown when the contact sheets are requested without an output directory.
	 */
	async run(command: ReaderCommand, args: readonly string[]): Promise<ReaderRun> {
		const stdout: string[] = []
		const stderr: string[] = []
		const parsed = this.modules.server.readCaptureReaderArguments(args, this.root, {
			config: READER_CONFIG,
			journeys: READER_JOURNEYS,
		})
		const reader = buildCaptureReaderWriters(parsed.reader, stdout, stderr)
		if (command === 'preflight') {
			const { createCapturePreflight } = this.modules.server
			const status = await createCapturePreflight(reader).execute()
			return { status, stdout: stdout.join(''), stderr: stderr.join('') }
		}
		if (parsed.output === undefined) throw new Error('Contact sheets require --output')
		const { createCaptureSheets } = this.modules.server
		const status = await createCaptureSheets({ reader, output: parsed.output }).execute()
		return { status, stdout: stdout.join(''), stderr: stderr.join('') }
	}
}

/**
 * Owns a scratch workspace and the invocations created over it, with their output captured.
 *
 * @remarks
 * Each invocation writes through the fixture's two logs, so a proof reads exactly what the
 * invocation reported without replacing any stream.
 */
export class InvocationFixture {
	readonly #modules: CaptureFixtureModules
	readonly scratch: ScratchInterface
	readonly invocation: CaptureInvocation
	readonly stdout: string[] = []
	readonly stderr: string[] = []

	/** Creates the scratch workspace and the first invocation over it. */
	constructor(modules: CaptureFixtureModules) {
		this.#modules = modules
		this.scratch = createScratch({ prefix: 'invocation-' })
		this.invocation = this.next()
	}

	/**
	 * Creates another invocation over the same workspace and output logs.
	 *
	 * @returns A new invocation with its own identity
	 */
	next(
		writers: {
			readonly stdout?: CaptureWriteHandler
			readonly stderr?: CaptureWriteHandler
			readonly terminate?: CaptureChildTerminationHandler
			readonly ownership?: Partial<CaptureOwnershipHost>
		} = {},
	): CaptureInvocation {
		const { CaptureInvocation } = this.#modules.server
		return new CaptureInvocation({
			command: 'journey',
			root: this.scratch.path,
			requests: RUNNER_REQUESTS,
			stdout: writers.stdout ?? this.stdout.push.bind(this.stdout),
			stderr: writers.stderr ?? this.stderr.push.bind(this.stderr),
			...(writers.terminate === undefined ? {} : { terminate: writers.terminate }),
			...(writers.ownership === undefined ? {} : { ownership: writers.ownership }),
		})
	}

	/** Removes the scratch workspace. */
	destroy(): void {
		this.scratch.destroy()
	}
}

/**
 * Runs a short-lived process to its end and returns the process id it held.
 *
 * @returns The id of a process that has exited
 * @throws Thrown when the host spawns no process or still reads the id as running.
 */
export async function readExitedPid(): Promise<number> {
	const entry = resolve(import.meta.dirname, 'fixtures/capture/Reporter.ts')
	const child = spawn(process.execPath, [entry], {
		windowsHide: true,
		stdio: 'ignore',
	})
	await waitForEvent<readonly [number | null, NodeJS.Signals | null]>(
		(receive) => {
			child.once('close', receive)
			return () => child.off('close', receive)
		},
		'the reporter closes',
		{ budget: 20_000 },
	)
	if (child.pid === undefined) throw new Error('The reporter fixture spawned no process')
	if (isRunning(child.pid)) throw new Error('The exited fixture still reads as running')
	return child.pid
}

/**
 * Starts a process that stays alive until stopped and waits until it reports ready.
 *
 * @returns The running process
 */
export async function startSleeper(): Promise<ChildProcess> {
	const entry = resolve(import.meta.dirname, 'fixtures/capture/Sleeper.ts')
	const child = spawn(process.execPath, [entry], {
		windowsHide: true,
		stdio: ['ignore', 'pipe', 'ignore'],
	})
	await waitForEvent<readonly [unknown]>(
		(receive) => {
			child.stdout.once('data', receive)
			return () => child.stdout.off('data', receive)
		},
		'the sleeper is ready',
		{ budget: 20_000 },
	)
	return child
}

/**
 * Starts a holder process that keeps a killed child unreaped, and waits until the child reads as a zombie.
 *
 * @remarks Reads the child's state from the Linux `/proc` process table, so call it only where `/proc/self/stat` exists.
 * The holder exits by itself after 20 s; stop it with `stopFixtureChild` to let the host reap the zombie.
 * @returns The holder process and the zombie's process id
 */
export async function startCaptureZombie(): Promise<{
	readonly holder: ChildProcess
	readonly pid: number
}> {
	const entry = resolve(import.meta.dirname, 'fixtures/capture/Output.ts')
	const holder = spawn(process.execPath, [entry, 'zombie', '20000'], {
		windowsHide: true,
		stdio: ['ignore', 'pipe', 'ignore'],
	})
	const [line] = await waitForEvent<readonly [unknown]>(
		(receive) => {
			holder.stdout.once('data', receive)
			return () => holder.stdout.off('data', receive)
		},
		'the zombie holder reports its child',
		{ budget: 20_000 },
	)
	const pid = Number(/zombie=(\d+)/u.exec(String(line))?.[1])
	if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error('The zombie holder reported no pid')
	await waitForCondition(
		'the killed child reads as a zombie in its process-table status',
		() => readFileSync(`/proc/${String(pid)}/status`, 'utf8').includes('State:\tZ'),
		{ budget: 5_000 },
	)
	return { holder, pid }
}

/**
 * Creates a picture that carries only its geometry, so a proof can state any width and height.
 *
 * @param width - The stated width
 * @param height - The stated height
 * @returns A picture with an empty pixel buffer
 */
export function createCaptureGeometry(width: number, height: number): CapturePicture {
	return { width, height, pixels: new Uint8Array(0) }
}

/**
 * Creates a gray picture whose width, height, and pixel buffer each report every read by name, so a
 * proof can count the reads a composition makes or tell pixel work from geometry reads.
 *
 * @param width - The declared width
 * @param height - The declared height
 * @param read - Runs on each read, with the member read
 * @returns The picture, with a pixel buffer that matches its geometry
 */
export function createCaptureCountedPicture(
	width: number,
	height: number,
	read: (member: keyof CapturePicture) => void,
): CapturePicture {
	const pixels = new Uint8Array(width * height * 3).fill(128)
	return {
		get width() {
			read('width')
			return width
		},
		get height() {
			read('height')
			return height
		},
		get pixels() {
			read('pixels')
			return pixels
		},
	}
}

/**
 * Builds the compose geometries that a contact sheet refuses, one row per refused shape.
 *
 * @param limits - The PNG budget the composite must fit
 * @returns Rows of the shape's name, the pictures, the axis, the gap, and the fault the refusal names
 */
export function buildCaptureComposeRefusals(limits: {
	readonly side: number
	readonly pixels: number
}): ReadonlyArray<readonly [string, readonly CapturePicture[], boolean, number, string]> {
	// Two pictures of this height and the default gap stack past the pixel budget at full side width.
	const tall = Math.floor(limits.pixels / limits.side / 2)
	const rows: ReadonlyArray<
		readonly [string, ReadonlyArray<readonly [number, number]>, boolean, number, string]
	> = [
		[
			'a fractional width',
			[
				[1.5, 1],
				[2, 1],
			],
			false,
			6,
			'pictures[0].width is 1.5',
		],
		[
			'a fractional height',
			[
				[1, 1],
				[1, 0.5],
			],
			true,
			6,
			'pictures[1].height is 0.5',
		],
		['a negative width', [[-1, 1]], false, 6, 'pictures[0].width is -1'],
		['a negative height', [[1, -2]], true, 6, 'pictures[0].height is -2'],
		['a NaN height', [[1, Number.NaN]], false, 6, 'pictures[0].height is NaN'],
		['an infinite width', [[Infinity, 1]], true, 6, 'pictures[0].width is Infinity'],
		[
			'a fractional gap',
			[
				[1, 1],
				[1, 1],
			],
			true,
			0.5,
			'gap is 0.5',
		],
		[
			'a negative gap',
			[
				[1, 1],
				[1, 1],
			],
			false,
			-1,
			'gap is -1',
		],
		['an infinite gap', [[1, 1]], false, Infinity, 'gap is Infinity'],
		[
			'a width past the side limit',
			[[limits.side + 1, 1]],
			false,
			6,
			`pictures[0].width is ${String(limits.side + 1)}`,
		],
		[
			'a composite wider than the side limit',
			[
				[limits.side / 2, 1],
				[limits.side / 2, 1],
			],
			false,
			6,
			`composite is ${String(limits.side + 6)} × 1`,
		],
		[
			'a composite past the pixel budget',
			[
				[limits.side, tall],
				[limits.side, tall],
			],
			true,
			6,
			`composite is ${String(limits.side)} × ${String(tall * 2 + 6)}`,
		],
	]
	return rows.map(([name, sizes, vertical, gap, fault]) => [
		name,
		sizes.map(([width, height]) => createCaptureGeometry(width, height)),
		vertical,
		gap,
		fault,
	])
}

/**
 * Starts a real Vitest run whose progress plugin writes a progress file, and waits until the file
 * records the run's held case as running.
 *
 * @remarks The run uses the threads pool, so its reporter and every worker live in the one process
 * a kill ends. The held case never settles, so the file gains no `end` line while the process runs.
 * @param scratch - The workspace the run's configuration and test file are written to
 * @param file - The progress file, relative to the workspace
 * @returns The Vitest process and its process id
 */
export async function startCaptureProgressWriter(
	scratch: ScratchInterface,
	file: string,
): Promise<{ readonly writer: ChildProcess; readonly pid: number }> {
	scratch.write('package.json', JSON.stringify({ type: 'module' }))
	for (const name of ['vitest', '@orkestrel/test'])
		scratch.link(`node_modules/${name}`, resolve(CAPTURE_WORKSPACE_ROOT, 'node_modules', name))
	scratch.write(
		'held.test.ts',
		"import { it } from 'vitest'\nit('opens board', () => undefined)\nit('holds the run', () => new Promise(() => undefined))\n",
	)
	scratch.write(
		'vite.config.ts',
		"import { createProgressPlugin } from '@orkestrel/test/server'\nexport default { plugins: [createProgressPlugin()], test: { include: ['held.test.ts'], pool: 'threads', testTimeout: 600_000 } }\n",
	)
	const writer = spawn(
		process.execPath,
		[
			CAPTURE_REAL_VITEST,
			'run',
			'--config',
			resolve(scratch.path, 'vite.config.ts'),
			`--outputFile.progress=${resolve(scratch.path, file)}`,
		],
		{ cwd: scratch.path, windowsHide: true, stdio: 'ignore' },
	)
	const controller = new AbortController()
	writer.once('exit', (code, signal) =>
		controller.abort(new Error(`The progress writer exited early (${String(code ?? signal)})`)),
	)
	await waitForCondition(
		'the progress file records the held case as running',
		() => {
			const read = attempt(() => readProgress(resolve(scratch.path, file)))
			return (
				read.success &&
				read.value.some((run) => run.running.some((entry) => entry.name === 'holds the run'))
			)
		},
		{ budget: 60_000, interval: 50, signal: controller.signal },
	)
	const pid = writer.pid
	if (pid === undefined) throw new Error('The progress writer reported no pid')
	return { writer, pid }
}

/**
 * Ends a process a fixture started and waits for its streams to close.
 *
 * @param child - The process to end
 * @param signal - The signal that ends it. Default: `SIGTERM`
 */
export async function stopFixtureChild(
	child: ChildProcess,
	signal: NodeJS.Signals = 'SIGTERM',
): Promise<void> {
	const closed = waitForEvent<readonly [number | null, NodeJS.Signals | null]>(
		(receive) => {
			child.once('close', receive)
			return () => child.off('close', receive)
		},
		'the fixture process closes',
		{ budget: 20_000 },
	)
	child.kill(signal)
	await closed
}

/**
 * Assembles a PNG file from scanlines the caller filtered itself, so a proof controls every byte.
 *
 * @param options - The header fields and the scanlines. Each row opens with its filter byte.
 * `depth` defaults to 8, `color` to 2 (RGB), `interlace` to 0, and `split` to one IDAT chunk.
 * @returns The PNG bytes
 */
export function createPngBytes(options: {
	readonly width: number
	readonly height: number
	readonly rows: ReadonlyArray<readonly number[]>
	readonly depth?: number
	readonly color?: number
	readonly interlace?: number
	readonly split?: boolean
}): Buffer {
	const compressed = deflateSync(Buffer.from(options.rows.flat()))
	const middle = options.split === true ? Math.floor(compressed.length / 2) : compressed.length
	return Buffer.concat([
		Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
		encodeFixtureChunk(
			'IHDR',
			Buffer.concat([
				encodeFixtureWord(options.width),
				encodeFixtureWord(options.height),
				Buffer.from([options.depth ?? 8, options.color ?? 2, 0, 0, options.interlace ?? 0]),
			]),
		),
		encodeFixtureChunk('IDAT', compressed.subarray(0, middle)),
		...(options.split === true ? [encodeFixtureChunk('IDAT', compressed.subarray(middle))] : []),
		encodeFixtureChunk('IEND', Buffer.alloc(0)),
	])
}

/** Adds output logs to the reader options of one fixture call. */
export function buildCaptureReaderWriters(
	reader: CaptureReaderOptions,
	stdout: string[],
	stderr: string[],
): CaptureReaderOptions {
	return {
		...reader,
		stdout: (text) => stdout.push(text),
		stderr: (text) => stderr.push(text),
	}
}

/** Owns the cursor of the deterministic thumbnail noise sequence. */
export class CaptureThumbnailSequence {
	#seed = 12345

	/** Returns the next unsigned sample of the fixture's linear congruential sequence. */
	next(): IteratorYieldResult<number> {
		this.#seed = (this.#seed * 1664525 + 1013904223) >>> 0
		return { value: this.#seed, done: false }
	}
}

/** Signals a fixture's process group and falls back to its root when the group is unavailable. */
export function stopCaptureGroup(pid: number): boolean {
	try {
		process.kill(-pid, 'SIGKILL')
	} catch (error) {
		if (!isError(error) || !('code' in error) || (error.code !== 'ESRCH' && error.code !== 'EPERM'))
			return false
		try {
			process.kill(pid, 'SIGKILL')
		} catch (direct) {
			if (!isError(direct) || !('code' in direct) || direct.code !== 'ESRCH') return false
		}
	}
	return true
}

export function readCaptureSheetIndex(
	fixture: ReaderFixture,
	directory: string,
): Record<string, unknown> {
	const index = parseJSON(fixture.read(`${directory}/index.json`).toString('utf8'))
	if (typeof index !== 'object' || index === null) throw new Error('Missing sheet index')
	return Object.fromEntries(Object.entries(index))
}

export function buildCaptureSheetArguments(command: string, name: string): readonly string[] {
	return command === 'contact-sheets' ? ['--output', `tmp/${name}`] : []
}

export function describeCaptureReaderRun(run: {
	readonly status: number
	readonly stdout: string
	readonly stderr: string
}) {
	return {
		code: run.status,
		failure: run.status === 0 ? undefined : run.stdout + run.stderr,
	}
}

export function readCaptureInvocationId(stdout: string): string {
	return /runs[\\/]([0-9a-f-]{36})[\\/]/u.exec(stdout)?.[1] ?? ''
}

export function readCaptureStageRequest(
	fixture: ComposedFixture,
	stdout: string,
	stage: string,
	variant: string,
) {
	const id = readCaptureInvocationId(stdout)
	const file = `${COMPOSED_DIRECTORY}/runs/${id}/${stage}/${variant}.json`
	const record: unknown = parseJSON(fixture.read(file).toString('utf8'))
	return fixture.modules.core.isCaptureRun(record) ? record.request : undefined
}

export function readCaptureTagFilter(args: readonly string[] = []): string | undefined {
	return args[args.indexOf('--tags-filter') + 1]
}

export function removeCaptureFixtureFile(fixture: ComposedFixture, file: string): void {
	rmSync(resolve(fixture.root, file), { force: true })
}

export function readCaptureChildReceipt(fixture: ComposedFixture): unknown {
	return parseJSON(fixture.read('receipt.json').toString('utf8'))
}

/**
 * Reads the exit and the `NEXT` lines a runner printed on each stream, in printed order.
 *
 * @param run - The exit and what the runner printed
 * @returns The exit and each stream's `NEXT` lines
 */
export function readCaptureRecoveries(run: ComposedRun) {
	return {
		code: run.code,
		stdout: run.stdout.split(/\r\n|\n/u).filter((line) => line.startsWith('NEXT ')),
		stderr: run.stderr.split(/\r\n|\n/u).filter((line) => line.startsWith('NEXT ')),
	}
}

/** Describes one malformed portfolio document: the row title, the file in the portfolio, and its bytes. */
export interface CaptureDocumentFault {
	readonly title: string
	readonly file: string
	readonly text: string
}

/** Lists the malformed manifest and lookup journal documents a frames run refuses by naming the file. */
export const CAPTURE_DOCUMENT_FAULTS: readonly CaptureDocumentFault[] = Object.freeze([
	{ title: 'an unparsable manifest', file: 'manifest.json', text: '{' },
	{ title: 'a schema-invalid manifest', file: 'manifest.json', text: '{"version":2}' },
	{ title: 'a schema-invalid lookup journal', file: 'lookups.json', text: '{"version":2}' },
])

/** Lists the freshness classifications that a frames run over the read selection clears. */
export const CAPTURE_STALE_STATUSES = Object.freeze([
	'stale',
	'drifted',
	'missing',
	'unstamped',
] as const satisfies readonly CaptureStatus[])

/**
 * Edits a composed workspace whose `pages:mail` frames are current, so a reading of them reports the
 * status.
 *
 * @param fixture - The workspace whose frames a capture made current
 * @param status - The classification the reading reports for the first variant's mail screen
 */
export function editCaptureFreshness(
	fixture: ComposedFixture,
	status: (typeof CAPTURE_STALE_STATUSES)[number],
): void {
	const image = `${COMPOSED_DIRECTORY}/pages/mail-screen--${COMPOSED_FIRST}.png`
	switch (status) {
		case 'stale':
			fixture.write('src/mail/view.ts', '// own edit\n')
			return
		case 'drifted':
			fixture.write('src/shared/theme.ts', '// shared edit\n')
			return
		case 'missing':
			removeCaptureFixtureFile(fixture, image)
			return
		case 'unstamped':
			fixture.write(image, fixture.read(`${COMPOSED_DIRECTORY}/pages/mail-screen--dark-390.png`))
	}
}

export function readCaptureRunnerStatuses(stdout: string): readonly unknown[] {
	const line = stdout.split(/\r\n|\n/u).find((entry) => entry.startsWith('INTEGRITY '))
	const result: unknown = parseJSON(line?.slice('INTEGRITY '.length) ?? '')
	return isRecord(result) && Array.isArray(result.entries)
		? result.entries.map((entry: unknown) => (isRecord(entry) ? entry.status : undefined))
		: []
}

/** Lists the conditions of the recovery closure matrix: a shared workspace state, or an event of the first run. */
export const CAPTURE_CLOSURE_CONDITIONS = Object.freeze([
	'absent registry',
	'unauthenticated registry',
	'unparsable registry',
	'lagging registry',
	'unattested variant',
	'stale lookup',
	...CAPTURE_STALE_STATUSES,
	'interrupt in discovery',
	'interrupt in a stage',
	'failed child',
] as const)

/** Names one condition of the recovery closure matrix. */
export type CaptureClosureCondition = (typeof CAPTURE_CLOSURE_CONDITIONS)[number]

/** Lists the portfolio roots a closure cell selects: the primary directory, and the standalone Vue root. */
export const CAPTURE_CLOSURE_ROOTS = Object.freeze(['primary', 'standalone'] as const)

/** Lists the selection flags a closure cell adds after its selector, `none` adding nothing. */
export const CAPTURE_CLOSURE_FLAGS = Object.freeze([
	'none',
	'--state',
	'--case',
	'--variant',
	'--mode',
	'--no-bail',
	'--portfolio',
] as const)

/** Lists the runner commands a closure cell invokes. */
export const CAPTURE_CLOSURE_COMMANDS = Object.freeze(['journey', 'capture', 'stale'] as const)

/** Lists, per command, the selection flags its argument reader refuses as unknown, before any child starts. */
export const CAPTURE_CLOSURE_UNREAD: Readonly<
	Record<(typeof CAPTURE_CLOSURE_COMMANDS)[number], readonly string[]>
> = Object.freeze({
	journey: Object.freeze(['--state', '--portfolio']),
	capture: Object.freeze(['--portfolio']),
	stale: Object.freeze(['--no-bail']),
})

/** Names the declared producing variant the lagging registry never attested. */
export const CAPTURE_CLOSURE_UNATTESTED = 'light-1280'

/** Supplies each closure root's selector and the state, case, and portfolio its selection flags name. */
export const CAPTURE_CLOSURE_SELECTIONS = Object.freeze({
	primary: Object.freeze({
		selector: 'pages:mail',
		state: 'mail-screen',
		case: MAIL,
		portfolio: 'states',
	}),
	standalone: Object.freeze({
		selector: 'vue',
		state: 'vue-home',
		case: 'vue fixture home',
		portfolio: 'vue',
	}),
})

/** Supplies the environment and the interrupt of the first run under each condition that is an event. */
export const CAPTURE_CLOSURE_EXECUTIONS: Readonly<
	Partial<Record<CaptureClosureCondition, ComposedExecution>>
> = Object.freeze({
	'interrupt in discovery': {
		environment: { CAPTURE_PRODUCER_DISCOVERY: 'hang' },
		interrupt: 'emit',
	},
	'interrupt in a stage': { environment: { CAPTURE_PRODUCER_MODE: 'hang' }, interrupt: 'emit' },
	'failed child': { environment: { CAPTURE_PRODUCER_MODE: 'failed-child' } },
})

/**
 * Names the shared workspace states the closure cells copy, each built once.
 *
 * @remarks A run record names its reporter by absolute path, so a copied workspace refuses the
 * stamped evidence of the workspace it copies: a shared state holds a seeded registry and no run.
 */
export const CAPTURE_CLOSURE_STATES = Object.freeze([
	'empty',
	'unauthenticated',
	'unparsable',
	'lagging',
	'seeded',
	'standalone unauthenticated',
	'standalone unparsable',
	'standalone lagging',
	'standalone seeded',
	'standalone missing',
] as const)

/** Names one shared workspace state of the closure matrix. */
export type CaptureClosureState = (typeof CAPTURE_CLOSURE_STATES)[number]

/** Describes one run a closure cell makes in its own copy before its first run, which must pass. */
export interface CaptureClosurePrelude {
	readonly command: CaptureCommand
	readonly argv: readonly string[]
}

/**
 * Describes one closure cell: its axes, its command line, the state it copies, the runs and the edit
 * that put its own copy in its condition, and its first run's events.
 */
export interface CaptureClosureCell {
	readonly title: string
	readonly condition: CaptureClosureCondition
	readonly root: (typeof CAPTURE_CLOSURE_ROOTS)[number]
	readonly flag: (typeof CAPTURE_CLOSURE_FLAGS)[number]
	readonly command: (typeof CAPTURE_CLOSURE_COMMANDS)[number]
	readonly argv: readonly string[]
	readonly state: CaptureClosureState
	readonly preludes: readonly CaptureClosurePrelude[]
	readonly edit?: (typeof CAPTURE_STALE_STATUSES)[number]
	readonly execution?: ComposedExecution
}

/** Names a closure cell the fixture cannot reach, and why. */
export interface CaptureClosureSkip {
	readonly title: string
	readonly reason: string
}

/** Holds every cell of the closure matrix: the cells to run, and the cells skipped with a reason. */
export interface CaptureClosureMatrix {
	readonly cells: readonly CaptureClosureCell[]
	readonly skipped: readonly CaptureClosureSkip[]
}

/**
 * Names why the fixture cannot reach a closure cell.
 *
 * @returns The reason, or `undefined` for a cell the fixture reaches
 */
export function describeCaptureClosureSkip(
	cell: Pick<CaptureClosureCell, 'condition' | 'root' | 'flag' | 'command'>,
): string | undefined {
	const staged = cell.condition === 'interrupt in a stage' || cell.condition === 'failed child'
	if (
		cell.root === 'standalone' &&
		(cell.condition === 'stale lookup' ||
			cell.condition === 'stale' ||
			cell.condition === 'drifted')
	)
		return 'a standalone root has no stamping route, so it holds no stamp or lookup to go stale'
	if (cell.root === 'standalone' && staged) return 'a standalone selection starts no stage child'
	if (cell.command === 'stale' && staged) return 'stale starts no stage child'
	if (
		CAPTURE_CLOSURE_UNREAD[cell.command].includes(cell.flag) &&
		(staged || cell.condition === 'interrupt in discovery')
	)
		return 'the command refuses the flag while it reads its arguments, before any child starts'
	return undefined
}

/**
 * Resolves the shared workspace state a closure cell copies.
 *
 * @returns The state, or `undefined` where the root holds no such state
 */
export function resolveCaptureClosureState(
	condition: CaptureClosureCondition,
	root: (typeof CAPTURE_CLOSURE_ROOTS)[number],
): CaptureClosureState | undefined {
	switch (condition) {
		case 'absent registry':
			return 'empty'
		case 'unauthenticated registry':
			return root === 'primary' ? 'unauthenticated' : 'standalone unauthenticated'
		case 'unparsable registry':
			return root === 'primary' ? 'unparsable' : 'standalone unparsable'
		case 'lagging registry':
		case 'unattested variant':
			return root === 'primary' ? 'lagging' : 'standalone lagging'
		case 'stale lookup':
		case 'stale':
		case 'drifted':
		case 'interrupt in a stage':
		case 'failed child':
			return root === 'primary' ? 'seeded' : undefined
		case 'missing':
			return root === 'primary' ? 'seeded' : 'standalone missing'
		case 'unstamped':
		case 'interrupt in discovery':
			return root === 'primary' ? 'seeded' : 'standalone seeded'
	}
}

/**
 * Lists the runs a primary closure cell makes in its own copy before its first run.
 *
 * @remarks A freshness condition needs current frames to edit, and a stage event under `--state`
 * needs the owner's lookup, or the frames run refuses before its stage starts.
 */
export function resolveCaptureClosurePreludes(
	cell: Pick<CaptureClosureCell, 'condition' | 'root' | 'flag' | 'command'>,
): readonly CaptureClosurePrelude[] {
	if (cell.root === 'standalone') return []
	if (CAPTURE_STALE_STATUSES.some((status) => status === cell.condition))
		return [{ command: 'capture', argv: ['all'] }]
	if (
		(cell.condition === 'interrupt in a stage' || cell.condition === 'failed child') &&
		cell.command === 'capture' &&
		cell.flag === '--state'
	)
		return [{ command: 'journey', argv: [CAPTURE_CLOSURE_SELECTIONS.primary.selector] }]
	return []
}

/**
 * Builds every cell of the recovery closure matrix over its conditions, roots, flags, and commands.
 *
 * @returns The cells the fixture reaches, and each other cell with the reason it is skipped
 */
export function buildCaptureClosureMatrix(): CaptureClosureMatrix {
	const product = CAPTURE_CLOSURE_CONDITIONS.flatMap((condition) =>
		CAPTURE_CLOSURE_ROOTS.flatMap((root) =>
			CAPTURE_CLOSURE_FLAGS.flatMap((flag) =>
				CAPTURE_CLOSURE_COMMANDS.map((command) => {
					const selection = CAPTURE_CLOSURE_SELECTIONS[root]
					const argv = [
						selection.selector,
						...(condition === 'unattested variant'
							? ['--variant', CAPTURE_CLOSURE_UNATTESTED]
							: []),
						...{
							none: [],
							'--state': ['--state', selection.state],
							'--case': ['--case', selection.case],
							'--variant': ['--variant', COMPOSED_FIRST],
							'--mode': ['--mode', 'vue'],
							'--no-bail': ['--no-bail'],
							'--portfolio': ['--portfolio', selection.portfolio],
						}[flag],
					]
					const execution = CAPTURE_CLOSURE_EXECUTIONS[condition]
					const edit = CAPTURE_STALE_STATUSES.find((status) => status === condition)
					return {
						title: `${condition}, ${root} root: ${command === 'capture' ? 'frames' : command} ${argv.join(' ')}`,
						condition,
						root,
						flag,
						command,
						argv,
						state: resolveCaptureClosureState(condition, root),
						preludes: resolveCaptureClosurePreludes({ condition, root, flag, command }),
						reason: describeCaptureClosureSkip({ condition, root, flag, command }),
						...(edit === undefined || root === 'standalone' ? {} : { edit }),
						...(execution === undefined ? {} : { execution }),
					}
				}),
			),
		),
	)
	return {
		cells: product.flatMap(({ reason, state, ...cell }) =>
			reason === undefined && state !== undefined ? [{ ...cell, state }] : [],
		),
		skipped: product.flatMap((cell) =>
			cell.reason === undefined ? [] : [{ title: cell.title, reason: cell.reason }],
		),
	}
}

/**
 * Builds one shared closure state in a fresh composed workspace.
 *
 * @param fixture - The fresh workspace, which this call destroys when the state cannot be built
 * @param state - The state to build
 * @returns The same workspace, holding the state
 * @throws Thrown when a seeding the state needs fails.
 */
export function prepareCaptureClosureState(
	fixture: ComposedFixture,
	state: CaptureClosureState,
): ComposedFixture {
	const lagging = VARIANTS.filter((variant) => variant !== CAPTURE_CLOSURE_UNATTESTED)
	const standalone = state.startsWith('standalone ')
	const registry = `tmp/captures/${standalone ? 'vue' : 'states'}/registry.json`
	try {
		if (state === 'seeded' || state === 'unauthenticated') fixture.seed()
		if (state === 'lagging') fixture.seed({ variants: lagging })
		if (state === 'standalone lagging') fixture.seed({ vue: true, variants: lagging })
		if (
			state === 'standalone seeded' ||
			state === 'standalone missing' ||
			state === 'standalone unauthenticated'
		)
			fixture.seed({ vue: true })
		if (state === 'standalone missing')
			removeCaptureFixtureFile(fixture, `tmp/captures/vue/vue-home--${COMPOSED_FIRST}.png`)
		// A registry whose stated digest names other bytes fails authentication, whatever it holds.
		if (state === 'unauthenticated' || state === 'standalone unauthenticated') {
			const document: unknown = parseJSON(fixture.read(registry).toString('utf8'))
			if (!isRecord(document)) throw new Error('The seeded registry is not a record')
			fixture.write(registry, JSON.stringify({ ...document, digest: '0'.repeat(64) }))
		}
		if (state === 'unparsable' || state === 'standalone unparsable') fixture.write(registry, '{')
		return fixture
	} catch (error) {
		fixture.destroy()
		throw error
	}
}

/**
 * Puts a closure cell's own copy in its condition: runs its preludes, then makes its freshness edit.
 *
 * @param fixture - The cell's own copy, which this call destroys when a prelude fails
 * @param cell - The cell
 * @returns The same workspace, in the cell's condition
 * @throws Thrown when a prelude run does not pass.
 */
export async function prepareCaptureClosureCell(
	fixture: ComposedFixture,
	cell: CaptureClosureCell,
): Promise<ComposedFixture> {
	try {
		for (const prelude of cell.preludes) {
			const run = await fixture.run(prelude.command, prelude.argv)
			if (run.code !== 0)
				throw new Error(`Closure prelude ${prelude.command} failed: ${run.stderr}`)
		}
		if (cell.edit !== undefined) editCaptureFreshness(fixture, cell.edit)
		return fixture
	} catch (error) {
		fixture.destroy()
		throw error
	}
}

/**
 * Builds each closure state once and copies it for every cell, so a cell pays for its own runs alone.
 */
export class CaptureClosureWorkspaces {
	readonly #modules: CaptureFixtureModules
	// A memo of each state's build, written once per state.
	readonly #templates = new Map<CaptureClosureState, ComposedFixture>()

	/** Binds the modules every workspace runs. */
	constructor(modules: CaptureFixtureModules) {
		this.#modules = modules
	}

	/**
	 * Copies the workspace that holds a cell's state, building it on first use, and puts the copy in
	 * the cell's condition.
	 *
	 * @param cell - The cell the copy serves
	 * @returns A caller-owned copy
	 */
	async open(cell: CaptureClosureCell): Promise<ComposedFixture> {
		const known = this.#templates.get(cell.state)
		const template =
			known ?? prepareCaptureClosureState(new ComposedFixture(this.#modules), cell.state)
		if (known === undefined) this.#templates.set(cell.state, template)
		return await prepareCaptureClosureCell(
			new ComposedFixture(this.#modules, { source: template.root }),
			cell,
		)
	}

	/** Removes every state workspace this instance built. */
	destroy(): void {
		for (const template of this.#templates.values()) template.destroy()
		this.#templates.clear()
	}
}

/** Reads one runner command a `NEXT` line names: the runner command or `registry`, and its arguments. */
export interface CaptureNextCommand {
	readonly command: CaptureCommand | 'registry'
	readonly argv: readonly string[]
}

/**
 * Reads a printed `NEXT` command back into its command and arguments, undoing the host shell quoting.
 *
 * @remarks The renderer quotes for the host shell, so this reads PowerShell quoting on Windows and
 * POSIX quoting elsewhere.
 * @param line - The command after `NEXT `
 * @returns The command and its arguments
 * @throws Thrown when the line names no capture command.
 */
export function extractCaptureNextCommand(line: string): CaptureNextCommand {
	const words = [
		...line.matchAll(
			process.platform === 'win32' ? /(?:'(?:[^']|'')*'|[^\s'])+/gu : /(?:'[^']*'|\\'|[^\s'\\])+/gu,
		),
	].map(([word]) =>
		process.platform === 'win32'
			? word.replace(/'((?:[^']|'')*)'/gu, (_match: string, inner: string) =>
					inner.replaceAll("''", "'"),
				)
			: word.replace(
					/'([^']*)'|\\'/gu,
					(_match: string, inner: string | undefined) => inner ?? "'",
				),
	)
	const [program, name, ...argv] = words
	const command =
		name === 'frames'
			? 'capture'
			: name === 'journey' || name === 'stale' || name === 'registry'
				? name
				: undefined
	if (program !== 'capture' || command === undefined)
		throw new Error(`The NEXT line names no capture command: ${line}`)
	return { command, argv }
}

/** Records what one run printed: its exit, its `NEXT` commands, its refusal text, and its freshness classes. */
export interface CaptureClosureOutcome {
	readonly code: number
	readonly next: readonly string[]
	readonly refusal: string
	readonly statuses: readonly CaptureStatus[]
}

/** Records one followed `NEXT` command, its outcome, and how many followed commands led to it. */
export interface CaptureClosureFollow extends CaptureClosureOutcome {
	readonly line: string
	readonly depth: number
}

/** Records one run of a closure cell's invocation: its outcome, and the `NEXT` commands followed after it. */
export interface CaptureClosureStep extends CaptureClosureOutcome {
	readonly follows: readonly CaptureClosureFollow[]
}

/** Bounds how deep the walk follows the `NEXT` lines that a followed command prints. */
export const CAPTURE_CLOSURE_DEPTH = 2

/**
 * Reads what one run printed into the outcome the closure walk compares.
 *
 * @param modules - The modules whose freshness classes narrow the report
 * @param run - The exit and what the run printed
 * @returns The exit, the `NEXT` commands on both streams, the refusal text, and the freshness classes
 */
export function readCaptureClosureOutcome(
	modules: CaptureFixtureModules,
	run: ComposedRun,
): CaptureClosureOutcome {
	const recoveries = readCaptureRecoveries(run)
	return {
		code: run.code,
		next: [...recoveries.stdout, ...recoveries.stderr].map((line) => line.slice('NEXT '.length)),
		refusal: run.stderr
			.split(/\r\n|\n/u)
			.filter((line) => line !== '' && !line.startsWith('NEXT '))
			.join('\n'),
		statuses: readCaptureRunnerStatuses(run.stdout).filter(
			(status): status is CaptureStatus =>
				status === 'current' ||
				modules.core.CAPTURE_STATUS_PRECEDENCE.some((entry) => entry === status),
		),
	}
}

/**
 * Runs each `NEXT` command in order, then the lines a followed command prints when it did not pass.
 *
 * @remarks A passing command prints the complete journey, a next step rather than a recovery, so
 * the walk follows the lines of a followed command that did not pass, to `CAPTURE_CLOSURE_DEPTH`.
 * @param fixture - The cell's own workspace
 * @param lines - The commands to follow
 * @param depth - How many followed commands led to these lines
 * @returns Every followed command with its outcome, in the order it ran
 */
export async function followCaptureClosure(
	fixture: ComposedFixture,
	lines: readonly string[],
	depth: number,
): Promise<readonly CaptureClosureFollow[]> {
	const follows: CaptureClosureFollow[] = []
	for (const line of lines) {
		const next = extractCaptureNextCommand(line)
		const outcome = readCaptureClosureOutcome(
			fixture.modules,
			next.command === 'registry'
				? await fixture.refresh(next.argv)
				: await fixture.run(next.command, next.argv),
		)
		follows.push({ ...outcome, line, depth })
		if (outcome.code !== 0 && outcome.next.length > 0 && depth < CAPTURE_CLOSURE_DEPTH)
			follows.push(...(await followCaptureClosure(fixture, outcome.next, depth + 1)))
	}
	return follows
}

/** Records every run of a closure cell, and whether a run repeated an earlier outcome after its commands ran. */
export interface CaptureClosureTrace {
	readonly steps: readonly CaptureClosureStep[]
	readonly repeated: boolean
}

/** Bounds the reruns of one closure cell, each after the `NEXT` commands its previous run printed. */
export const CAPTURE_CLOSURE_LIMIT = 4

/**
 * Bounds, in milliseconds, one closure cell under full-suite contention.
 * Three `test:src` runs on a 4-core Linux host (2026-11-16) measured the slowest cell at 4.57 s,
 * 5.30 s, and, over the 413-cell matrix, 5.30 s. On a Windows host (2026-11-20), two release
 * chains ran cells past 15 s, and a contended run of the `src:core`, `src:browser`, and `src:server`
 * projects measured the slowest of 414 cells at 11.20 s. The required 2.5× budget is 28.0 s;
 * rounding up to 30 s retains 2.68× headroom.
 */
export const CAPTURE_CLOSURE_TIMEOUT = 30_000

/**
 * Runs a closure cell, follows every `NEXT` line it prints in order, and reruns it until it prints none.
 *
 * @param fixture - The cell's own workspace
 * @param cell - The cell, whose events apply to its first run alone
 * @returns Every run, and whether a run repeated an earlier outcome
 */
export async function executeCaptureClosure(
	fixture: ComposedFixture,
	cell: CaptureClosureCell,
): Promise<CaptureClosureTrace> {
	return await continueCaptureClosure(fixture, cell, [], cell.execution ?? {})
}

/**
 * Runs a closure cell once after its earlier steps, then follows and reruns while it prints `NEXT` lines.
 *
 * @param fixture - The cell's own workspace
 * @param cell - The cell
 * @param steps - The runs so far
 * @param execution - The events of this run
 * @returns Every run, and whether a run repeated an earlier outcome
 */
export async function continueCaptureClosure(
	fixture: ComposedFixture,
	cell: CaptureClosureCell,
	steps: readonly CaptureClosureStep[],
	execution: ComposedExecution,
): Promise<CaptureClosureTrace> {
	const outcome = readCaptureClosureOutcome(
		fixture.modules,
		await fixture.run(cell.command, cell.argv, execution),
	)
	const repeated = steps.some(
		(step) =>
			step.code === outcome.code &&
			step.refusal === outcome.refusal &&
			JSON.stringify(step.next) === JSON.stringify(outcome.next),
	)
	if (
		outcome.code === 0 ||
		outcome.next.length === 0 ||
		repeated ||
		steps.length === CAPTURE_CLOSURE_LIMIT
	)
		return { steps: [...steps, { ...outcome, follows: [] }], repeated }
	const follows = await followCaptureClosure(fixture, outcome.next, 0)
	return await continueCaptureClosure(fixture, cell, [...steps, { ...outcome, follows }], {})
}

/** Names the command the recovery ruling gives a condition: a recovery, or the run's own command. */
export type CaptureClosureCommand = 'registry' | 'journey' | 'frames' | 'own'

/** Pairs a refusal's text with the code and the command the recovery ruling gives its condition. */
export interface CaptureClosureRefusal {
	readonly text: string
	readonly code: CaptureErrorCode
	readonly command?: CaptureClosureCommand
}

/**
 * Lists the refusals a closure run can meet, each with the code and the command the recovery
 * ruling gives its condition, independently of the runner's own code and recovery tables.
 *
 * @remarks The ruling maps a registry condition to the registry refresh and a lookup condition to
 * the owner's journey. An interrupted run and a failed stage child leave their selection
 * unfinished, so the run's own command clears them, whatever the code.
 */
export const CAPTURE_CLOSURE_REFUSALS: readonly CaptureClosureRefusal[] = Object.freeze([
	{ text: "Unknown option '", code: 'USAGE' },
	{ text: 'Unknown scope:', code: 'USAGE' },
	{ text: 'Unknown case;', code: 'USAGE' },
	{ text: 'Usage: capture ', code: 'USAGE' },
	{ text: 'Missing accepted registry', code: 'REGISTRY', command: 'registry' },
	{ text: 'Invalid accepted registry schema or digest', code: 'REGISTRY', command: 'registry' },
	{ text: 'Invalid accepted registry for case titles', code: 'REGISTRY', command: 'registry' },
	{
		text: `Invalid JSON document: ${COMPOSED_DIRECTORY}/registry.json`,
		code: 'REGISTRY',
		command: 'registry',
	},
	{
		text: `Invalid JSON document: ${READER_STANDALONE.directory}/registry.json`,
		code: 'REGISTRY',
		command: 'registry',
	},
	{ text: 'Unattested producing variant', code: 'REGISTRY', command: 'registry' },
	{ text: 'Unattested declared variant', code: 'REGISTRY', command: 'registry' },
	{ text: 'Unknown or unattested selected variant', code: 'REGISTRY', command: 'registry' },
	{ text: 'Missing or stale state lookup', code: 'LOOKUP', command: 'journey' },
	{ text: 'Runner interrupted', code: 'STAGE', command: 'own' },
	{ text: FIXTURE_FAULT_MESSAGES['failed-child'], code: 'STAGE', command: 'own' },
])

/** Holds the line a runner prints after a refusal once an execution child has launched. */
export const CAPTURE_CLOSURE_LAUNCHED = 'Execution stopped after stages:'

/**
 * Names the command the stale recovery ruling gives each freshness class: a frames run over the
 * selector for a frame a frames run restamps, and none for one it leaves as it is.
 */
export const CAPTURE_CLOSURE_STATUSES: Readonly<
	Record<CaptureStatus, CaptureClosureCommand | undefined>
> = Object.freeze({
	current: undefined,
	duplicate: undefined,
	orphan: undefined,
	missing: 'frames',
	unstamped: 'frames',
	drifted: 'frames',
	stale: 'frames',
})

/**
 * Pairs each flag of a command line with its value, so two renderings compare whatever their order.
 *
 * @param argv - The arguments after the subcommand
 * @returns The positionals and `--flag=value` pairs, `--no-bail` alone, sorted
 */
export function extractCaptureClosurePairs(argv: readonly string[]): readonly string[] {
	const [first, ...rest] = argv
	if (first === undefined) return []
	if (!first.startsWith('--') || first === '--no-bail' || first.includes('='))
		return [first, ...extractCaptureClosurePairs(rest)].toSorted()
	const [value, ...after] = rest
	return [`${first}=${value ?? ''}`, ...extractCaptureClosurePairs(after)].toSorted()
}

/**
 * Names the command a printed `NEXT` line is, against the cell that printed it.
 *
 * @remarks The cell's own command carries each of the run's flags and the wrapper the fixture runs.
 * @returns `own` for the cell's own command with its flags, else the command the line names
 */
export function classifyCaptureClosureLine(
	line: string,
	cell: Pick<CaptureClosureCell, 'command' | 'argv'>,
): CaptureClosureCommand | 'other' {
	const next = extractCaptureNextCommand(line)
	if (
		next.command === cell.command &&
		JSON.stringify(extractCaptureClosurePairs(next.argv)) ===
			JSON.stringify(extractCaptureClosurePairs([...cell.argv, '--config', READER_CONFIG]))
	)
		return 'own'
	if (next.command === 'registry' || next.command === 'journey') return next.command
	return next.command === 'capture' && cell.command === 'stale' ? 'frames' : 'other'
}

/**
 * Resolves the commands the recovery ruling expects an outcome to print, from the fixture's own
 * expectations.
 *
 * @remarks The registry refresh writes the primary registry alone, so a `stale` reading of a
 * standalone root expects no registry refresh and no frames run.
 * @returns The expected commands, sorted, or `unclassified` for a refusal text the fixture does not
 * name, or `exit` for an exit that disagrees with the refusal's code
 */
export function resolveCaptureClosureCommands(
	outcome: CaptureClosureOutcome,
	cell: Pick<CaptureClosureCell, 'command' | 'root'>,
): readonly string[] {
	const standalone = cell.root === 'standalone' && cell.command === 'stale'
	if (outcome.refusal === '')
		return standalone ||
			!outcome.statuses.some((status) => CAPTURE_CLOSURE_STATUSES[status] === 'frames')
			? []
			: ['frames']
	const refusal = CAPTURE_CLOSURE_REFUSALS.find((entry) => outcome.refusal.includes(entry.text))
	if (refusal === undefined) return ['unclassified']
	if ((outcome.code === 64) !== (refusal.code === 'USAGE')) return ['exit']
	return [
		...new Set([
			...(refusal.command === undefined || (standalone && refusal.command === 'registry')
				? []
				: [refusal.command]),
			// An execution child that launched and did not pass leaves the run's own command to rerun.
			...(outcome.refusal.includes(CAPTURE_CLOSURE_LAUNCHED) ? ['own'] : []),
		]),
	].toSorted()
}

/** Names the structured integrity report line a runner prints. */
export const CAPTURE_INTEGRITY_PREFIX = 'INTEGRITY '

export function readCaptureIntegrityReports(stdout: string): readonly unknown[] {
	return stdout
		.split(/\r\n|\n/u)
		.filter((line) => line.startsWith(CAPTURE_INTEGRITY_PREFIX))
		.map((line) => parseJSON(line.slice(CAPTURE_INTEGRITY_PREFIX.length)))
}

export function readCaptureIntegrationStatuses(stdout: string): readonly unknown[] {
	const report = requireValue(
		readCaptureIntegrityReports(stdout).at(0),
		'The stale command printed no reading',
	)
	if (!isRecord(report) || !Array.isArray(report.entries))
		throw new Error('The stale reading carries no entries')
	return report.entries.map((entry: unknown) => (isRecord(entry) ? entry.status : undefined))
}

export function readCaptureFixtureJSON(fixture: IntegrityFixture, file: string): unknown {
	return parseJSON(fixture.read(file).toString('utf8'))
}

export async function readCaptureFixtureStatuses(
	fixture: IntegrityFixture,
	selection: { readonly selector: string; readonly variants: readonly string[] },
): Promise<readonly string[]> {
	return (await fixture.engine.check(selection)).entries.map((entry) => entry.status)
}

export function readCapturePublishedRegistry(fixture: ComposedFixture): CaptureRegistry {
	const registry: unknown = parseJSON(
		fixture.read(`${COMPOSED_DIRECTORY}/registry.json`).toString('utf8'),
	)
	if (!fixture.modules.core.isCaptureRegistry(registry))
		throw new Error('The published registry fails its own guard')
	return registry
}

export function readCaptureVariantReceipt(registry: CaptureRegistry, variant: string) {
	return requireValue(
		registry.receipts.find((receipt) => receipt.variant === variant),
		`The registry holds no receipt for ${variant}`,
	)
}

export function readCaptureRegistrySummary(stdout: string): unknown {
	const line = requireValue(
		stdout.split(/\r\n|\n/u).find((text) => text.startsWith('REGISTRY ')),
		'The refresh printed no summary line',
	)
	return parseJSON(line.slice('REGISTRY '.length))
}

/** Creates a host reader or remover that refuses its initial operation until the fixture deactivates it. */
export function createCaptureReadFault(
	operation: 'read' | 'remove',
	code: string,
	calls: string[],
	inactive: AbortSignal,
) {
	return (file: string) => {
		if (!inactive.aborted) calls.push(code)
		if (!inactive.aborted && calls.length === 1) throw Object.assign(new Error(code), { code })
		if (operation === 'read') return readFileSync(file, 'utf8')
		rmSync(file, { force: true })
	}
}

/** Creates a permanent host fault that records every refused operation. */
export function createCapturePermanentFault(calls: string[], code: string) {
	return () => {
		calls.push(code)
		throw Object.assign(new Error(code), { code })
	}
}

/** Creates a link or read host fault that refuses its initial call and then uses the real filesystem. */
export function createCaptureLinkFault(operation: 'link' | 'read', code: string, calls: string[]) {
	return (...paths: string[]) => {
		calls.push(operation)
		if (calls.length === 1) throw Object.assign(new Error(code), { code })
		if (operation === 'read') return readFileSync(paths[0] ?? '', 'utf8')
		linkSync(paths[0] ?? '', paths[1] ?? '')
	}
}

/** Refuses a host operation with the persistent busy condition. */
export function throwCaptureBusy(): never {
	throw Object.assign(new Error('busy'), { code: 'EBUSY' })
}

/** Records a child's identity and refuses its subsequent output. */
export function writeCaptureRefusedOutput(fixture: InvocationFixture, text: string): void {
	if (text.startsWith('pid=')) fixture.stdout.push(text)
	else throw new Error('writer refused')
}

/** Supplies malformed or unsupported PNG encodings and the refusal patterns capture enforces. */
export const CAPTURE_PNG_REFUSALS: ReadonlyArray<readonly [string, () => Buffer, RegExp]> = [
	['a short file', () => PNG.subarray(0, 20), /IHDR|chunk header|ends/u],
	[
		'a wrong signature',
		() => Buffer.concat([Buffer.from([0]), PNG.subarray(1)]),
		/PNG file signature/u,
	],
	[
		'a first chunk that is no header',
		() =>
			Buffer.concat([
				PNG.subarray(0, 8),
				encodeFixtureChunk('tEXt', Buffer.alloc(13)),
				PNG.subarray(33),
			]),
		/not a 13-byte IHDR chunk/u,
	],
	[
		'an indexed image',
		() => createPngBytes({ width: 1, height: 1, rows: [[0, 0]], color: 3 }),
		/^Unsupported capture PNG encoding: bit depth 8, colour type 3, interlace 0;/u,
	],
	[
		'sixteen-bit samples',
		() => createPngBytes({ width: 1, height: 1, rows: [[0, 0, 0, 0, 0, 0, 0]], depth: 16 }),
		/^Unsupported capture PNG encoding: bit depth 16, colour type 2, interlace 0;/u,
	],
	[
		'sixteen-bit RGBA exceeding the byte budget before inflation',
		() =>
			createPngBytes({
				width: 4096,
				height: 5120,
				rows: [[0, 1, 2, 3]],
				depth: 16,
				color: 6,
			}),
		/^Unsupported capture PNG encoding: bit depth 16, colour type 6, interlace 0;/u,
	],
	[
		'an interlaced image',
		() => createPngBytes({ width: 1, height: 1, rows: [[0, 1, 2, 3]], interlace: 1 }),
		/^Unsupported capture PNG encoding: bit depth 8, colour type 2, interlace 1;/u,
	],
	[
		'a zero width',
		() => createPngBytes({ width: 0, height: 1, rows: [[0]] }),
		/IHDR chunk is refused/u,
	],
	[
		'dimensions beyond a safe length',
		() => createPngBytes({ width: 4294967295, height: 4294967295, rows: [[0]] }),
		/IHDR chunk is refused/u,
	],
	[
		'an unknown filter',
		() => createPngBytes({ width: 1, height: 1, rows: [[5, 1, 2, 3]] }),
		/filter/u,
	],
	[
		'a short stream',
		() => createPngBytes({ width: 1, height: 1, rows: [[0, 1, 2]] }),
		/inflated to 3 bytes/u,
	],
	// A corrupted header byte under a stale CRC must refuse as a CRC-32 mismatch before field checks.
	...(
		[
			[16, 0x40, 'width'],
			[24, 16, 'bit depth'],
			[25, 3, 'colour type'],
			[28, 1, 'interlace'],
		] as const
	).map(([offset, value, field]): readonly [string, () => Buffer, RegExp] => [
		`a corrupt ${field} under a stale header checksum`,
		() => {
			const png = createPngBytes({ width: 1, height: 1, rows: [[0, 1, 2, 3]] })
			return Buffer.concat([
				png.subarray(0, offset),
				Buffer.from([value]),
				png.subarray(offset + 1),
			])
		},
		/PNG chunk "IHDR" CRC-32 mismatch/u,
	]),
	[
		'a second header chunk',
		() => {
			const png = createPngBytes({ width: 1, height: 1, rows: [[0, 1, 2, 3]] })
			return Buffer.concat([
				png.subarray(0, 33),
				encodeFixtureChunk(
					'IHDR',
					Buffer.concat([encodeFixtureWord(2), encodeFixtureWord(2), Buffer.from([8, 2, 0, 0, 0])]),
				),
				png.subarray(33),
			])
		},
		/second IHDR chunk/u,
	],
	[
		'an unknown critical chunk',
		() => {
			const png = createPngBytes({ width: 1, height: 1, rows: [[0, 1, 2, 3]] })
			return Buffer.concat([
				png.subarray(0, 33),
				encodeFixtureChunk('ABCD', Buffer.alloc(0)),
				png.subarray(33),
			])
		},
		/unknown critical chunk "ABCD"/u,
	],
	[
		'a compressed-data run split by an ancillary chunk',
		() =>
			Buffer.concat([
				createPngBytes({ width: 1, height: 1, rows: [[0, 1, 2, 3]] }).subarray(0, 33),
				encodeFixtureChunk('IDAT', Buffer.alloc(0)),
				encodeFixtureChunk('tEXt', Buffer.alloc(0)),
				encodeFixtureChunk('IDAT', deflateSync(Buffer.from([0, 1, 2, 3]), { level: 0 })),
				encodeFixtureChunk('IEND', Buffer.alloc(0)),
			]),
		/non-consecutive IDAT chunks/u,
	],
]

/** Supplies malformed selectors to each argument reader using the real server module. */
export function buildCaptureArgumentFaults(
	server: typeof CaptureBuild,
): ReadonlyArray<() => unknown> {
	return [
		() =>
			server.readCaptureArguments(
				['all', '--variant', 'bad/name'],
				'journey',
				'/repo',
				'vite.config.ts',
			),
		() =>
			server.readCaptureArguments(
				['all', '--state', 'bad/name'],
				'capture',
				'/repo',
				'vite.config.ts',
			),
		() => server.readCaptureRegistryArguments(['--variant', 'bad/name'], '/repo', 'vite.config.ts'),
	]
}

export function createCaptureImportInput(
	receipt: CaptureReceipt,
	value: unknown,
	overrides: Partial<CaptureReceiptInput> = {},
) {
	const report = JSON.stringify(value)
	return {
		receipt: {
			...receipt,
			report: {
				file: 'tmp/captures/states/runs/run-1/journey-selected.json',
				digest: createHash('sha256').update(report).digest('hex'),
			},
		},
		report,
		outcome: { code: 0, signal: null },
		capped: false,
		...overrides,
	}
}

/** Holds the discovery challenge the plain Node producer answers. */
export const CAPTURE_DISCOVERY_REQUEST = Object.freeze({
	id: 'run-1',
	nonce: 'nonce-1',
	config: READER_CONFIG,
})

export function readCaptureWrapperProjects(text: string): unknown {
	const marker = 'export default '
	return parseJSON(text.slice(marker.length))
}

export function prepareCaptureProducer(
	scratch: ScratchInterface,
	command: 'journey' | 'capture',
	builder: typeof createRequestFixture,
): { readonly report: string; readonly args: readonly string[] } {
	const report = resolve(scratch.path, 'tmp/report.json')
	const args = [`--outputFile.json=${report}`]
	const request = builder({
		pid: process.pid,
		command,
		selector: 'all',
		variants: ['light-390'],
		args,
	})
	scratch.write(
		`${COMPOSED_REQUESTS}/selection-${String(process.pid)}.json`,
		JSON.stringify(request),
	)
	return { report, args }
}

// The runner hands its Vitest the request's arguments on the command line, so the stand-in gets them too.
export function launchCaptureProducer(
	scratch: ScratchInterface,
	environment: Readonly<Record<string, string>> = {},
	args: readonly string[] = [],
) {
	return spawnSync(process.execPath, [COMPOSED_PRODUCER, ...args], {
		cwd: scratch.path,
		env: {
			...process.env,
			CAPTURE_REQUESTS: resolve(scratch.path, COMPOSED_REQUESTS),
			CAPTURE_PRODUCER_DIRECTORY: COMPOSED_DIRECTORY,
			...environment,
		},
		encoding: 'utf8',
		windowsHide: true,
		timeout: 20_000,
	})
}

export function prepareCaptureDiscovery(scratch: ScratchInterface): string {
	scratch.write(READER_CONFIG, createComposedWrapper(scratch.path))
	scratch.write(
		`${COMPOSED_REQUESTS}/selection-${String(process.pid)}.json`,
		JSON.stringify({
			version: 2,
			phase: 'discover',
			pid: process.pid,
			args: [],
			...CAPTURE_DISCOVERY_REQUEST,
		}),
	)
	return resolve(scratch.path, READER_CONFIG)
}

export function launchCaptureDiscovery(scratch: ScratchInterface, config: string, fault?: string) {
	return spawnSync(
		process.execPath,
		[COMPOSED_PRODUCER, 'list', '--filesOnly', '--config', config],
		{
			cwd: scratch.path,
			env: {
				...process.env,
				CAPTURE_REQUESTS: resolve(scratch.path, COMPOSED_REQUESTS),
				...(fault === undefined ? {} : { CAPTURE_PRODUCER_DISCOVERY: fault }),
			},
			encoding: 'utf8',
			windowsHide: true,
			timeout: 20_000,
		},
	)
}

export function readCaptureDiscoveryAnswer(scratch: ScratchInterface): unknown {
	return parseJSON(scratch.read(`${COMPOSED_REQUESTS}/runs/run-1/description.json`) ?? '')
}

export interface CaptureDiscoveredFixture {
	readonly description?: Awaited<ReturnType<CaptureDiscovery['describe']>>
	readonly error?: unknown
	readonly output: string
	readonly invocation: CaptureInvocation
}

// Each case builds a Git workspace and spawns a real Node child, so the default budget is thin.
export async function discoverCaptureFixture(
	fixture: ComposedFixture,
	options: {
		readonly fault?: string
		readonly deadline?: number
		readonly config?: string
		readonly interrupt?: boolean
	} = {},
): Promise<CaptureDiscoveredFixture> {
	const output: string[] = []
	const { CaptureInvocation, CaptureDiscovery } = fixture.modules.server
	const invocation = new CaptureInvocation({
		command: 'journey',
		root: fixture.root,
		requests: fixture.requests,
		stdout: (text) => output.push(text),
		stderr: (text) => output.push(text),
	})
	const discovery = new CaptureDiscovery({
		root: fixture.root,
		config: resolve(fixture.root, options.config ?? fixture.config),
		invocation,
		...(options.deadline === undefined ? {} : { deadline: options.deadline }),
	})
	invocation.attach()
	try {
		return await withEnvironment(
			options.fault === undefined ? {} : { CAPTURE_PRODUCER_DISCOVERY: options.fault },
			async () => {
				const running = discovery.describe().then(
					(description) => ({ description, output: output.join(''), invocation }),
					(error: unknown) => ({ error, output: output.join(''), invocation }),
				)
				if (options.interrupt === true) {
					await waitForCondition(
						'the discovery child reports ready',
						() => fixture.readReady().length > 0,
						{
							budget: 20_000,
						},
					)
					process.emit('SIGINT')
				}
				return await running
			},
		)
	} finally {
		await invocation.release()
	}
}

export const CAPTURE_TRANSPORT: FixtureWrite = {
	variants: ['light-390'],
	report: 'tmp/out/report.json',
	records: { 'light-390': 'tmp/out/light-390.json' },
	capture: true,
}

export function writeCaptureTransport(
	fixture: IntegrityFixture,
	builder: typeof createRequestFixture,
	overrides: Partial<FixtureWrite> = {},
): CaptureExecutionResult {
	return fixture.execute({
		...CAPTURE_TRANSPORT,
		request: builder({ command: 'journey', selector: 'all', args: [] }),
		...overrides,
	})
}

export function executeCaptureBinary(
	fixture: ComposedFixture,
	args: readonly string[],
	environment: Readonly<Record<string, string>> = {},
	root = fixture.root,
) {
	const entry = resolve(CAPTURE_WORKSPACE_ROOT, 'dist/bin/main.js')
	const child = spawnSync(process.execPath, [entry, ...args], {
		cwd: root,
		env: { ...process.env, ...environment },
		encoding: 'utf8',
		windowsHide: true,
		timeout: 60_000,
	})
	if (child.error !== undefined) throw child.error
	return { status: child.status, stdout: child.stdout, stderr: child.stderr }
}

export const CAPTURE_REAL_SERVER = resolve(CAPTURE_WORKSPACE_ROOT, 'dist/src/server/index.js')
export const CAPTURE_REAL_VITEST = resolve(CAPTURE_WORKSPACE_ROOT, 'node_modules/vitest/vitest.mjs')
export const CAPTURE_REAL_CONFIG = 'configs/journey.config.ts'
export const CAPTURE_REAL_REQUESTS = 'tmp/capture'

export const CAPTURE_REAL_WRAPPER = `import { writeFileSync } from 'node:fs'
import { answerCaptureDiscovery, buildCaptureDiscoveryConfig } from '@orkestrel/capture/server'

const projects = ['wide', 'narrow'].map((variant) => ({
	test: {
		name: { label: 'journey:' + variant, color: 'green' },
		tags: [{ name: 'owner:app' }, { name: 'owner:app:mail' }],
		provide: {
			directory: 'out/frames',
			record: 'out/frames/runs/a/' + variant + '.json',
			inputs: ['configs/**'],
			variant,
			variants: [{ name: 'wide', width: 1024, height: 768 }, { name: 'narrow', width: 390, height: 844 }],
			final: 'closes the run',
			first: 'narrow',
			portfolios: [{ portfolio: 'frames', directory: 'out/frames', scoped: true }],
		},
	},
}))
const answered = await answerCaptureDiscovery({
	ppid: process.ppid,
	argv: process.argv.slice(1),
	config: ${JSON.stringify(CAPTURE_REAL_CONFIG)},
	projects,
})
if (!answered) writeFileSync('initialized.txt', 'output initialized')
export default answered
	? buildCaptureDiscoveryConfig()
	: { test: { projects, include: ['specs/**/*.test.ts'], setupFiles: ['specs/setup.ts'] } }
`

// A wrapper that never calls the answer, as a consumer that has not adopted the contract would write.
export const CAPTURE_REAL_SILENT =
	"export default { test: { projects: [], include: ['specs/**/*.test.ts'] } }\n"

export function createCaptureRealWorkspace(wrapper: string) {
	const scratch = createScratch({ prefix: 'real-' })
	scratch.write(
		'node_modules/vitest/vitest.mjs',
		`import ${JSON.stringify(pathToFileURL(CAPTURE_REAL_VITEST).href)}\n`,
	)
	scratch.write(
		'node_modules/@orkestrel/capture/package.json',
		JSON.stringify({
			name: '@orkestrel/capture',
			type: 'module',
			exports: { './server': './server.js' },
		}),
	)
	scratch.write(
		'node_modules/@orkestrel/capture/server.js',
		`export * from ${JSON.stringify(pathToFileURL(CAPTURE_REAL_SERVER).href)}\n`,
	)
	scratch.write(CAPTURE_REAL_CONFIG, wrapper)
	scratch.write(
		'specs/sentinel.test.ts',
		"import { writeFileSync } from 'node:fs'\nimport { test } from 'vitest'\nwriteFileSync('collected.txt', 'collected')\ntest('collected', () => undefined)\n",
	)
	scratch.write(
		'specs/setup.ts',
		"import { writeFileSync } from 'node:fs'\nwriteFileSync('setup.txt', 'setup')\n",
	)
	return scratch
}

export async function executeCaptureRealDiscovery(
	create: typeof CaptureBuild.createCaptureRunner,
	root: string,
	argv: readonly string[],
) {
	const stdout: string[] = []
	const stderr: string[] = []
	const code = await create({
		command: 'journey',
		root,
		config: CAPTURE_REAL_CONFIG,
		requests: CAPTURE_REAL_REQUESTS,
		argv,
		stdout: (text) => stdout.push(text),
		stderr: (text) => stderr.push(text),
	}).execute()
	return { code, stdout: stdout.join(''), stderr: stderr.join('') }
}

// Every child the runner spawns announces its process id, so the count tells discovery's one child from an execution child.

export function readCaptureFixtureFiles(root: string, directory: string): readonly string[] {
	return existsSync(resolve(root, directory)) ? readdirSync(resolve(root, directory)) : []
}

export const CAPTURE_SERVER_VALUES = [
	'CAPTURE_DEFAULTS',
	'CAPTURE_DISCOVERY',
	'CAPTURE_PROGRESS_FOLLOW',
	'CAPTURE_REQUESTS_FLAG',
	'CAPTURE_COMMAND_OPTIONS',
	'CAPTURE_REGISTRY_LINE',
	'CAPTURE_REGISTRY_STAGE',
	'CAPTURE_SUBCOMMANDS',
	'CAPTURE_USAGE',
	'CaptureDiscovery',
	'CaptureFollower',
	'CaptureIntegrity',
	'CaptureNarrator',
	'CapturePreflight',
	'CaptureRegistrar',
	'CaptureSheets',
	'answerCaptureDiscovery',
	'buildCaptureDiscoveryConfig',
	'collectCaptureProgressFiles',
	'createCaptureDiscovery',
	'createCaptureFollower',
	'createCaptureNarrator',
	'createCaptureRegistrar',
	'normalizeCaptureProgressText',
	'readCaptureActiveRequest',
	'readCaptureProgressArguments',
	'renderCaptureProgressEvent',
	'renderCaptureRegistry',
	'renderCaptureSheet',
	'renderCaptureStage',
	'resolveCaptureProgressMode',
	'readCaptureDescription',
	'readCaptureEntry',
	'resolveCaptureRequests',
	'resolveCaptureWrapperProject',
	'readCaptureInputs',
	'readCaptureRegistryArguments',
	'writeCaptureDocument',
	'buildCaptureDigest',
	'buildCaptureIntegrityOptions',
	'buildCaptureRegistry',
	'collectCaptureErrors',
	'scanCaptureFrames',
	'collectCaptureIdentical',
	'composeCapturePictures',
	'computeCaptureHash',
	'createCapturePreflight',
	'createCaptureSheets',
	'readCaptureReaderArguments',
	'readCaptureViewport',
	'computeRegistryDigest',
	'createCaptureIntegrity',
	'decodeCapturePicture',
	'encodeCapturePicture',
	'normalizeSlashes',
	'readCaptureOptions',
	'shrinkCapturePicture',
]

/** Pairs the phase of a stand-in child with the Vitest mode it was started with. */
export interface CaptureChildMode {
	readonly phase: 'discovery' | 'stage'
	readonly mode: string
}

/**
 * Reads the modes every stand-in child recorded, in start order.
 *
 * @param fixture - The workspace whose children ran
 * @returns One entry per discovery and execution child; `test` when the child received no `--mode`
 */
export function readCaptureChildModes(fixture: IntegrityFixture): readonly CaptureChildMode[] {
	const file = resolve(fixture.root, 'tmp/mode-children.jsonl')
	if (!existsSync(file)) return []
	return readFileSync(file, 'utf8')
		.split(/\r\n|\n/u)
		.filter((line) => line !== '')
		.map((line) => {
			const entry: unknown = parseJSON(line)
			if (
				!isRecord(entry) ||
				(entry.phase !== 'discovery' && entry.phase !== 'stage') ||
				typeof entry.mode !== 'string'
			)
				throw new Error('Invalid recorded child mode')
			return { phase: entry.phase, mode: entry.mode }
		})
}

/**
 * Builds the progress lines of one live stage that one process writes: three planned cases, one
 * passed, one failed, and one running, with the init line written at wall time 1000.
 *
 * @param pid - The writer's process id, which every line carries
 * @returns The lines, without line terminators
 */
export function buildCaptureProgressLines(pid: number): readonly string[] {
	return [
		{ event: 'init', version: 2, wall: 1000, bail: 1, time: 0, pid },
		{
			event: 'start',
			specifications: [{ project: 'journey:wide', module: 'specs/journey.ts' }],
			time: 1,
			pid,
		},
		{
			event: 'collected',
			project: 'journey:wide',
			module: 'specs/journey.ts',
			planned: 3,
			errors: [],
			time: 2,
			pid,
		},
		{ event: 'ready', project: 'journey:wide', id: 'a', name: 'opens board', time: 3, pid },
		{
			event: 'case',
			project: 'journey:wide',
			module: 'specs/journey.ts',
			id: 'a',
			name: 'opens board',
			state: 'passed',
			duration: 4,
			start: 1003,
			time: 7,
			pid,
		},
		{ event: 'ready', project: 'journey:wide', id: 'b', name: 'opens mail', time: 8, pid },
		{
			event: 'case',
			project: 'journey:wide',
			module: 'specs/journey.ts',
			id: 'b',
			name: 'opens mail',
			state: 'failed',
			duration: 5,
			start: 1008,
			errors: [{ message: 'Error: the inbox is empty', location: 'specs/journey.ts:4:9' }],
			time: 13,
			pid,
		},
		{ event: 'ready', project: 'journey:wide', id: 'c', name: 'closes the run', time: 14, pid },
	].map((line) => JSON.stringify(line))
}

/**
 * Builds a scope list whose membership check runs an action first, so a proof reaches the moment
 * between a portfolio listing and the read of one of its scope directories.
 *
 * @param scopes - The declared scopes the list holds
 * @param action - Runs before each membership check, such as removing a scope directory
 * @returns A list that answers every membership check as the plain list does
 */
export function buildCaptureRacingScopes(
	scopes: readonly string[],
	action: () => void,
): readonly string[] {
	return Object.assign([...scopes], {
		includes(value: string): boolean {
			action()
			return scopes.includes(value)
		},
	})
}

/** Lists every lifecycle state of the `CaptureInvocation` verification model. */
export const INVOCATION_STATES = Object.freeze([
	'idle',
	'claimed',
	'running',
	'interrupted',
	'retained',
	'released',
] as const)

/** Names one `CaptureInvocation` lifecycle state. */
export type InvocationState = (typeof INVOCATION_STATES)[number]

/** Lists every lifecycle event of the `CaptureInvocation` verification model. */
export const INVOCATION_EVENTS = Object.freeze([
	'prepare',
	'publish',
	'spawn',
	'complete',
	'interrupt',
	'release',
] as const)

/** Names one `CaptureInvocation` lifecycle event. */
export type InvocationEvent = (typeof INVOCATION_EVENTS)[number]

/** Lists the guard combinations evaluated across every `(state, event)` cell. */
export const INVOCATION_GUARDS: readonly MatrixSubject[] = Object.freeze([
	{ unconfirmed: false },
	{ unconfirmed: true },
])

/** Lists the complete 64-subject truth table for freshness classification. */
export const FRESHNESS_SUBJECTS: readonly MatrixSubject[] = buildMatrixSubjects({
	duplicate: [false, true],
	orphan: [false, true],
	missing: [false, true],
	unstamped: [false, true],
	drifted: [false, true],
	stale: [false, true],
})

/**
 * Evaluates all 64 finding combinations against `resolveCaptureStatus` and `CAPTURE_STATUS_RECOVERIES`.
 */
export function buildFreshnessCases(
	resolveStatus: (findings: readonly CaptureStatus[]) => CaptureStatus,
	recoveries: Readonly<Record<CaptureStatus, 'capture' | undefined>>,
): readonly MatrixCase[] {
	return FRESHNESS_SUBJECTS.map((subject, index) => {
		const findings: CaptureStatus[] = [
			...(subject.duplicate === true ? (['duplicate'] as const) : []),
			...(subject.orphan === true ? (['orphan'] as const) : []),
			...(subject.missing === true ? (['missing'] as const) : []),
			...(subject.unstamped === true ? (['unstamped'] as const) : []),
			...(subject.drifted === true ? (['drifted'] as const) : []),
			...(subject.stale === true ? (['stale'] as const) : []),
		]
		const status = resolveStatus(findings)
		return {
			label: `freshness-${String(index)}-${status}`,
			subject,
			observed: {
				status,
				recovery: recoveries[status] ?? 'absent',
			},
		}
	})
}

/** Carries a live `CaptureInvocation` and its scratch fixture through one state scenario. */
export interface InvocationScenarioContext {
	readonly fixture: InvocationFixture
	readonly invocation: CaptureInvocation
	readonly confirmed: AbortController
	childRun?: Promise<CaptureExecutionResult>
}

/**
 * Builds live `StateScenario` proofs driving real `CaptureInvocation` instances across transitions.
 */
export function buildInvocationScenarios(
	modules: CaptureFixtureModules,
): ReadonlyArray<StateScenario<InvocationState, InvocationEvent, InvocationScenarioContext>> {
	const outputEntry = resolve(import.meta.dirname, 'fixtures/capture/Output.ts')
	return [
		{
			transition: {
				name: 'idle prepare to claimed',
				from: 'idle',
				event: 'prepare',
				to: 'claimed',
			},
			arrange: () => {},
			act: ({ invocation }) => {
				invocation.prepare()
			},
			assert: ({ fixture, invocation }) => {
				if (!fixture.scratch.has(`${RUNNER_REQUESTS}/${modules.server.CAPTURE_OWNER_FILE}`))
					throw new Error('Expected ownership marker after prepare')
				if (invocation.interrupted) throw new Error('Expected non-interrupted invocation')
			},
		},
		{
			transition: {
				name: 'claimed release to released',
				from: 'claimed',
				event: 'release',
				to: 'released',
			},
			arrange: ({ invocation }) => {
				invocation.prepare()
			},
			act: async ({ invocation }) => {
				await invocation.release()
			},
			assert: ({ fixture }) => {
				if (fixture.scratch.has(`${RUNNER_REQUESTS}/${modules.server.CAPTURE_OWNER_FILE}`))
					throw new Error('Expected ownership marker removed on release')
			},
		},
		{
			transition: {
				name: 'claimed spawn and complete back to claimed',
				from: 'running',
				event: 'complete',
				to: 'claimed',
			},
			arrange: ({ invocation }) => {
				invocation.prepare()
			},
			act: async ({ invocation }) => {
				const result = await invocation.spawn(
					[resolve(import.meta.dirname, 'fixtures/capture/Reporter.ts')],
					resolve(invocation.directory, 'reporter.log'),
					false,
				)
				if (result.code !== 0)
					throw new Error(`Expected clean child exit, got ${String(result.code)}`)
			},
			assert: ({ fixture, invocation }) => {
				if (!fixture.scratch.has(`${RUNNER_REQUESTS}/${modules.server.CAPTURE_OWNER_FILE}`))
					throw new Error('Expected ownership marker retained while claimed')
				if (invocation.interrupted) throw new Error('Expected non-interrupted invocation')
			},
		},
		{
			transition: {
				name: 'claimed interrupt to interrupted',
				from: 'claimed',
				event: 'interrupt',
				to: 'interrupted',
			},
			arrange: ({ invocation }) => {
				invocation.attach()
				invocation.prepare()
			},
			act: () => {
				process.emit('SIGINT')
			},
			assert: async ({ invocation }) => {
				if (!invocation.interrupted) throw new Error('Expected invocation interrupted after SIGINT')
				await invocation.release()
			},
		},
		{
			transition: {
				name: 'running release with unconfirmed child to retained then released',
				from: 'retained',
				event: 'release',
				to: 'released',
			},
			arrange: async (context) => {
				const { fixture, confirmed } = context
				const unconfirmed = fixture.next({
					terminate: async (child) => (confirmed.signal.aborted ? await child.stop() : false),
				})
				unconfirmed.prepare()
				const log = resolve(unconfirmed.directory, 'retained.log')
				const running = unconfirmed.spawn([outputEntry], log, false)
				await waitForCondition('the unconfirmed scenario child is ready', () =>
					(fixture.scratch.read(log) ?? '').includes('ready'),
				)
				await unconfirmed.release().catch(() => undefined)
				if (!fixture.scratch.has(`${RUNNER_REQUESTS}/${modules.server.CAPTURE_OWNER_FILE}`))
					throw new Error('Expected ownership marker retained when child unconfirmed')
				context.childRun = running
				Object.assign(context, { invocation: unconfirmed })
			},
			act: async ({ invocation, confirmed, childRun }) => {
				confirmed.abort()
				await invocation.release()
				await childRun
			},
			assert: ({ fixture }) => {
				if (fixture.scratch.has(`${RUNNER_REQUESTS}/${modules.server.CAPTURE_OWNER_FILE}`))
					throw new Error('Expected ownership marker removed after confirmed retry release')
			},
		},
	]
}

/** Holds the absolute path to this checkout root. */
export const PACKAGE_ROOT = CAPTURE_WORKSPACE_ROOT

/** Holds the absolute path to the tracked TLA-ts concurrency specifications. */
export const TLA_DIRECTORY = resolve(PACKAGE_ROOT, 'tests', 'fixtures', 'tla')

/** Holds the tracked TLA-ts concurrency models, tight state budgets, and planted pure-deletion controls. */
export const TLA_CASES: readonly TLACase[] = Object.freeze([
	Object.freeze({
		name: 'captureDiscoveryAnswer',
		subjects: Object.freeze(['src/server/helpers.ts']),
		deadlock: false,
		states: 20,
		invariants: Object.freeze(['atMostOneAnswerWriter']),
		controls: Object.freeze([
			Object.freeze({
				target: 'atMostOneAnswerWriter',
				from: "export function firstCommit(): void {\n\tif (state.firstPhase !== 'checked') return\n\tif (state.answerState !== 'empty') {\n\t\tstate.firstPhase = 'refused'\n\t\treturn\n\t}",
				to: "export function firstCommit(): void {\n\tif (state.firstPhase !== 'checked') return",
			}),
		]),
	}),
	Object.freeze({
		name: 'captureFollowerLifecycle',
		subjects: Object.freeze(['src/server/CaptureFollower.ts']),
		deadlock: false,
		states: 36,
		invariants: Object.freeze([
			'singleActiveFollower',
			'requestMatchesTailedFile',
			'reinitializedWriterNotDead',
		]),
		controls: Object.freeze([
			Object.freeze({
				target: 'singleActiveFollower',
				from: 'export function enterFollow(): void {\n\tif (state.activeCalls >= 2) return\n\tif (state.activeCalls > 0) return',
				to: 'export function enterFollow(): void {\n\tif (state.activeCalls >= 2) return',
			}),
			Object.freeze({
				target: 'requestMatchesTailedFile',
				from: "export function refreshRequestLabel(): void {\n\tif (state.activeCalls !== 1 || state.requestOnDisk !== 'rest') return\n\tif (state.tailingStage !== 'rest') return",
				to: "export function refreshRequestLabel(): void {\n\tif (state.activeCalls !== 1 || state.requestOnDisk !== 'rest') return",
			}),
			Object.freeze({
				target: 'reinitializedWriterNotDead',
				from: "\tstate.initGeneration = 'secondLive'\n\tstate.writerDead = false",
				to: "\tstate.initGeneration = 'secondLive'",
			}),
		]),
	}),
	Object.freeze({
		name: 'captureInvocationStop',
		subjects: Object.freeze(['src/server/CaptureInvocation.ts']),
		deadlock: false,
		states: 12,
		invariants: Object.freeze([
			'stopCalledAtMostOnce',
			'retainedBlocksReuse',
			'confirmedStopClearsUnconfirmed',
		]),
		controls: Object.freeze([
			Object.freeze({
				target: 'stopCalledAtMostOnce',
				from: 'export function requestStop(): void {\n\tif (!state.childLive) return\n\tif (state.stopping) return',
				to: 'export function requestStop(): void {\n\tif (!state.childLive) return',
			}),
			Object.freeze({
				target: 'retainedBlocksReuse',
				from: "\tif (state.ownerState !== 'retained') return\n\tif (state.unconfirmedCount > 0) return\n\tstate.ownerState = 'held'",
				to: "\tif (state.ownerState !== 'retained') return\n\tstate.ownerState = 'held'",
			}),
			Object.freeze({
				target: 'confirmedStopClearsUnconfirmed',
				from: '\tstate.childLive = false\n\tstate.unconfirmedCount = 0',
				to: '\tstate.childLive = false',
			}),
		]),
	}),
	Object.freeze({
		name: 'captureManifestSnapshot',
		subjects: Object.freeze(['src/server/CaptureIntegrity.ts']),
		deadlock: false,
		states: 12,
		invariants: Object.freeze(['manifestSnapshotMatchesParsed']),
		controls: Object.freeze([
			Object.freeze({
				target: 'manifestSnapshotMatchesParsed',
				from: "\tif (state.preSnapshotVersion !== 'none') {\n\t\tstate.manifestSnapshotVersion = state.preSnapshotVersion\n\t\treturn\n\t}\n",
				to: '',
			}),
		]),
	}),
	Object.freeze({
		name: 'captureProgressRead',
		subjects: Object.freeze(['src/server/helpers.ts']),
		deadlock: false,
		states: 26,
		invariants: Object.freeze(['finishedWriterNeverInterrupted']),
		controls: Object.freeze([
			Object.freeze({
				target: 'finishedWriterNeverInterrupted',
				from: "\tif (state.writerPhase === 'endedAndExited') {\n\t\tstate.progressReading = 'passed'\n\t\treturn\n\t}",
				to: '',
			}),
		]),
	}),
	Object.freeze({
		name: 'captureReaderLockScope',
		subjects: Object.freeze([
			'src/server/CapturePreflight.ts',
			'src/server/CaptureSheets.ts',
			'src/server/CaptureRunner.ts',
		]),
		deadlock: false,
		states: 192,
		invariants: Object.freeze([
			'lockHeldDuringPreflightAndSheets',
			'noDanglingStagingOnFailure',
			'lockHeldDuringChangedPlan',
		]),
		controls: Object.freeze([
			Object.freeze({
				target: 'lockHeldDuringPreflightAndSheets',
				from: "\tif (state.preflightMode === 'check') return\n",
				to: '',
			}),
			Object.freeze({
				target: 'noDanglingStagingOnFailure',
				from: "\tstate.sheetsPhase = 'failed'\n\tstate.outputDirectory = 'absent'\n\tstate.lockHolder = 'none'",
				to: "\tstate.sheetsPhase = 'failed'\n\tstate.lockHolder = 'none'",
			}),
			Object.freeze({
				target: 'lockHeldDuringChangedPlan',
				from: "\tif (state.planPhase === 'discovery' || state.planPhase === 'planning') return\n",
				to: '',
			}),
		]),
	}),
])
