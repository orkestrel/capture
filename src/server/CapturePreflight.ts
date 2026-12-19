import type { CaptureDestination, CaptureExpandedManifest } from '@src/core'
import type {
	CaptureArtifactResult,
	CaptureCheckFrame,
	CaptureDecodedImage,
	CaptureInvocationInterface,
	CaptureJudgedFrame,
	CaptureJudgedRecord,
	CaptureProducer,
	CaptureProject,
	CapturePreflightInterface,
	CapturePreflightResult,
	CaptureReaderOptions,
	CaptureReaderSelection,
	CaptureWriteHandler,
} from './types.js'
import { existsSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { isAbsolute, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
	arrayOf,
	attempt,
	isArray,
	isFunction,
	isRecord,
	isString,
	parseJSON,
} from '@orkestrel/contract'
import {
	CAPTURE_MANIFEST_FILE,
	CAPTURE_REGISTRY_FILE,
	CaptureError,
	describeCaptureError,
	isCapturePath,
	isCaptureError,
	isCaptureRun,
	matchesCaptureSelector,
	readCaptureArtifact,
	resolveCaptureKey,
	resolveCaptureOwner,
} from '@src/core'
import {
	CAPTURE_DEFAULTS,
	CAPTURE_EXIT,
	CAPTURE_MINIMUM_IMAGE,
	CAPTURE_REPORT_LINES,
	CAPTURE_RUNS_DIRECTORY,
	CAPTURE_SHEET,
} from './constants.js'
import { CaptureDiscovery } from './CaptureDiscovery.js'
import { CaptureIntegrity } from './CaptureIntegrity.js'
import { CaptureInvocation } from './CaptureInvocation.js'
import {
	buildCaptureIntegrityOptions,
	buildCaptureReaderReport,
	collectCaptureErrors,
	scanCaptureFrames,
	computeCaptureHash,
	decodeCapturePicture,
	requireCaptureProjects,
	resolveCaptureRelative,
	requireCaptureContained,
	resolveCaptureExit,
	readCaptureImage,
	readCaptureManifest,
	requireCaptureSelection,
	resolveCaptureStandalone,
	readCaptureVariants,
	shrinkCapturePicture,
	requireCaptureArgument,
} from './helpers.js'

/**
 * Reads the selected population's frames and reports their freshness, mixed observations, and coverage.
 *
 * @remarks
 * A successful preflight is iteration evidence and never assembled-portfolio acceptance. The reader
 * reads the host's wrapper through a `CaptureDiscovery`, the consumer's own Vitest in discovery
 * mode, and reads its projects the way the runner does: it names no portfolio, owner, variant, or
 * path the wrapper does not declare, and it imports neither Vite nor Vitest. It
 * judges each frame by the artifact the frame's own stamp names, never by a variant's most recent file.
 * Rules that belong to one product, such as a page-title check or a pixel comparison, live in a
 * host module named by the `checks` option. The reader loads that module through the runtime's own
 * module loader by its file URL, reads its `CAPTURE_CHECKS` export, a list of readers from a frame to
 * its findings, and appends every finding to the report.
 * The wrapper's optional `uniform` owner selectors restrict only mixed observations;
 * absence judges every scope, and an empty list judges none.
 *
 * @example
 * ```ts
 * const preflight = new CapturePreflight({
 * 	root: process.cwd(),
 * 	config: `${process.cwd()}/configs/app/vite.journey.config.ts`,
 * 	selection: { selector: 'pages:mail' },
 * 	journeys: `${process.cwd()}/tmp/journey`,
 * })
 * const exit = await preflight.execute()
 * ```
 */
export class CapturePreflight implements CapturePreflightInterface {
	readonly #options: CaptureReaderOptions
	readonly #stdout: CaptureWriteHandler
	readonly #stderr: CaptureWriteHandler

	/**
	 * Binds one explicit workspace, wrapper, and selection.
	 *
	 * @param options - The host configuration and the exact requested bounds
	 */
	constructor(options: CaptureReaderOptions) {
		this.#options = options
		this.#stdout = options.stdout ?? process.stdout.write.bind(process.stdout)
		this.#stderr = options.stderr ?? process.stderr.write.bind(process.stderr)
	}

	/**
	 * Reads the authenticated selection, uniform scopes, and the host's declared viewports.
	 *
	 * @returns The engine, the selected destinations, the viewports, the uniform scopes, and the primary run directory
	 * @throws Thrown when the wrapper, the registry, or the selection is invalid.
	 *
	 * @example
	 * ```ts
	 * const { population } = await preflight.read()
	 * ```
	 */
	async read(): Promise<CaptureReaderSelection> {
		return await this.#hold((invocation) => this.#read(invocation))
	}

	/**
	 * Judges every selected frame and returns the mixed observations, freshness, images, and issues.
	 *
	 * @returns The preflight result without upgrading any freshness classification
	 * @throws Thrown when the selection or an artifact cannot be read.
	 *
	 * @example
	 * ```ts
	 * const result = await preflight.check()
	 * ```
	 */
	async check(): Promise<CapturePreflightResult> {
		return await this.#hold((invocation) => this.#check(invocation))
	}

	async #hold<T>(action: (invocation: CaptureInvocationInterface) => Promise<T>): Promise<T> {
		if (this.#options.invocation !== undefined) return await action(this.#options.invocation)
		const invocation = new CaptureInvocation({
			command: 'stale',
			root: this.#options.root,
			requests: this.#options.requests ?? CAPTURE_DEFAULTS.requests,
			stdout: () => undefined,
			stderr: this.#stderr,
		})
		invocation.attach()
		const outcome = { usage: false }
		try {
			return await action(invocation)
		} catch (error) {
			outcome.usage = resolveCaptureExit(error) === CAPTURE_EXIT.usage
			throw error
		} finally {
			await invocation
				.release()
				.catch((error: unknown) =>
					this.#stderr(`Capture cleanup failed: ${describeCaptureError(error)}\n`),
				)
			if (outcome.usage)
				attempt(() => rmSync(invocation.directory, { recursive: true, force: true }))
		}
	}

	async #read(invocation: CaptureInvocationInterface): Promise<CaptureReaderSelection> {
		const { root, config, selection } = this.#options
		const loaded = await this.#load(config, invocation)
		requireCaptureArgument(root, resolve(root, this.#options.journeys), '--journeys')
		if (this.#options.checks !== undefined)
			requireCaptureArgument(root, resolve(root, this.#options.checks), '--checks')
		if (!isCapturePath(resolveCaptureRelative(root, config)))
			throw new CaptureError('Reader config must be a contained repository path', {
				code: 'USAGE',
			})
		requireCaptureSelection(
			selection.selector,
			[],
			loaded.map((entry) => entry.project),
			[],
			selection.portfolio,
		)
		const primary = requireCaptureProjects(loaded.map((entry) => entry.project))
		const standalone = resolveCaptureStandalone(
			primary.standalone,
			selection.selector,
			selection.portfolio,
		)
		const options = buildCaptureIntegrityOptions(root, primary, standalone)
		requireCaptureSelection(
			selection.selector,
			selection.variants ?? [],
			loaded.map((entry) => entry.project),
			readCaptureVariants(root, resolve(root, options.directory, CAPTURE_REGISTRY_FILE)),
		)
		const integrity = new CaptureIntegrity(options)
		const population = await integrity.read(selection)
		// A standalone root's producers belong to another wrapper, so only the primary population is mapped.
		if (
			standalone === undefined &&
			population.entries.some(
				(entry) => !loaded.some((candidate) => candidate.producer.project === entry.project),
			)
		)
			throw new CaptureError('Authenticated destination has no actual wrapper project', {
				code: 'HOST',
			})
		return {
			integrity,
			population,
			variants: loaded.map((entry) => entry.producer),
			directory: options.directory,
			...(primary.uniform === undefined ? {} : { uniform: primary.uniform }),
		}
	}

	async #check(invocation: CaptureInvocationInterface): Promise<CapturePreflightResult> {
		const source = await this.#read(invocation)
		const freshness = await source.integrity.check({
			...this.#options.selection,
			variants: [...new Set(source.population.entries.map((entry) => entry.variant))],
		})
		const judged = this.#artifacts(source)
		const checks = await this.#checks()
		const results = judged.map(({ entry, artifact, issues }) => {
			const result = this.#image(entry)
			const findings = checks.flatMap((check) => {
				const found: unknown = check({ entry, picture: result.image?.picture, artifact })
				if (!arrayOf(isString)(found))
					throw new CaptureError('A host check returned something other than a list of findings', {
						code: 'HOST',
					})
				return found
			})
			return {
				image:
					result.image === undefined
						? undefined
						: {
								...result.image,
								picture: { width: result.image.picture.width, height: result.image.picture.height },
								thumbnail: shrinkCapturePicture(
									result.image.picture,
									Math.max(1, Math.ceil(result.image.picture.width / CAPTURE_SHEET.cell)),
									CAPTURE_SHEET.limit,
								),
							},
				issues: [...issues, ...result.issues, ...findings],
			}
		})
		const images = results.flatMap((result) => (result.image === undefined ? [] : [result.image]))
		const result: CapturePreflightResult = {
			selection: source.population,
			variants: source.variants,
			directory: source.directory,
			freshness,
			images,
			mixed: scanCaptureFrames(
				images.filter(
					({ entry }) =>
						source.uniform === undefined ||
						source.uniform.some((scope) =>
							matchesCaptureSelector(resolveCaptureOwner(entry), scope),
						),
				),
				source.variants,
			),
			issues: [...new Set(results.flatMap((image) => image.issues))],
		}
		return result
	}

	/**
	 * Executes the check and prints its report.
	 *
	 * @returns Exit 0 for current frames without defects, 1 for any defect, or 64 for refused usage
	 *
	 * @example
	 * ```ts
	 * const exit = await preflight.execute() // 0
	 * ```
	 */
	async execute(): Promise<number> {
		try {
			const result = await this.check()
			this.#stdout(
				`${CAPTURE_REPORT_LINES.preflight} ${JSON.stringify(buildCaptureReaderReport(result))}\n`,
			)
			return result.issues.length > 0 ||
				result.freshness.entries.some((entry) => entry.status !== 'current')
				? CAPTURE_EXIT.failed
				: CAPTURE_EXIT.passed
		} catch (error) {
			this.#stderr(`${describeCaptureError(error)}\n`)
			return resolveCaptureExit(error)
		}
	}

	// Discovers the wrapper through the consumer's own Vitest and keeps each project beside its producing viewport.
	async #load(
		config: string,
		invocation: CaptureInvocationInterface,
	): Promise<
		ReadonlyArray<{ readonly project: CaptureProject; readonly producer: CaptureProducer }>
	> {
		const { root, deadline, mode } = this.#options
		// A discovery child's output is the runner's log, never the reader's report.
		invocation.prepare()
		requireCaptureArgument(root, resolve(root, this.#options.journeys), '--journeys')
		if (this.#options.checks !== undefined)
			requireCaptureArgument(root, resolve(root, this.#options.checks), '--checks')
		const description = await new CaptureDiscovery({
			root,
			config,
			invocation,
			...(mode === undefined ? {} : { mode }),
			...(deadline === undefined ? {} : { deadline }),
		}).describe()
		return description.projects.map(({ project, viewport }) => {
			if (viewport === undefined)
				throw new CaptureError('A reader project declares no viewport geometry', {
					code: 'HOST',
				})
			return { project, producer: { ...viewport, project: project.name } }
		})
	}

	// Loads the host's check readers; a reader without a checks module has none.
	async #checks(): Promise<ReadonlyArray<(frame: CaptureCheckFrame) => unknown>> {
		const { checks, root } = this.#options
		if (checks === undefined) return []
		const loaded: unknown = await this.#import(resolve(root, checks)).catch((error: unknown) => {
			throw new CaptureError(`Cannot load the checks module: ${checks}`, {
				code: 'HOST',
				cause: error,
			})
		})
		const list: unknown = isRecord(loaded) ? loaded.CAPTURE_CHECKS : undefined
		if (!isArray(list) || !list.every(isFunction))
			throw new CaptureError(
				`The checks module exports no CAPTURE_CHECKS list of readers: ${checks}`,
				{ code: 'HOST' },
			)
		return list
	}

	// Imports a host module by its file URL; the specifier is computed, so a bundler leaves it alone.
	async #import(file: string): Promise<unknown> {
		return await import(/* @vite-ignore */ pathToFileURL(file).href)
	}

	// Decodes one selected image, reporting the reason an unreadable or tiny one cannot be judged.
	#image(entry: CaptureDestination): {
		readonly image: CaptureDecodedImage | undefined
		readonly issues: readonly string[]
	} {
		const read = attempt(() => {
			const bytes = readCaptureImage(resolve(this.#options.root, entry.file))
			if (bytes.length < CAPTURE_MINIMUM_IMAGE)
				throw new CaptureError(`Image under 4 KB: ${entry.file}`, { code: 'EVIDENCE' })
			const image = {
				entry,
				picture: decodeCapturePicture(bytes),
				digest: computeCaptureHash(bytes),
				size: bytes.length,
			}
			return image
		})
		return read.success
			? { image: read.value, issues: [] }
			: {
					image: undefined,
					issues: [`Cannot read image ${entry.file}: ${describeCaptureError(read.error)}`],
				}
	}

	// Judges each frame by the artifact its own stamp's run record names, then runs the host's checks.
	#artifacts(result: CaptureReaderSelection): readonly CaptureJudgedFrame[] {
		const stored = this.#manifest(result.directory)
		const located = result.population.entries.map((entry) => ({
			entry,
			location: attempt(() => this.#locate(entry, stored, result.variants, result.directory)),
		}))
		const paths = new Set(
			located.flatMap(({ location }) => (location.success ? [location.value.record] : [])),
		)
		const records = new Map(
			[...paths].map((record) => [record, attempt(() => this.#artifact(record))] as const),
		)
		const judged = located.map(({ entry, location }): CaptureJudgedFrame => {
			if (!location.success)
				return { entry, artifact: undefined, issues: [describeCaptureError(location.error)] }
			const outcome = records.get(location.value.record)
			if (outcome === undefined)
				throw new CaptureError(`Judged run record was not read: ${location.value.record}`, {
					code: 'EVIDENCE',
				})
			if (!outcome.success)
				return { entry, artifact: undefined, issues: [describeCaptureError(outcome.error)] }
			const artifact = outcome.value
			const lines = readCaptureArtifact(artifact.text)
			const covered =
				artifact.run.passed.includes(location.value.case) &&
				artifact.run.entries.some(
					(emitted) => resolveCaptureKey(emitted) === resolveCaptureKey(entry),
				)
			return {
				entry,
				artifact,
				issues: [
					...(covered ? [] : [`Judged record does not cover ${entry.file}: ${artifact.record}`]),
					...(lines.records.includes(artifact.record)
						? []
						: [`Judged journey artifact does not cover its record: ${artifact.file}`]),
					...(lines.cases.includes(location.value.case)
						? []
						: [`Judged journey artifact does not cover ${location.value.case}: ${artifact.file}`]),
				],
			}
		})
		const artifacts = [
			...new Map(
				judged.flatMap(({ artifact }) =>
					artifact === undefined ? [] : [[artifact.file, artifact] as const],
				),
			).values(),
		]
		const errors = artifacts.flatMap((artifact) =>
			collectCaptureErrors(artifact.file, artifact.text),
		)
		return judged.map((frame) => ({
			...frame,
			issues: [
				...frame.issues,
				...errors.filter(
					(error) => frame.artifact !== undefined && error.startsWith(`${frame.artifact.file}:`),
				),
			],
		}))
	}

	// Reads the stamps the engine's check validated; an absent manifest holds no stamps.
	#manifest(directory: string): CaptureExpandedManifest | undefined {
		const file = resolve(this.#options.root, directory, CAPTURE_MANIFEST_FILE)
		if (!existsSync(file)) return undefined
		return readCaptureManifest(
			parseJSON(readFileSync(file, 'utf8')),
			`${directory}/${CAPTURE_MANIFEST_FILE}`,
		)
	}

	// Resolves the run record a judged frame's stamp names through its wrapper's producing variant.
	#locate(
		entry: CaptureDestination,
		stored: CaptureExpandedManifest | undefined,
		producers: readonly CaptureProducer[],
		directory: string,
	): CaptureJudgedRecord {
		const stamp = stored?.entries[resolveCaptureKey(entry)]
		if (stamp === undefined)
			throw new CaptureError(`Judged frame has no stamped run record: ${entry.file}`, {
				code: 'EVIDENCE',
			})
		const producer = producers.find((candidate) => candidate.project === entry.project)?.name
		if (producer === undefined)
			throw new CaptureError(`No journey artifact mapping for project: ${entry.project}`, {
				code: 'HOST',
			})
		const record = `${directory}/${CAPTURE_RUNS_DIRECTORY}/${stamp.identity.id}/${stamp.identity.stage}/${producer}.json`
		if (!isCapturePath(record))
			throw new CaptureError(`Invalid judged run record path: ${record}`, { code: 'EVIDENCE' })
		return { record, case: stamp.case }
	}

	// Reads a judged record and the artifact it names, refusing changed or unbound artifact bytes.
	#artifact(record: string): CaptureArtifactResult {
		const { root, journeys } = this.#options
		requireCaptureContained(root, resolve(root, journeys))
		const run = parseJSON(readFileSync(resolve(root, record), 'utf8'))
		if (!isCaptureRun(run))
			throw new CaptureError(`Invalid judged run record: ${record}`, { code: 'EVIDENCE' })
		if (run.artifact === undefined)
			throw new CaptureError(`Judged record names no journey artifact: ${record}`, {
				code: 'EVIDENCE',
			})
		const file = run.artifact.file
		const path = resolve(root, file)
		const physical = attempt(() => requireCaptureContained(journeys, path))
		const contained = relative(journeys, path)
		if (
			contained === '' ||
			contained.startsWith('..') ||
			isAbsolute(contained) ||
			(!physical.success && isCaptureError(physical.error)) ||
			(physical.success && physical.value === realpathSync(journeys))
		)
			throw new CaptureError(`Judged journey artifact is outside the journeys directory: ${file}`, {
				code: 'CONTAINMENT',
			})
		if (!physical.success)
			throw new CaptureError(
				`Cannot read judged journey artifact: ${file}: ${describeCaptureError(physical.error)}`,
				{ code: 'EVIDENCE', cause: physical.error },
			)
		const bytes = attempt(() => readFileSync(physical.value))
		if (!bytes.success)
			throw new CaptureError(
				`Cannot read judged journey artifact: ${file}: ${describeCaptureError(bytes.error)}`,
				{ code: 'EVIDENCE', cause: bytes.error },
			)
		if (computeCaptureHash(bytes.value) !== run.artifact.digest)
			throw new CaptureError(`Judged journey artifact differs from its record: ${file}`, {
				code: 'EVIDENCE',
			})
		return { record, run, file, text: bytes.value.toString('utf8') }
	}
}
