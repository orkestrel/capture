import type { Result } from '@orkestrel/contract'
import type { ProgressSpanEvent } from '@orkestrel/test/server'
import type { CapturePortfolioRoot, CaptureRequest } from '@src/core'
import type {
	CaptureChangePlan,
	CaptureIntegrityInterface,
	CaptureIntegrityOptions,
	CaptureInvocationInterface,
	CaptureNarratorInterface,
	CaptureOutcome,
	CaptureOwnerOutcome,
	CaptureProject,
	CaptureRunnerArguments,
	CaptureRunnerInterface,
	CaptureRunnerOptions,
	CaptureRunPlan,
	CaptureStagePlan,
	CaptureWriteHandler,
} from './types.js'
import { appendFileSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { attempt, isFailure, isSuccess, settle } from '@orkestrel/contract'
import {
	CAPTURE_LOOKUPS_FILE,
	CAPTURE_MANIFEST_FILE,
	CAPTURE_REGISTRY_FILE,
	CAPTURE_VERSION,
	CaptureError,
	describeCaptureError,
	isCaptureError,
	isCapturePath,
} from '@src/core'
import { CaptureDiscovery } from './CaptureDiscovery.js'
import { CaptureIntegrity } from './CaptureIntegrity.js'
import { CaptureInvocation } from './CaptureInvocation.js'
import { CaptureNarrator } from './CaptureNarrator.js'
import {
	CAPTURE_COMMAND_NAMES,
	CAPTURE_EXIT,
	CAPTURE_PROGRESS_SUFFIX,
	CAPTURE_RECOVERIES,
	CAPTURE_RUNS_DIRECTORY,
	CAPTURE_STAGES,
	CAPTURE_STATUS_RECOVERIES,
	CAPTURE_VITEST_ENTRY,
} from './constants.js'
import {
	buildCaptureArguments,
	buildCaptureFilter,
	collectCaptureOwners,
	describeCaptureSelectorFault,
	readCaptureArguments,
	renderCaptureCommand,
	renderCaptureRegistry,
	renderCaptureStage,
	requireCaptureProjects,
	resolveCaptureRelative,
	resolveCaptureStages,
	resolveCaptureVariants,
	resolveCaptureExit,
	resolveCaptureStandalone,
	readCaptureTitles,
	describeCaptureMembers,
	describeCaptureFault,
	requireCaptureSelection,
	readCaptureVariants,
	matchesCaptureVersionRefusal,
} from './helpers.js'

/**
 * Drives selected owners through one journey stage or staged frame captures.
 *
 * @remarks
 * The wrapper and the installed Vitest supply the registry and the execution protocol, and the
 * wrapper's provided values supply every name the runner uses: the variants, the first-stage
 * variant, the final case, and the portfolio roots. The runner never loads the wrapper itself: a
 * `CaptureDiscovery` runs the consumer's installed Vitest in discovery mode and reads back the host
 * description the wrapper writes, so the runner imports neither Vite nor Vitest. It creates one
 * discovery invocation per `execute` call and a separate invocation per changed owner, and holds
 * none of that call's state itself.
 *
 * @example
 * ```ts
 * const runner = new CaptureRunner({
 * 	command: 'journey',
 * 	root: process.cwd(),
 * 	config: 'configs/app/vite.journey.config.ts',
 * 	requests: 'tmp/units',
 * 	argv: ['pages:mail', '--variant', 'light-390'],
 * })
 * const exit = await runner.execute()
 * ```
 */
export class CaptureRunner implements CaptureRunnerInterface {
	readonly #options: CaptureRunnerOptions
	readonly #stdout: CaptureWriteHandler
	readonly #stderr: CaptureWriteHandler
	readonly #narrator: CaptureNarratorInterface

	/**
	 * Binds the command, the workspace, and the command line.
	 *
	 * @param options - The command, the workspace, the wrapper default, the request directory, and the command line
	 */
	constructor(options: CaptureRunnerOptions) {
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
		const { command, root, requests, argv, config } = this.#options
		const invocation = new CaptureInvocation({
			command,
			root,
			requests,
			stdout: this.#stdout,
			stderr: this.#stderr,
		})
		invocation.attach()
		const invocations: CaptureInvocationInterface[] = [invocation]
		// The NEXT commands the outcome's reports record for stdout after the report they follow.
		const reports: string[] = []
		const argumentsResult = attempt(() => readCaptureArguments(argv, command, root, config))
		const described = await settle(() => this.#describe(invocation, argumentsResult))
		const result = isFailure(described)
			? described
			: await settle(() =>
					this.#dispatch(
						invocation,
						invocations,
						reports,
						described.value.parsed,
						described.value.projects,
					),
				)
		try {
			const code = isSuccess(result) ? result.value : resolveCaptureExit(result.error)
			if (code === CAPTURE_EXIT.usage)
				rmSync(invocation.directory, { recursive: true, force: true })
			this.#conclude(
				result,
				invocations,
				reports,
				argumentsResult.success ? argumentsResult.value : undefined,
				isSuccess(described) ? described.value.projects : [],
			)
			return code
		} finally {
			await invocation
				.release()
				.catch((error: unknown) =>
					this.#stderr(`Capture cleanup failed: ${describeCaptureError(error)}\n`),
				)
		}
	}

	// Prepares the invocation, then reads the wrapper's projects through the discovery child.
	async #describe(
		invocation: CaptureInvocationInterface,
		argumentsResult: Result<CaptureRunnerArguments>,
	): Promise<{
		readonly parsed: CaptureRunnerArguments
		readonly projects: readonly CaptureProject[]
	}> {
		const { root } = this.#options
		invocation.prepare()
		if (!argumentsResult.success) throw argumentsResult.error
		const parsed = argumentsResult.value
		const description = await new CaptureDiscovery({
			root,
			config: parsed.config,
			invocation,
			...(parsed.mode === undefined ? {} : { mode: parsed.mode }),
			...(this.#options.deadline === undefined ? {} : { deadline: this.#options.deadline }),
		}).describe()
		return { parsed, projects: description.projects.map((entry) => entry.project) }
	}

	async #dispatch(
		invocation: CaptureInvocationInterface,
		invocations: CaptureInvocationInterface[],
		reports: string[],
		parsed: CaptureRunnerArguments,
		projects: readonly CaptureProject[],
	): Promise<number> {
		const { command } = this.#options
		if (parsed.selector !== undefined) {
			requireCaptureSelection(parsed.selector, [], projects, [], parsed.portfolio)
		}
		if (command !== 'stale' && parsed.variants.length > 0)
			resolveCaptureVariants(parsed.variants, projects)
		// An unknown or missing owner refuses before --case reads the registry, so it is never a registry condition.
		if (command !== 'stale' && parsed.changed === undefined)
			this.#scope(parsed.selector, collectCaptureOwners(projects))
		if (command !== 'stale' && parsed.case !== undefined) {
			this.#case(requireCaptureProjects(projects), parsed.case, parsed.selector)
		}
		if (command !== 'stale' && parsed.changed !== undefined) {
			return await this.#changed(invocation, invocations, reports, command, parsed, projects)
		}
		return command === 'stale'
			? await this.#check(parsed, projects, reports)
			: await this.#run(invocation, command, parsed, projects, reports)
	}

	// Prints the outcome's NEXT commands once each in first-seen order, a refusal's in the same write.
	#conclude(
		result: Result<number>,
		invocations: readonly CaptureInvocationInterface[],
		reports: readonly string[],
		parsed: CaptureRunnerArguments | undefined,
		projects: readonly CaptureProject[],
	): void {
		const { command } = this.#options
		// A refusal with no report line derives its recovery from its condition and any interrupt of the call.
		const lines =
			reports.length > 0 || isSuccess(result) || parsed === undefined
				? reports
				: this.#recover(
						result.error,
						parsed,
						parsed.selector,
						invocations.some((entry) => entry.interrupted),
						projects,
					)
		const next = [...new Set(lines)].map((line) => `NEXT ${line}\n`).join('')
		if (reports.length > 0 && next !== '') this.#stdout(next)
		if (isSuccess(result)) return
		const ran = Object.values(CAPTURE_STAGES).filter((stage) =>
			invocations.some((entry) =>
				entry.launched(resolve(entry.directory, `${command}-${stage}.log`)),
			),
		)
		this.#narrator.clear()
		this.#stderr(
			`${describeCaptureError(result.error)}\n${ran.length === 0 ? 'No execution child ran; the command was refused before execution.' : `Execution stopped after stages: ${ran.join(', ')}; no later stage ran.`}\n${reports.length > 0 ? '' : next}`,
		)
	}

	async #changed(
		discovery: CaptureInvocationInterface,
		invocations: CaptureInvocationInterface[],
		reports: string[],
		command: CaptureRequest['command'],
		parsed: CaptureRunnerArguments,
		projects: readonly CaptureProject[],
	): Promise<number> {
		const { root, requests } = this.#options
		const primary = requireCaptureProjects(projects)
		const plan = this.#changes(parsed, primary)
		if (discovery.interrupted) throw new CaptureError('Runner interrupted', { code: 'STAGE' })
		for (const change of plan.changes) this.#stdout(`CHANGE ${JSON.stringify(change)}\n`)
		const commands = plan.owners.map((owner) => renderCaptureCommand(command, parsed, owner, root))
		const shared = plan.changes.filter((change) => change.classification === 'shared')
		const complete = this.#complete(parsed)
		for (const next of commands) this.#stdout(`COMMAND ${next}\n`)
		const variants = resolveCaptureVariants(parsed.variants, projects)
		if (shared.length > 0) {
			this.#stderr(
				`Shared journey inputs cannot be narrowed because every destination reads them: ${describeCaptureMembers(shared.map((change) => change.path))}\n`,
			)
			this.#stdout(
				`SUMMARY ${JSON.stringify({ run: [], passed: [], failed: [], notrun: plan.owners, reason: 'shared inputs require an explicit journey selection' })}\n`,
			)
			reports.push(...commands, complete)
			return CAPTURE_EXIT.usage
		}
		if (plan.owners.length === 0) {
			this.#stdout(
				`No journey input changed\nSUMMARY ${JSON.stringify({ run: [], passed: [], failed: [], notrun: [], reason: 'only outside paths or no changed paths' })}\n`,
			)
			reports.push(complete)
			return parsed.plan ? CAPTURE_EXIT.passed : CAPTURE_EXIT.failed
		}
		const selectors = collectCaptureOwners(projects)
		for (const owner of plan.owners) {
			const fault = describeCaptureSelectorFault(owner, selectors)
			if (fault !== undefined) throw new CaptureError(fault, { code: 'HOST' })
			if (parsed.case !== undefined) this.#case(primary, parsed.case, owner)
			if (parsed.plan) await this.#resolve(this.#integrity(primary), parsed, owner, variants)
		}
		if (discovery.interrupted) throw new CaptureError('Runner interrupted', { code: 'STAGE' })
		if (parsed.plan) {
			this.#stdout(
				`SUMMARY ${JSON.stringify({ run: [], passed: [], failed: [], notrun: plan.owners, reason: '--plan starts no execution child' })}\n`,
			)
			reports.push(...commands)
			return CAPTURE_EXIT.passed
		}
		await discovery.release()
		discovery.attach()
		const outcomes: CaptureOwnerOutcome[] = []
		// The NEXT lines each failed owner's run recorded, in owner order.
		const recorded: string[] = []
		for (const owner of plan.owners) {
			if (discovery.interrupted) break
			const invocation = new CaptureInvocation({
				command,
				root,
				requests,
				stdout: this.#stdout,
				stderr: this.#stderr,
			})
			invocations.push(invocation)
			invocation.attach()
			const owned = { ...parsed, selector: owner }
			const lines: string[] = []
			try {
				if (discovery.interrupted) break
				// A refusal before execution, an unusable request directory included, fails this owner alone.
				const settled = await settle(() => {
					invocation.prepare()
					return this.#run(invocation, command, owned, projects, lines)
				})
				if (isFailure(settled)) {
					// A version refusal holds for every owner, so it ends the changed run.
					if (matchesCaptureVersionRefusal(settled.error)) throw settled.error
					this.#stderr(`${describeCaptureError(settled.error)}\n`)
					// A refusal before the owner's stage report recorded no line, so its condition names one.
					if (lines.length === 0)
						lines.push(...this.#recover(settled.error, owned, owner, false, projects))
				}
				const code = isSuccess(settled) ? settled.value : resolveCaptureExit(settled.error)
				if (code !== CAPTURE_EXIT.passed) recorded.push(...lines)
				outcomes.push({
					owner,
					code,
					ran: Object.values(CAPTURE_STAGES).some((stage) =>
						invocation.launched(resolve(invocation.directory, `${command}-${stage}.log`)),
					),
				})
			} finally {
				await invocation
					.release()
					.catch((error: unknown) =>
						this.#stderr(`Capture cleanup failed: ${describeCaptureError(error)}\n`),
					)
			}
			if (outcomes.some((outcome) => outcome.code !== CAPTURE_EXIT.passed)) break
		}
		const failed = outcomes.filter((outcome) => outcome.code !== CAPTURE_EXIT.passed)
		const notrun = plan.owners.filter(
			(owner) => !outcomes.some((outcome) => outcome.owner === owner && outcome.ran),
		)
		this.#stdout(
			`SUMMARY ${JSON.stringify({
				run: outcomes.filter((outcome) => outcome.ran).map((outcome) => outcome.owner),
				passed: outcomes
					.filter((outcome) => outcome.code === CAPTURE_EXIT.passed)
					.map((outcome) => outcome.owner),
				failed: failed.map((outcome) => outcome.owner),
				notrun,
				reason: discovery.interrupted
					? 'interrupted'
					: failed.length > 0
						? 'stopped at the first red owner'
						: 'every selected owner passed',
			})}\n`,
		)
		reports.push(
			...(failed.length === 0 && notrun.length === 0
				? [complete]
				: [
						...recorded,
						...notrun.map((owner) => renderCaptureCommand(command, parsed, owner, root)),
					]),
		)
		return failed.at(0)?.code ?? (discovery.interrupted ? CAPTURE_EXIT.failed : CAPTURE_EXIT.passed)
	}

	// Returns the run's selector, or refuses a missing or unknown one as usage.
	#scope(selector: string | undefined, selectors: readonly string[]): string {
		if (selector === undefined) throw new CaptureError(this.#usage(selectors), { code: 'USAGE' })
		const fault = describeCaptureSelectorFault(selector, selectors)
		if (fault !== undefined) throw new CaptureError(fault, { code: 'USAGE', context: { selector } })
		return selector
	}

	#case(primary: CaptureProject, name: string, selector?: string): void {
		const { root } = this.#options
		const titles = readCaptureTitles(
			root,
			resolve(root, primary.directory, CAPTURE_REGISTRY_FILE),
			selector,
		)
		if (!Object.hasOwn(titles, name))
			throw new CaptureError(
				`Unknown case; ${describeCaptureFault('--case', name, "a case in the selected owner's accepted registry reporter collection", Object.keys(titles))}`,
				{ code: 'USAGE' },
			)
	}

	#changes(parsed: CaptureRunnerArguments, primary: CaptureProject): CaptureChangePlan {
		try {
			if (parsed.changed === undefined)
				throw new CaptureError('Missing value: --changed', { code: 'USAGE' })
			return this.#integrity(primary).changed(parsed.changed)
		} catch (error) {
			if (matchesCaptureVersionRefusal(error)) throw error
			throw new CaptureError(
				`${describeCaptureError(error)}\nNo owner ran; changed selection was refused.`,
				{ code: isCaptureError(error) ? error.code : 'EVIDENCE', cause: error },
			)
		}
	}

	async #run(
		invocation: CaptureInvocationInterface,
		command: CaptureRequest['command'],
		parsed: CaptureRunnerArguments,
		projects: readonly CaptureProject[],
		reports: string[],
	): Promise<number> {
		const { root } = this.#options
		const primary = requireCaptureProjects(projects)
		const selectors = collectCaptureOwners(projects)
		const selector = this.#scope(parsed.selector, selectors)
		const variants = resolveCaptureVariants(parsed.variants, projects)
		const integrity = this.#integrity(primary)
		const selected = await this.#resolve(integrity, parsed, selector, variants)
		const plan: CaptureRunPlan = {
			command,
			projects,
			selector,
			filter: buildCaptureFilter(command, selector, selectors),
			...(selected === undefined ? {} : { case: selected }),
			...(parsed.state === undefined ? {} : { state: parsed.state }),
			final: primary.final,
			directory: resolveCaptureRelative(root, primary.directory),
			config: resolveCaptureRelative(root, parsed.config),
			...(parsed.mode === undefined ? {} : { mode: parsed.mode }),
			...(parsed.bail === undefined ? {} : { bail: parsed.bail }),
		}
		const outcomes: CaptureOutcome[] = []
		const stages = resolveCaptureStages(variants, primary.first, command)
		const completed: CaptureStagePlan[] = []
		const result = await settle(() =>
			this.#stages(invocation, integrity, plan, stages, outcomes, completed),
		)
		const ran = stages.filter((stage) =>
			invocation.launched(resolve(invocation.directory, `${command}-${stage.name}.log`)),
		)
		const notrun = stages.filter((stage) => !ran.includes(stage))
		const failed = ran.filter((stage) => !completed.includes(stage))
		const passed =
			completed.length === stages.length && outcomes.some((outcome) => outcome.count > 0)
		this.#stdout(
			`STAGES ${JSON.stringify({
				selector,
				run: ran.map((stage) => stage.name),
				passed: completed.map((stage) => stage.name),
				failed: failed.map((stage) => stage.name),
				notrun: notrun.map((stage) => stage.name),
				reason: invocation.interrupted
					? 'interrupted; no later stage ran'
					: passed
						? 'selected workload passed'
						: failed.length > 0
							? 'stage failed; no later stage ran'
							: notrun.length > 0
								? 'refused before execution'
								: 'empty selected workload',
			})}\n`,
		)
		// A passing whole-case journey of all is the complete journey; an unfinished stage reruns itself.
		reports.push(
			...(passed
				? command === 'journey' && selector === 'all' && parsed.case === undefined
					? []
					: [this.#complete(parsed)]
				: this.#recover(
						isFailure(result) ? result.error : undefined,
						parsed,
						selector,
						failed.length > 0 || invocation.interrupted,
						projects,
					)),
		)
		if (isFailure(result)) throw result.error
		return result.value
	}

	async #stages(
		invocation: CaptureInvocationInterface,
		integrity: CaptureIntegrityInterface,
		plan: CaptureRunPlan,
		stages: readonly CaptureStagePlan[],
		outcomes: CaptureOutcome[],
		completed: CaptureStagePlan[],
	): Promise<number> {
		for (const stage of stages) {
			if (invocation.interrupted) return CAPTURE_EXIT.failed
			outcomes.push(...(await this.#stage(invocation, integrity, plan, stage)))
			completed.push(stage)
		}
		for (const outcome of outcomes) {
			this.#stdout(`${outcome.project}: ${String(outcome.count)} owner-bearing passed cases\n`)
		}
		if (outcomes.every((outcome) => outcome.count === 0))
			throw new CaptureError('Empty selected workload: no requested project held applicable work', {
				code: 'SELECTION',
			})
		return CAPTURE_EXIT.passed
	}

	async #stage(
		invocation: CaptureInvocationInterface,
		integrity: CaptureIntegrityInterface,
		plan: CaptureRunPlan,
		stage: CaptureStagePlan,
	): Promise<readonly CaptureOutcome[]> {
		const { root } = this.#options
		const report = resolve(invocation.directory, `${plan.command}-${stage.name}.json`)
		const log = resolve(invocation.directory, `${plan.command}-${stage.name}.log`)
		const progress = resolve(invocation.directory, `${stage.name}${CAPTURE_PROGRESS_SUFFIX}`)
		const selected = stage.variants.flatMap((variant) =>
			plan.projects.filter((project) => project.variant === variant),
		)
		const args = buildCaptureArguments({
			entry: resolve(root, CAPTURE_VITEST_ENTRY),
			config: resolve(root, plan.config),
			report,
			progress,
			...(plan.bail === undefined ? {} : { bail: plan.bail }),
			projects: selected.map((project) => project.name),
			filter: plan.filter,
			...(plan.mode === undefined ? {} : { mode: plan.mode }),
			...(plan.case === undefined ? {} : { case: plan.case }),
			...(plan.case === undefined
				? {}
				: {
						titles: readCaptureTitles(root, resolve(root, plan.directory, CAPTURE_REGISTRY_FILE)),
					}),
			final: plan.final,
		})
		const request: CaptureRequest = {
			version: CAPTURE_VERSION,
			id: invocation.id,
			stage: stage.name,
			config: plan.config,
			pid: process.pid,
			command: plan.command,
			...(plan.mode === undefined ? {} : { mode: plan.mode }),
			selector: plan.selector,
			...(plan.case === undefined ? {} : { case: plan.case }),
			...(plan.state === undefined ? {} : { state: plan.state }),
			variants: stage.variants,
			args,
		}
		const projectNames = selected.map((project) => project.name)
		rmSync(report, { force: true })
		try {
			invocation.publish(request)
			this.#stdout(
				`${plan.command} ${stage.name}: ${stage.variants.join(', ')}; ${plan.selector}${plan.case === undefined ? '' : ' (case-scoped)'}; report=${report}; records=${plan.directory}/${CAPTURE_RUNS_DIRECTORY}/${invocation.id}/${stage.name}/<variant>.json\n`,
			)
			const started = performance.now()
			const stamped = await settle(() =>
				integrity.stamp({
					request,
					report: resolveCaptureRelative(root, report),
					signal: invocation.signal,
					projects: selected.map((project) => ({
						name: project.name,
						variant: project.variant,
						inputs: project.inputs,
						record: `${resolveCaptureRelative(root, project.directory)}/${CAPTURE_RUNS_DIRECTORY}/${request.id}/${request.stage}/${project.variant}.json`,
					})),
					execute: () => {
						this.#narrator.line(
							renderCaptureStage(stage.name, 'starting', projectNames, plan.selector),
						)
						return invocation.spawn(args, log, plan.command === 'capture')
					},
				}),
			)
			if (isFailure(stamped)) {
				if (invocation.launched(log)) {
					this.#narrator.line(renderCaptureStage(stage.name, 'failed', projectNames, plan.selector))
					this.#span(progress, plan, stage, 'failed', performance.now() - started)
				}
				throw stamped.error
			}
			const result = stamped.value
			// The stamp's own duration starts after the child exits, so the stage span reads the runner's clock.
			this.#span(progress, plan, stage, 'end', performance.now() - started)
			this.#stdout(
				`INTEGRITY ${JSON.stringify({
					command: plan.command,
					stage: stage.name,
					variants: stage.variants,
					stamps: result.entries.length,
					lookups: result.lookups.length,
					duration: result.duration,
				})}\n`,
			)
			const outcomes = result.projects.map((project) => ({
				project: project.project,
				variant: project.variant,
				count: project.passed.length,
			}))
			const passed = outcomes.reduce((total, outcome) => total + outcome.count, 0)
			this.#narrator.line(
				renderCaptureStage(stage.name, 'completed', projectNames, plan.selector, passed),
			)
			this.#narrator.line(
				renderCaptureRegistry(result.entries.length, { lookups: result.lookups.length }),
			)
			if (stage.name === CAPTURE_STAGES.first && outcomes.every((outcome) => outcome.count === 0)) {
				this.#stdout(
					`${stage.variants.join(', ')} is inapplicable; the rest stage carries ${plan.selector} when requested\n`,
				)
			}
			return outcomes
		} finally {
			invocation.retract()
		}
	}

	// Appends the stage's span line to its progress file; a failed append never fails the stage.
	#span(
		progress: string,
		plan: CaptureRunPlan,
		stage: CaptureStagePlan,
		phase: 'end' | 'failed',
		elapsed: number,
	): void {
		const duration = Math.max(0, Math.round(elapsed))
		const line: ProgressSpanEvent = {
			event: 'span',
			category: 'stage',
			label: `${plan.command}:${stage.name}`,
			phase,
			duration,
			detail: stage.variants.join(', '),
			time: duration,
			pid: process.pid,
		}
		attempt(() => appendFileSync(progress, `${JSON.stringify(line)}\n`))
	}

	async #resolve(
		integrity: CaptureIntegrityInterface,
		parsed: CaptureRunnerArguments,
		selector: string,
		variants: readonly string[],
	): Promise<string | undefined> {
		if (parsed.state === undefined) return parsed.case
		return await integrity
			.lookup({
				selector,
				variants,
				state: parsed.state,
				...(parsed.case === undefined ? {} : { case: parsed.case }),
			})
			.then((result) => result.case)
	}

	#integrity(
		primary: CaptureProject,
		standalone?: CapturePortfolioRoot,
	): CaptureIntegrityInterface {
		const { root } = this.#options
		const directory =
			standalone === undefined
				? resolveCaptureRelative(root, primary.directory)
				: standalone.directory
		if (!isCapturePath(directory))
			throw new CaptureError('The wrapper provides a directory outside the repository', {
				code: 'HOST',
				context: { directory },
			})
		const options: CaptureIntegrityOptions = {
			root,
			directory,
			inputs: primary.inputs,
			registry: `${directory}/${CAPTURE_REGISTRY_FILE}`,
			manifest: `${directory}/${CAPTURE_MANIFEST_FILE}`,
			lookups: `${directory}/${CAPTURE_LOOKUPS_FILE}`,
			portfolios: standalone === undefined ? primary.portfolios : [standalone],
		}
		const create = this.#options.integrity
		return create === undefined ? new CaptureIntegrity(options) : create(options)
	}

	async #check(
		parsed: CaptureRunnerArguments,
		projects: readonly CaptureProject[],
		reports: string[],
	): Promise<number> {
		const selector = parsed.selector
		if (selector === undefined)
			throw new CaptureError(
				`Usage: capture ${CAPTURE_COMMAND_NAMES.stale} <selector> [--variant <output>] [--state <state>] [--case <full name>] [--portfolio <name>]`,
				{ code: 'USAGE' },
			)
		const primary = requireCaptureProjects(projects)
		const standalone = resolveCaptureStandalone(primary.standalone, selector, parsed.portfolio)
		requireCaptureSelection(
			selector,
			parsed.variants,
			projects,
			readCaptureVariants(
				this.#options.root,
				resolve(
					this.#options.root,
					standalone?.directory ?? primary.directory,
					CAPTURE_REGISTRY_FILE,
				),
			),
		)
		// An omitted variant list reads every output variant of the selected registry destinations,
		// and refuses a declared producing variant the registry never attested.
		const result = await this.#integrity(primary, standalone).check({
			selector,
			declared: [...new Set(projects.flatMap((project) => project.variants))],
			...(parsed.variants.length === 0 ? {} : { variants: parsed.variants }),
			...(parsed.case === undefined ? {} : { case: parsed.case }),
			...(parsed.state === undefined ? {} : { state: parsed.state }),
			...(parsed.portfolio === undefined ? {} : { portfolio: parsed.portfolio }),
		})
		this.#stdout(`INTEGRITY ${JSON.stringify({ command: 'stale', ...result })}\n`)
		// A frames run over the selector restamps every variant and state, so the line names neither.
		if (
			standalone === undefined &&
			result.entries.some((entry) => CAPTURE_STATUS_RECOVERIES[entry.status] === 'capture')
		)
			reports.push(
				renderCaptureCommand(
					'capture',
					{
						config: parsed.config,
						variants: [],
						...(parsed.mode === undefined ? {} : { mode: parsed.mode }),
						...(parsed.case === undefined ? {} : { case: parsed.case }),
					},
					selector,
					this.#options.root,
				),
			)
		return result.entries.every((entry) => entry.status === 'current')
			? CAPTURE_EXIT.passed
			: CAPTURE_EXIT.failed
	}

	// Returns the commands that clear a refusal's condition, then the run's own when it left work unfinished.
	#recover(
		error: unknown,
		parsed: CaptureRunnerArguments,
		selector: string | undefined,
		unfinished: boolean,
		projects: readonly CaptureProject[],
	): readonly string[] {
		// A version refusal names its own recovery, and every command fails until that recovery runs.
		if (matchesCaptureVersionRefusal(error)) return []
		const { command, root } = this.#options
		const recovery = isCaptureError(error) ? CAPTURE_RECOVERIES[error.code] : undefined
		// The registry refresh writes the primary registry alone, so a standalone stale reading has no refresh.
		const standalone =
			command === 'stale' &&
			selector !== undefined &&
			resolveCaptureStandalone(
				projects.flatMap((project) => project.standalone),
				selector,
				parsed.portfolio,
			) !== undefined
		return [
			...(recovery === 'registry' && !standalone
				? [
						renderCaptureCommand(
							'registry',
							{
								config: parsed.config,
								variants: [],
								...(parsed.mode === undefined ? {} : { mode: parsed.mode }),
							},
							undefined,
							root,
						),
					]
				: []),
			...(recovery === 'journey' && selector !== undefined
				? [renderCaptureCommand('journey', parsed, selector, root)]
				: []),
			...(unfinished && selector !== undefined
				? [renderCaptureCommand(command, parsed, selector, root)]
				: []),
		]
	}

	// Renders the complete journey, which keeps the run's variants, mode, and wrapper.
	#complete(parsed: CaptureRunnerArguments): string {
		return renderCaptureCommand(
			'journey',
			{
				config: parsed.config,
				variants: parsed.variants,
				...(parsed.mode === undefined ? {} : { mode: parsed.mode }),
			},
			'all',
			this.#options.root,
		)
	}

	#usage(selectors: readonly string[]): string {
		const { command } = this.#options
		const state = command === 'capture' ? ' [--state <name>]' : ''
		return `Usage: capture ${CAPTURE_COMMAND_NAMES[command]} <selector> [--variant <name>] [--case <full name>]${state} [--config <file>]\nOr: capture ${CAPTURE_COMMAND_NAMES[command]} --changed <ref> [--plan] [--variant <name>] [--case <full name>]${state} [--config <file>]\nSelectors:\n${describeCaptureMembers(selectors.toSorted())}\nall (every declared scope; name it explicitly)`
	}
}
