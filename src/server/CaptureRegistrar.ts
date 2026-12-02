import type { CaptureRequest } from '@src/core'
import type {
	CaptureExecutionResult,
	CaptureInvocationInterface,
	CaptureIntegrityOptions,
	CaptureNarratorInterface,
	CaptureProject,
	CaptureReceiptInput,
	CaptureRegistrarInterface,
	CaptureRegistrarOptions,
	CaptureRegistryArguments,
	CaptureWriteHandler,
} from './types.js'
import { existsSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { attempt, isFailure, parseJSON, settle } from '@orkestrel/contract'
import {
	CAPTURE_REGISTRY_FILE,
	CAPTURE_VERSION,
	CaptureError,
	describeCaptureError,
	describeCaptureRequest,
	isCapturePath,
	isCaptureRegistry,
	isCaptureRun,
	readCaptureReport,
	validateCaptureRun,
} from '@src/core'
import { CaptureDiscovery } from './CaptureDiscovery.js'
import { CaptureIntegrity } from './CaptureIntegrity.js'
import { CaptureInvocation } from './CaptureInvocation.js'
import { CaptureNarrator } from './CaptureNarrator.js'
import {
	CAPTURE_EXIT,
	CAPTURE_PROGRESS_SUFFIX,
	CAPTURE_REGISTRY_LINE,
	CAPTURE_REGISTRY_STAGE,
	CAPTURE_RUNS_DIRECTORY,
	CAPTURE_VITEST_ENTRY,
} from './constants.js'
import {
	buildCaptureArguments,
	requireCaptureContained,
	describeCaptureFault,
	describeCaptureHolders,
	buildCaptureIntegrityOptions,
	buildCaptureRegistry,
	computeCaptureHash,
	readCaptureInputs,
	readCaptureLookupJournal,
	readCaptureManifest,
	matchesCaptureVersionRefusal,
	readCaptureRegistryArguments,
	renderCaptureRegistry,
	renderCaptureStage,
	requireCaptureProjects,
	resolveCaptureRelative,
	writeCaptureDocument,
	resolveCaptureExit,
} from './helpers.js'

/**
 * Refreshes the accepted registry from one complete capture-free journey stage over the selected variants.
 *
 * @remarks
 * The refresh is the one route that bootstraps or replaces the registry the stage transaction
 * requires, so it cannot stamp through the integrity engine. It reads the wrapper through the same
 * discovery the runner uses, takes the same invocation entity, request file, and Vitest child, and runs
 * every selected producing variant in one stage, one child that receives each variant's project, with
 * the `all` selector and no capture variable. The stage passes no tag filter, so it runs the whole
 * suite, which stands in for the consumer's complete test run. It reads the stage's reporter once and each variant's
 * final record, takes each project's input population before and after, and builds one receipt per
 * variant, all naming the one reporter, through `buildCaptureRegistry`. The registry is written to a
 * candidate beside its target, read back through the integrity engine, and only then renamed into
 * place, so a registry the engine would refuse never replaces a good one. With `--variant`, the
 * existing registry's receipts for the other declared variants are kept. It never widens a scoped
 * run into a refresh and refuses while another runner holds a request file in the request directory.
 * Before any stage, it reads the inherited manifest and lookup journal: it refuses a document of
 * another version with that refusal's own removal and refresh commands alone, and an unsupported
 * schema with the file to inspect and repair.
 *
 * @example
 * ```ts
 * const registrar = new CaptureRegistrar({
 * 	root: process.cwd(),
 * 	config: 'configs/app/vite.journey.config.ts',
 * 	requests: 'tmp/capture',
 * 	argv: [],
 * })
 * const exit = await registrar.execute()
 * ```
 */
export class CaptureRegistrar implements CaptureRegistrarInterface {
	readonly #options: CaptureRegistrarOptions
	readonly #stdout: CaptureWriteHandler
	readonly #stderr: CaptureWriteHandler
	readonly #narrator: CaptureNarratorInterface

	/**
	 * Binds the workspace, the wrapper default, the request directory, and the command line.
	 *
	 * @param options - The workspace, the wrapper default, the request directory, the command line, and optional output writers
	 */
	constructor(options: CaptureRegistrarOptions) {
		this.#options = options
		this.#stdout = options.stdout ?? process.stdout.write.bind(process.stdout)
		this.#stderr = options.stderr ?? process.stderr.write.bind(process.stderr)
		this.#narrator = new CaptureNarrator({
			...(options.progress === undefined ? {} : { mode: options.progress }),
			...(options.environment === undefined ? {} : { environment: options.environment }),
			...(options.stderr === undefined ? {} : { stream: options.stderr }),
			...(options.tty === undefined ? {} : { tty: options.tty }),
			...(options.columns === undefined ? {} : { columns: options.columns }),
		})
	}

	async execute(): Promise<number> {
		const { root, requests, argv, config } = this.#options
		const invocation = new CaptureInvocation({
			command: 'journey',
			root,
			requests,
			stdout: this.#stdout,
			stderr: this.#stderr,
		})
		invocation.attach()
		try {
			invocation.prepare()
			const parsed = readCaptureRegistryArguments(argv, root, config)
			const description = await new CaptureDiscovery({
				root,
				config: parsed.config,
				invocation,
				...(parsed.mode === undefined ? {} : { mode: parsed.mode }),
				...(this.#options.deadline === undefined ? {} : { deadline: this.#options.deadline }),
			}).describe()
			return await this.#refresh(
				invocation,
				parsed,
				description.projects.map((entry) => entry.project),
			)
		} catch (error) {
			if (resolveCaptureExit(error) === 64)
				rmSync(invocation.directory, { recursive: true, force: true })
			this.#narrator.clear()
			this.#stderr(`${describeCaptureError(error)}\n`)
			return resolveCaptureExit(error)
		} finally {
			await invocation
				.release()
				.catch((error: unknown) =>
					this.#stderr(`Capture cleanup failed: ${describeCaptureError(error)}\n`),
				)
		}
	}

	async #refresh(
		invocation: CaptureInvocationInterface,
		parsed: CaptureRegistryArguments,
		projects: readonly CaptureProject[],
	): Promise<number> {
		const { root } = this.#options
		const primary = requireCaptureProjects(projects)
		const declared = [...new Set(projects.flatMap((project) => project.variants))]
		for (const variant of parsed.variants) {
			if (!declared.includes(variant))
				throw new CaptureError(
					`Unknown variant; ${describeCaptureFault('--variant', variant, 'a producing variant declared by the wrapper', declared)}`,
					{ code: 'USAGE', context: { variant } },
				)
		}
		const variants = declared.filter(
			(variant) => parsed.variants.length === 0 || parsed.variants.includes(variant),
		)
		const selected = variants.map((variant) => {
			const project = projects.find((candidate) => candidate.variant === variant)
			if (project === undefined)
				throw new CaptureError(`The wrapper declares no journey project for ${variant}`, {
					code: 'HOST',
					context: { variant },
				})
			return project
		})
		const directory = resolveCaptureRelative(root, primary.directory)
		const target = `${directory}/${CAPTURE_REGISTRY_FILE}`
		const candidate = `${target}.${invocation.id}.candidate`
		// Validate the physical publication roots before a stage can write a run or a candidate.
		const options = buildCaptureIntegrityOptions(root, primary)
		const integrity = new CaptureIntegrity({
			...options,
			registry: candidate,
		})
		this.#inherit(options)
		const holders = invocation.holders()
		if (holders.length > 0)
			throw new CaptureError(
				`${describeCaptureHolders(holders, this.#options.requests)}; the registry refresh starts only while no runner is mid-stage`,
				{ code: 'STAGE', context: { holders: holders.map((holder) => holder.pid) } },
			)
		// A receipt this run keeps must still match its reporter bytes, so an altered one refuses before any journey runs.
		const retained = parsed.variants.length === 0 ? [] : this.#retain(target, variants, declared)
		if (retained.length > 0) buildCaptureRegistry(retained)
		if (invocation.interrupted) return CAPTURE_EXIT.failed
		const imports = await this.#stage(invocation, parsed, primary, selected)
		if (invocation.interrupted) return CAPTURE_EXIT.failed
		const registry = buildCaptureRegistry([...retained, ...imports])
		const path = resolve(root, candidate)
		requireCaptureContained(root, path)
		try {
			writeCaptureDocument(path, registry, invocation.signal)
			// The engine reads the candidate exactly as it will read the registry, before anything is replaced.
			await integrity.read({ selector: 'all' })
			invocation.signal.throwIfAborted()
			requireCaptureContained(root, path)
			requireCaptureContained(root, resolve(root, target))
			renameSync(path, resolve(root, target))
		} finally {
			if (attempt(() => requireCaptureContained(root, path)).success) rmSync(path, { force: true })
		}
		this.#narrator.line(
			renderCaptureRegistry(registry.entries.length, { variants: registry.receipts.length }),
		)
		this.#stdout(
			`${CAPTURE_REGISTRY_LINE} ${JSON.stringify({
				file: target,
				digest: registry.digest,
				variants: registry.receipts.map((receipt) => receipt.variant),
				refreshed: variants,
				entries: registry.entries.length,
			})}\n`,
		)
		return CAPTURE_EXIT.passed
	}

	#inherit(options: CaptureIntegrityOptions): void {
		for (const file of [options.manifest, options.lookups]) {
			const path = resolve(options.root, file)
			try {
				requireCaptureContained(options.root, path)
				if (!existsSync(path)) continue
				const value: unknown = parseJSON(readFileSync(path, 'utf8'))
				if (file === options.manifest) readCaptureManifest(value, file)
				else readCaptureLookupJournal(value, file)
			} catch (error) {
				if (matchesCaptureVersionRefusal(error)) throw error
				throw new CaptureError(
					`Cannot refresh the registry with inherited evidence at ${JSON.stringify(file)}: ${describeCaptureError(error)}; inspect and repair this file before retrying`,
					{ code: 'EVIDENCE', cause: error, context: { file } },
				)
			}
		}
	}

	async #stage(
		invocation: CaptureInvocationInterface,
		parsed: CaptureRegistryArguments,
		primary: CaptureProject,
		selected: readonly CaptureProject[],
	): Promise<readonly CaptureReceiptInput[]> {
		const { root } = this.#options
		const stage = CAPTURE_REGISTRY_STAGE
		const variants = selected.map((project) => project.variant)
		const reportFile = resolve(invocation.directory, `${stage}.json`)
		const log = resolve(invocation.directory, `${stage}.log`)
		const records = `${resolveCaptureRelative(root, primary.directory)}/${CAPTURE_RUNS_DIRECTORY}/${invocation.id}/${stage}`
		const args = buildCaptureArguments({
			entry: resolve(root, CAPTURE_VITEST_ENTRY),
			config: parsed.config,
			report: reportFile,
			progress: resolve(invocation.directory, `${stage}${CAPTURE_PROGRESS_SUFFIX}`),
			...(parsed.bail === undefined ? {} : { bail: parsed.bail }),
			projects: selected.map((project) => project.name),
			final: primary.final,
			...(parsed.mode === undefined ? {} : { mode: parsed.mode }),
		})
		const request: CaptureRequest = {
			version: CAPTURE_VERSION,
			id: invocation.id,
			stage,
			config: resolveCaptureRelative(root, parsed.config),
			pid: process.pid,
			command: 'journey',
			...(parsed.mode === undefined ? {} : { mode: parsed.mode }),
			selector: 'all',
			variants,
			args,
		}
		const snapshots = selected.map((project) => ({
			project,
			before: readCaptureInputs(root, project.inputs),
		}))
		const projectNames = selected.map((project) => project.name)
		const started = Date.now()
		rmSync(reportFile, { force: true })
		this.#stdout(
			`registry ${stage}: ${variants.join(', ')}; all; report=${reportFile}; records=${records}/<variant>.json\n`,
		)
		this.#narrator.line(renderCaptureStage(stage, 'starting', projectNames, 'all'))
		const ran = await settle(() => this.#run(invocation, request, log))
		if (isFailure(ran)) {
			this.#narrator.line(renderCaptureStage(stage, 'failed', projectNames, 'all'))
			throw ran.error
		}
		const outcome = ran.value
		try {
			if (invocation.interrupted)
				throw new CaptureError('Runner interrupted', {
					code: 'STAGE',
					context: { stage, variants },
				})
			const subject = `The registry journey for ${variants.join(', ')} in stage ${stage}`
			if (outcome.code !== 0 || outcome.signal !== null)
				throw new CaptureError(
					`${subject} did not exit successfully (${String(outcome.code ?? outcome.signal)})`,
					{
						code: 'STAGE',
						context: { stage, variants, code: outcome.code, signal: outcome.signal },
					},
				)
			if (!existsSync(reportFile))
				throw new CaptureError(`${subject} wrote no reporter at ${reportFile}`, {
					code: 'EVIDENCE',
					context: { stage, variants },
				})
			const text = readFileSync(reportFile, 'utf8')
			const report = readCaptureReport(parseJSON(text))
			if (report.start < started || report.end > Date.now())
				throw new CaptureError('Reporter does not belong to this refresh', { code: 'EVIDENCE' })
			const file = resolveCaptureRelative(root, reportFile)
			const digest = computeCaptureHash(text)
			const receipts = snapshots.map(({ project, before }): CaptureReceiptInput => {
				const variant = project.variant
				const record = `${records}/${variant}.json`
				if (!existsSync(resolve(root, record)))
					throw new CaptureError(
						`The registry journey for ${variant} wrote no final record at ${record}`,
						{
							code: 'EVIDENCE',
							context: { variant },
						},
					)
				const run: unknown = parseJSON(readFileSync(resolve(root, record), 'utf8'))
				if (
					!isCaptureRun(run) ||
					run.request === undefined ||
					run.variant !== variant ||
					describeCaptureRequest(run.request) !== describeCaptureRequest(request)
				)
					throw new CaptureError(`Invalid or mismatched final record: ${record}`, {
						code: 'EVIDENCE',
					})
				if (Date.parse(run.time) < started || Date.parse(run.time) > report.end)
					throw new CaptureError('Final record time does not belong to this refresh', {
						code: 'EVIDENCE',
					})
				validateCaptureRun(run, report, project.name)
				if (!run.complete)
					throw new CaptureError(
						`The registry journey for ${variant} was not a complete run; a refresh imports complete runs only`,
						{ code: 'EVIDENCE', context: { variant } },
					)
				if (JSON.stringify(readCaptureInputs(root, project.inputs)) !== JSON.stringify(before))
					throw new CaptureError('Bounded host inputs or membership changed during the refresh', {
						code: 'STAGE',
						context: { variant },
					})
				return {
					receipt: {
						version: CAPTURE_VERSION,
						variant,
						time: run.time,
						report: { file, digest },
						inputs: before,
						declarations: run.declarations,
						registry: run.registry,
						complete: run.complete,
					},
					report: text,
					outcome,
					capped: false,
				}
			})
			const count = receipts.reduce(
				(total, entry) => total + entry.receipt.registry.entries.length,
				0,
			)
			this.#narrator.line(renderCaptureStage(stage, 'completed', projectNames, 'all', count))
			return receipts
		} catch (error) {
			this.#narrator.line(renderCaptureStage(stage, 'failed', projectNames, 'all'))
			throw error
		}
	}

	async #run(
		invocation: CaptureInvocationInterface,
		request: CaptureRequest,
		log: string,
	): Promise<CaptureExecutionResult> {
		try {
			invocation.publish(request)
			return await invocation.spawn(request.args, log, false)
		} finally {
			invocation.retract()
		}
	}

	#retain(
		target: string,
		refreshed: readonly string[],
		declared: readonly string[],
	): readonly CaptureReceiptInput[] {
		const { root } = this.#options
		const path = resolve(root, target)
		if (!existsSync(path)) return []
		const registry: unknown = parseJSON(readFileSync(path, 'utf8'))
		if (!isCaptureRegistry(registry))
			throw new CaptureError(
				`The existing registry is invalid and cannot keep the variants this run leaves out; refresh every producing variant to replace it: ${target}`,
				{ code: 'EVIDENCE' },
			)
		return registry.receipts
			.filter(
				(receipt) => declared.includes(receipt.variant) && !refreshed.includes(receipt.variant),
			)
			.map((receipt) => {
				if (!isCapturePath(receipt.report.file) || !existsSync(resolve(root, receipt.report.file)))
					throw new CaptureError(
						`The retained receipt for ${receipt.variant} has no reporter at ${JSON.stringify(receipt.report.file)}; refresh every producing variant`,
						{ code: 'EVIDENCE', context: { variant: receipt.variant } },
					)
				return {
					receipt,
					report: readFileSync(resolve(root, receipt.report.file), 'utf8'),
					outcome: { code: 0, signal: null },
					capped: false,
				}
			})
	}
}
