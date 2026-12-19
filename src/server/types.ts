import type { ParseArgsOptionsConfig, parseArgs } from 'node:util'
import type { DuplexInterface } from '@orkestrel/process'
import type {
	ProgressDisplayMode,
	ProgressEvent,
	ProgressPluginInterface,
	ProgressRun,
} from '@orkestrel/test/server'
import type {
	CAPTURE_VERSION,
	CaptureCollectionReceipt,
	CaptureDeclaration,
	CaptureDestination,
	CaptureDigest,
	CaptureExpandedManifest,
	CaptureFreshness,
	CaptureLookup,
	CapturePortfolioRoot,
	CaptureProvided,
	CaptureReceipt,
	CaptureRegistry,
	CaptureRequest,
	CaptureRun,
	CaptureSelection,
	CaptureSources,
	CaptureStamp,
	CaptureViewport,
	CaptureWarning,
} from '@src/core'

/**
 * Names one command the runner executes: a journey, a frame capture, or a stale reading.
 *
 * @example
 * ```ts
 * const command: CaptureCommand = 'stale'
 * ```
 */
export type CaptureCommand = CaptureRequest['command'] | 'stale'

/**
 * Digests the exact bytes of one file reading and returns the lowercase hexadecimal digest.
 *
 * @example
 * ```ts
 * const hash: CaptureHashHandler = (bytes) => computeCaptureHash(bytes)
 * ```
 */
export type CaptureHashHandler = (bytes: Uint8Array) => string

/**
 * Reads a contained input through an owning operation's file snapshot memo.
 *
 * @returns The input digest, or undefined if the file vanished before its snapshot
 * @example
 * ```ts
 * const read: CaptureInputHandler = (file) => snapshots.get(file)?.image.digest
 * ```
 */
export type CaptureInputHandler = (file: string) => string | undefined

/**
 * Configures the engine's workspace and separate evidence documents.
 *
 * @remarks
 * `root` is the absolute workspace path. Every other path is repository-relative and
 * slash-separated. `directory` is the primary portfolio root and owns its run records.
 * `manifest` holds image stamps, `registry` holds the accepted complete-run registry, and
 * `lookups` holds a lookup journal bound to its predecessor manifest digest. A journey replaces
 * that journal after retaining unaffected receipts but cannot write the manifest. `portfolios`
 * authorizes physical image roots and scoped filename layouts the host supplies, including
 * auxiliary portfolios. `inputs` holds the native patterns for the complete bounded host input
 * population, including lookup membership. `hash` digests the bytes of every file reading.
 * Default: `computeCaptureHash`. The engine infers no portfolio, owner, source pattern, or
 * application path from a product name.
 *
 * @example
 * ```ts
 * const options: CaptureIntegrityOptions = {
 * 	root: process.cwd(),
 * 	directory: 'tmp/captures/states',
 * 	inputs: ['src/**'],
 * 	registry: 'tmp/captures/states/registry.json',
 * 	manifest: 'tmp/captures/states/manifest.json',
 * 	lookups: 'tmp/captures/states/lookups.json',
 * 	portfolios: [{ portfolio: 'states', directory: 'tmp/captures/states', scoped: true }],
 * }
 * ```
 */
export interface CaptureIntegrityOptions {
	readonly inputs: readonly string[]
	readonly root: string
	readonly directory: string
	readonly manifest: string
	readonly registry: string
	readonly lookups: string
	readonly portfolios: readonly CapturePortfolioRoot[]
	readonly hash?: CaptureHashHandler
}

/**
 * Supplies one selected project's expected final record and bounded input population.
 *
 * @remarks
 * `name` is the actual Vitest project name and `variant` is its producing variant, which can
 * differ from a destination's output variant. `record` is the repository-relative path bound to
 * the active request, never a raw direct-run substitute. `inputs` comes from that project's
 * wrapper provide and bounds attribution even on a first capture. Every requested variant
 * requires a project and a final record, including projects whose selected owner population is
 * inapplicable.
 *
 * @example
 * ```ts
 * const project: CaptureStageProject = {
 * 	name: 'journey:light-390',
 * 	variant: 'light-390',
 * 	record: 'tmp/captures/states/runs/a/narrow/light-390.json',
 * 	inputs: ['src/**'],
 * }
 * ```
 */
export interface CaptureStageProject {
	readonly name: string
	readonly variant: string
	readonly record: string
	readonly inputs: readonly string[]
}

/**
 * Carries the supervised child outcome without treating a signal as a successful exit.
 *
 * @remarks
 * The null values mirror the native child outcome. `signal` carries the fleet's signal string.
 * `pid` is the id of the child the runner spawned, when it spawned one, and `expired` is present
 * and `true` only when the runner ended
 * the child because its deadline passed. Observation cutoffs and writer failures throw instead of
 * returning an outcome that could authorize evidence.
 *
 * @example
 * ```ts
 * const result: CaptureExecutionResult = { code: 0, signal: null }
 * ```
 */
export interface CaptureExecutionResult {
	readonly code: number | null
	readonly signal: string | null
	readonly pid?: number
	readonly expired?: boolean
}

/**
 * Carries the typed values and tokens of a strictly parsed capture command line.
 *
 * @example
 * ```ts
 * const parsed: CaptureParsedArguments<typeof CAPTURE_COMMAND_OPTIONS.journey> = readCaptureOptions(argv, CAPTURE_COMMAND_OPTIONS.journey, usage)
 * ```
 */
export type CaptureParsedArguments<Options extends ParseArgsOptionsConfig> = {
	readonly [
		Key in keyof ReturnType<
			typeof parseArgs<{
				readonly options: Options
				readonly tokens: true
				readonly strict: true
				readonly allowPositionals: true
				readonly allowNegative: true
			}>
		>
	]: Readonly<
		ReturnType<
			typeof parseArgs<{
				readonly options: Options
				readonly tokens: true
				readonly strict: true
				readonly allowPositionals: true
				readonly allowNegative: true
			}>
		>[Key]
	>
}

/**
 * Executes the runner's child after the engine captures its input snapshot.
 *
 * @returns The real child close outcome after its output streams close.
 * @remarks
 * The runner retains argv, environment, request-file, log, process, and interruption ownership.
 * This callback starts no alternate runner and is invoked at most once. Throwing, interruption,
 * a signal, or a nonzero exit prevents any evidence commit.
 *
 * @example
 * ```ts
 * const execute: CaptureExecutionHandler = async () => ({ code: 0, signal: null })
 * ```
 */
export type CaptureExecutionHandler = () => Promise<CaptureExecutionResult>

/**
 * Binds a stage transaction to its exact request, projects, reporter, and process boundary.
 *
 * @remarks
 * `report` is the invocation-specific repository-relative Vitest JSON reporter path. Before
 * `execute`, the engine validates paths and snapshots each project's expanded input membership
 * and bytes, existing image identities, records, and reporter. After successful execution, it
 * validates every selected record and reporter result, including empty records, before
 * committing any member. Attributed paths outside a project's initial population refuse, and so
 * do changed attributed bytes or membership. `signal` propagates runner interruption and is
 * checked before execution and commit. A capture commits one manifest replacement. A journey
 * requires empty image entries and publishes passing lookups and full-collection receipts in its
 * separate journal, leaving manifest bytes unchanged.
 *
 * @example
 * ```ts
 * const options: CaptureStageOptions = {
 * 	request,
 * 	projects: [project],
 * 	report: 'tmp/captures/states/runs/a/journey-selected.json',
 * 	execute: async () => ({ code: 0, signal: null }),
 * }
 * ```
 */
export interface CaptureStageOptions {
	readonly request: CaptureRequest
	readonly projects: readonly CaptureStageProject[]
	readonly report: string
	readonly execute: CaptureExecutionHandler
	readonly signal?: AbortSignal
}

/**
 * Records one physical file's bytes and native modification readings at a stage boundary.
 *
 * @remarks
 * `file` is repository-relative and `changed` is the native ctime in milliseconds. Missing files
 * have no row, and duplicate or case-colliding paths refuse before indexing. These readings
 * accompany execution identity and record validation; they do not independently authorize a
 * frame stamp.
 *
 * @example
 * ```ts
 * const snapshot: CaptureFileSnapshot = {
 * 	file: 'tmp/captures/states/pages/mail--inbox.png',
 * 	image: { digest, size: 2048, modified: 1730000000000 },
 * 	changed: 1730000000000,
 * }
 * ```
 */
export interface CaptureFileSnapshot {
	readonly file: string
	readonly image: CaptureStamp['image']
	readonly changed: number
}

/**
 * Preserves one project's declared patterns and sorted expansion before execution.
 *
 * @example
 * ```ts
 * const snapshot: CaptureProjectSnapshot = { project: 'journey:light-390', inputs: digest }
 * ```
 */
export interface CaptureProjectSnapshot {
	readonly project: string
	readonly inputs: CaptureDigest
}

/**
 * Holds a stage boundary's input populations and existing output identities.
 *
 * @remarks
 * `time` is epoch milliseconds for comparing physical file timestamps; monotonic operation
 * durations use `performance.now` separately. Snapshots are engine-owned readings, never a
 * caller-supplied substitute for taking the pre-execution snapshot.
 *
 * @example
 * ```ts
 * const snapshot: CaptureSnapshot = { time: Date.now(), projects: [], files: [] }
 * ```
 */
export interface CaptureSnapshot {
	readonly time: number
	readonly projects: readonly CaptureProjectSnapshot[]
	readonly files: readonly CaptureFileSnapshot[]
}

/**
 * Reports validated project evidence, retaining empty successful selections explicitly.
 *
 * @example
 * ```ts
 * const result: CaptureProjectResult = {
 * 	project: 'journey:light-390',
 * 	variant: 'light-390',
 * 	record: { file: 'tmp/captures/states/runs/a/narrow/light-390.json', digest },
 * 	declarations: [],
 * 	passed: [],
 * }
 * ```
 */
export interface CaptureProjectResult {
	readonly project: string
	readonly variant: string
	readonly record: { readonly file: string; readonly digest: string }
	readonly declarations: readonly CaptureDeclaration[]
	readonly passed: readonly string[]
}

/**
 * Reports the successful stage's committed stamps and validated lookup evidence.
 *
 * @remarks
 * `entries` contains only this stage's image stamps and is empty for a journey. `lookups`
 * contains this stage's passing case evidence. A partial stage never replaces the last-complete
 * registry, and refreshed lookups require full collected-declaration equality with that
 * registry. `duration` is `performance.now` milliseconds spent validating and committing after
 * child completion, excluding child execution. Failed or interrupted stages reject instead of
 * returning a partial success result.
 *
 * @example
 * ```ts
 * const result = await integrity.stamp(options)
 * result.entries.length // image stamps committed by this stage
 * ```
 */
export interface CaptureStageResult {
	readonly request: CaptureRequest
	readonly projects: readonly CaptureProjectResult[]
	readonly entries: readonly CaptureStamp[]
	readonly lookups: readonly CaptureLookup[]
	readonly duration: number
}

/**
 * Selects a declaration population without requiring current images or passing state lookups.
 *
 * @remarks
 * Omitted variants derive from authenticated output mappings, and an explicit empty list
 * refuses. Every supplied selector, state, case, portfolio, and output variant remains a bound.
 *
 * @example
 * ```ts
 * const options: CaptureReadOptions = { selector: 'pages:mail', variants: ['light-390'] }
 * ```
 */
export interface CaptureReadOptions extends CaptureSelection {
	readonly variants?: readonly string[]
	readonly portfolio?: string
}

/**
 * Selects a freshness population and names the producing variants the host wrapper declares.
 *
 * @remarks
 * `declared` applies only when `variants` is omitted: each declared producing variant needs
 * full-collection evidence in the registry, so a missing refresh refuses instead of reading as
 * nothing to check. Auxiliary output variants stay judged through their destinations alone.
 *
 * @example
 * ```ts
 * const options: CaptureStaleOptions = { selector: 'pages:mail', declared: ['light-390', 'dark-1280'] }
 * ```
 */
export interface CaptureStaleOptions extends CaptureReadOptions {
	readonly declared?: readonly string[]
}

/**
 * Selects required output pairs and attributable extras for a freshness reading.
 *
 * @remarks
 * `variants` names output variants, including auxiliary outputs when explicitly selected.
 * `portfolio`, when supplied, restricts the instance's authorized portfolio population. Empty or
 * unknown selectors, variants, portfolios, cases, and states refuse. A scoped reading includes
 * only selected required pairs and attributable extras, and a whole-primary-portfolio reading
 * also reports legacy flat PNGs as orphans.
 *
 * @example
 * ```ts
 * const options: CaptureCheckOptions = { selector: 'pages:mail', variants: ['light-390'] }
 * ```
 */
export interface CaptureCheckOptions extends CaptureSelection {
	readonly variants: readonly string[]
	readonly portfolio?: string
}

/**
 * Returns the exact current declaration destinations and their complete-anchor identity.
 *
 * @example
 * ```ts
 * const { registry, entries } = await integrity.read({ selector: 'pages:mail' })
 * ```
 */
export interface CaptureReadResult {
	readonly registry: string
	readonly entries: readonly CaptureDestination[]
}

/**
 * Reports the exact judged population, every mismatch reason, and conservative test warnings.
 *
 * @remarks
 * `required` supplies canonical selected paths to preflight and contact-sheet consumers.
 * `entries` includes physical extras and uses duplicate, orphan, missing, unstamped,
 * drifted, stale, current precedence. Changed test inputs produce warnings and
 * invalidate dependent lookups without changing a frame's pixel classification. `duration` is the
 * measured `performance.now` wall in milliseconds for this selection. The executable derives exit
 * 1 from any noncurrent entry, exit 0 otherwise, and exit 64 from invalid usage or schema.
 * Missing required registry evidence never produces success.
 *
 * @example
 * ```ts
 * const result = await integrity.check({ selector: 'pages:mail' })
 * result.entries.every((entry) => entry.status === 'current')
 * ```
 */
export interface CaptureCheckResult {
	readonly required: readonly CaptureDestination[]
	readonly entries: readonly CaptureFreshness[]
	readonly warnings: readonly CaptureWarning[]
	readonly duration: number
}

/**
 * Requests a state-to-case resolution before the runner starts any selected project.
 *
 * @remarks
 * `variants` names producing journey variants, retaining the caller's exact selection. Registry
 * mappings determine output variants, and suffix substitution is forbidden. An explicit `case`
 * must equal the resolved full declaring name. Missing or stale evidence refuses with the
 * explicit capture-free owner or exact-case refresh command. Resolving a state starts no
 * process, repairs no evidence, and widens no selection.
 *
 * @example
 * ```ts
 * const options: CaptureLookupOptions = { selector: 'pages:mail', state: 'inbox', variants: ['light-390'] }
 * ```
 */
export interface CaptureLookupOptions extends CaptureSelection {
	readonly state: string
	readonly variants: readonly string[]
	readonly portfolio?: string
}

/**
 * Resolves one declaring case and its actual output pairs with their passing evidence.
 *
 * @remarks
 * `case` must agree across applicable requested producing variants, and ambiguity refuses.
 * `entries` retains each output variant and producing project without replacing the requested
 * variant list. Inapplicable projects remain in the runner's selected stage. Every entry must
 * agree with the selector, registry, lookup, and any relevant manifest stamp. An empty
 * applicable population refuses.
 *
 * @example
 * ```ts
 * const result = await integrity.lookup(options)
 * result.case // the declaring case's full name
 * ```
 */
export interface CaptureLookupResult {
	readonly case: string
	readonly entries: readonly CaptureDestination[]
	readonly lookups: readonly CaptureLookup[]
}

/**
 * Binds a decoded run record to the physical file whose digest authenticated it.
 *
 * @example
 * ```ts
 * const evidence: CaptureRunEvidence = { file: snapshot, run }
 * ```
 */
export interface CaptureRunEvidence {
	readonly file: CaptureFileSnapshot
	readonly run: CaptureRun
}

/**
 * Carries one physical-directory ancestry while enumerating logical portfolio paths.
 *
 * @example
 * ```ts
 * const result: CaptureDirectoryResult = { directory: 'tmp/captures/states/pages', ancestors: [] }
 * ```
 */
export interface CaptureDirectoryResult {
	readonly directory: string
	readonly ancestors: readonly string[]
}

/**
 * Carries accepted registry anchors and separately persisted passing run evidence.
 *
 * @example
 * ```ts
 * const evidence: CaptureEvidence = { registry, collections: [], lookups: [], runs: [] }
 * ```
 */
export interface CaptureEvidence {
	readonly registry: CaptureRegistry
	readonly collections: readonly CaptureCollectionReceipt[]
	readonly manifest?: CaptureExpandedManifest
	readonly lookups: readonly CaptureLookup[]
	readonly runs: readonly CaptureRunEvidence[]
}

/**
 * Carries the authenticated external record beside its collection receipt.
 *
 * @example
 * ```ts
 * const evidence: CaptureCollectionEvidence = { file: snapshot, run, receipt }
 * ```
 */
export interface CaptureCollectionEvidence extends CaptureRunEvidence {
	readonly receipt: CaptureCollectionReceipt
}

/**
 * Supplies a verifier's actual process outcome and exact reporter bytes for registry import.
 *
 * @example
 * ```ts
 * const input: CaptureReceiptInput = { receipt, report: text, outcome: { code: 0, signal: null }, capped: false }
 * ```
 */
export interface CaptureReceiptInput {
	readonly receipt: CaptureReceipt
	readonly report: string
	readonly outcome: CaptureExecutionResult
	readonly capped: boolean
}

/**
 * Defines the shared stage transaction, freshness reading, and state resolution engine.
 *
 * @example
 * ```ts
 * const integrity: CaptureIntegrityInterface = createCaptureIntegrity(options)
 * ```
 */
export interface CaptureIntegrityInterface {
	/**
	 * Classifies changes since a Git merge-base through the accepted registry.
	 *
	 * @param ref - The Git ref whose merge-base with HEAD bounds tracked changes; HEAD selects uncommitted work
	 * @returns Every tracked or untracked changed path and the reduced owner selection
	 * @throws Thrown when Git refuses the ref or the accepted registry cannot be authenticated.
	 * @example
	 * ```ts
	 * const plan = integrity.changed('HEAD')
	 * ```
	 */
	changed(ref: string): CaptureChangePlan

	/**
	 * Reads current full-collection evidence and selects exact declaration destinations.
	 *
	 * @param options - The explicit selection; omitted variants derive from authenticated mappings
	 * @returns The accepted registry identity and exactly selected destinations
	 * @throws Thrown with explicit preparation when declarations lack current authenticated evidence.
	 *
	 * @example
	 * ```ts
	 * const { entries } = await integrity.read({ selector: 'pages:mail' })
	 * ```
	 */
	read(options: CaptureReadOptions): Promise<CaptureReadResult>

	/**
	 * Validates an executed stage before atomically publishing its authorized evidence.
	 *
	 * @param options - The exact stage and the runner-owned child execution callback
	 * @returns The committed stage evidence after every selected sibling validates
	 * @throws Thrown when execution, identity, records, reporter results, paths, inputs, registry
	 * evidence, projection, or atomic publication fails. Precommit failures preserve prior
	 * manifest bytes, and journey requests publish no image stamps.
	 *
	 * @example
	 * ```ts
	 * const result = await integrity.stamp(stage)
	 * ```
	 */
	stamp(options: CaptureStageOptions): Promise<CaptureStageResult>

	/**
	 * Checks the explicitly selected output population without changing evidence or images.
	 *
	 * @param selection - The selected owners, optional output variants, state, and portfolio, and
	 * the wrapper's declared producing variants. Default variants: every output variant of the
	 * selected registry destinations.
	 * @returns Freshness classifications and warnings for the selected population
	 * @throws Thrown when required evidence, schema, containment, or selection is invalid, or when
	 * variants are omitted and a declared producing variant has no registry evidence.
	 *
	 * @example
	 * ```ts
	 * const result = await integrity.check({ selector: 'pages:mail' })
	 * ```
	 */
	check(selection: CaptureStaleOptions): Promise<CaptureCheckResult>

	/**
	 * Resolves an explicitly requested state through fresh registry and passing case evidence.
	 *
	 * @param options - The original selector, producing variants, state, and optional exact case
	 * @returns The agreed declaring case, output mappings, and validated lookup receipts
	 * @throws Thrown when evidence is missing, stale, ambiguous, or disagrees with the selection.
	 *
	 * @example
	 * ```ts
	 * const { case: name } = await integrity.lookup({ selector: 'pages:mail', state: 'inbox', variants: ['light-390'] })
	 * ```
	 */
	lookup(options: CaptureLookupOptions): Promise<CaptureLookupResult>
}

/**
 * Preserves the wrapper's host declarations, including optional uniform scopes, for consumers.
 *
 * @remarks
 * `name` is the Vitest project label the runner passes to `--project`, `variant` is the one
 * producing variant that project runs, and `variants` lists every variant the wrapper declares.
 * `directory` is the absolute primary portfolio root and `record` the run record template.
 * `inputs` bounds attribution. `final` is the full name of the case that closes a variant's
 * run, `first` is the variant a frame capture stages alone before the rest, and `portfolios`
 * authorizes every physical root a selector may reach through the primary registry. `standalone`
 * lists the roots that keep their own registry, manifest, and lookups beside their directory and
 * have no stamping route; a selector or `--portfolio` that names one reads through that root
 * alone. The runner validates uniqueness, tag syntax, references, and containment of every one
 * of them. `uniform` optionally lists unique valid owner selectors whose frames the preflight
 * judges for mixed observations. Default: every scope. An empty list judges none. Every project must
 * agree on the declaration, including its absence; order does not matter. Uniform scopes never
 * restrict freshness, coverage, or host checks.
 *
 * @example
 * ```ts
 * const project: CaptureProject = {
 * 	name: 'journey:light-390',
 * 	variant: 'light-390',
 * 	tags: ['owner:pages:mail'],
 * 	variants: ['light-390'],
 * 	directory: `${process.cwd()}/tmp/captures/states`,
 * 	record: 'tmp/captures/states/runs/a/light-390.json',
 * 	inputs: ['src/**'],
 * 	final: 'showcase journeys places every registered state and writes the variant artifact',
 * 	first: 'light-390',
 * 	portfolios: [{ portfolio: 'states', directory: 'tmp/captures/states', scoped: true }],
 * 	standalone: [],
 * }
 * ```
 */
export interface CaptureProject {
	readonly name: string
	readonly variant: string
	readonly tags: readonly string[]
	readonly variants: readonly string[]
	readonly directory: string
	readonly record: string
	readonly inputs: readonly string[]
	readonly final: string
	readonly first: string
	readonly uniform?: readonly string[]
	readonly portfolios: readonly CapturePortfolioRoot[]
	readonly standalone: readonly CapturePortfolioRoot[]
}

/**
 * Writes one chunk of runner output to the stream the host chooses.
 *
 * @remarks The default writers are `process.stdout` and `process.stderr`.
 *
 * @example
 * ```ts
 * const write: CaptureWriteHandler = (text) => process.stdout.write(text)
 * ```
 */
export type CaptureWriteHandler = (text: string) => unknown

/**
 * Configures the executable's workspace and its report and diagnostic writers.
 *
 * @remarks
 * `root` defaults to the working directory; `stdout` and `stderr` default to the process streams.
 *
 * @example
 * ```ts
 * const options: CaptureCLIOptions = { root: process.cwd(), stdout: (text) => process.stdout.write(text) }
 * ```
 */
export interface CaptureCLIOptions {
	readonly root?: string
	readonly stdout?: CaptureWriteHandler
	readonly stderr?: CaptureWriteHandler
	readonly progress?: ProgressDisplayMode
	readonly environment?: Readonly<Record<string, string | undefined>>
	readonly tty?: boolean
	readonly columns?: number
}

/**
 * Runs capture command lines through injected output writers.
 *
 * @example
 * ```ts
 * const cli: CaptureCLIInterface = createCaptureCLI()
 * const exit = await cli.execute(['journey', 'pages:mail'])
 * ```
 */
export interface CaptureCLIInterface {
	/** Returns 0 for passed work, 1 for failed evidence, or 64 for refused usage. */
	execute(argv: readonly string[]): Promise<number>
}

/**
 * Creates the integrity engine the runner reads and stamps through, from the options it derives.
 *
 * @remarks The default constructs the package's own engine.
 *
 * @example
 * ```ts
 * const handler: CaptureIntegrityHandler = (options) => createCaptureIntegrity(options)
 * ```
 */
export type CaptureIntegrityHandler = (
	options: CaptureIntegrityOptions,
) => CaptureIntegrityInterface

/**
 * Names one planned stage and the variants it runs in one Vitest process.
 *
 * @example
 * ```ts
 * const stage: CaptureStagePlan = { name: 'selected', variants: ['light-390', 'dark-390'] }
 * ```
 */
export interface CaptureStagePlan {
	readonly name: 'selected' | 'narrow' | 'rest'
	readonly variants: readonly string[]
}

/**
 * Configures the Vitest argument list one stage spawns with.
 *
 * @remarks
 * `entry` is the absolute Vitest entry and `config` the absolute wrapper path. `report` is the
 * absolute JSON reporter path and `progress` the absolute progress file path, which the stage
 * passes as `--outputFile.progress` for a progress reporter to write. `projects` are the Vitest
 * project labels the stage runs. `filter` is the tag expression. An exact `case` adds the anchored
 * name pattern for that case and the `final` case, so the final case still writes the run record.
 * A `mode` adds Vitest's `--mode` flag to discovery and execution children. If `bail` is `true`,
 * the stage passes `--bail=1` and stops at its first failed case; if `false`, it passes no bail
 * flag and runs every selected case. Default: `true`.
 *
 * @example
 * ```ts
 * const options: CaptureArgumentsOptions = {
 * 	entry: '/repo/node_modules/vitest/vitest.mjs',
 * 	config: '/repo/configs/vite.journey.config.ts',
 * 	report: '/repo/tmp/units/runs/a/journey-selected.json',
 * 	progress: '/repo/tmp/units/runs/a/selected.progress.jsonl',
 * 	projects: ['journey:light-390'],
 * 	filter: 'owner:pages:mail',
 * 	final: 'closes the run',
 * }
 * ```
 */
export interface CaptureArgumentsOptions {
	readonly entry: string
	readonly config: string
	readonly report: string
	readonly progress: string
	readonly bail?: boolean
	readonly projects: readonly string[]
	readonly filter?: string
	readonly case?: string
	readonly final: string
	readonly mode?: string
	/** Original reporter title segments keyed by its space-joined full name. */
	readonly titles?: Readonly<Record<string, readonly string[]>>
}

/**
 * Configures how a wrapper reads the runner's request for its own Vitest process.
 *
 * @remarks
 * `ppid` is the wrapper process's parent id, which names the request file the runner wrote.
 * `argv` is the wrapper process's own arguments after its executable, which the request records
 * exactly. `directory` is the directory that holds request files, absolute or relative to the
 * working directory. The runner names the directory it publishes to in the child's environment, so
 * a wrapper that omits `directory` reads the runner's own and never has to repeat it; a wrapper
 * that names one declares it, and it must be the runner's. With neither, the directory is
 * `CAPTURE_DEFAULTS.requests`. `config` is the repository-relative, slash-separated path of the
 * wrapper the request must name. `owners` lists every owner path the wrapper declares and
 * `variants` every variant name it declares.
 *
 * @example
 * ```ts
 * const options: CaptureRequestOptions = {
 * 	ppid: process.ppid,
 * 	argv: process.argv.slice(1),
 * 	config: 'configs/vite.journey.config.ts',
 * 	owners: ['pages:mail'],
 * 	variants: ['light-390'],
 * }
 * ```
 */
export interface CaptureRequestOptions {
	readonly ppid: number
	readonly argv: readonly string[]
	readonly directory?: string
	readonly config: string
	readonly owners: readonly string[]
	readonly variants: readonly string[]
}

/**
 * Carries the request the runner publishes for the discovery child that reads its wrapper.
 *
 * @remarks
 * `phase` is always `discover`, which is what tells a wrapper this is no execution request. `nonce`
 * is the challenge the wrapper must echo in its answer, `pid` the runner's process id, `config` the
 * repository-relative wrapper path, and `args` the exact arguments the discovery child was spawned
 * with. `mode` is present when the command line selects one. The file has the name and location of
 * an execution request, so one lease covers both.
 *
 * @example
 * ```ts
 * const request: CaptureDiscoveryRequest = {
 * 	version: 2,
 * 	phase: 'discover',
 * 	id: 'run-1',
 * 	nonce: 'a1b2',
 * 	config: 'configs/vite.journey.config.ts',
 * 	pid: 4242,
 * 	args: ['/repo/node_modules/vitest/vitest.mjs', 'list', '--filesOnly'],
 * }
 * ```
 */
export interface CaptureDiscoveryRequest {
	readonly version: typeof CAPTURE_VERSION
	readonly phase: 'discover'
	readonly id: string
	readonly nonce: string
	readonly config: string
	readonly mode?: string
	readonly pid: number
	readonly args: readonly string[]
}

/**
 * Describes one wrapper project to the runner: its host declarations and, when it has one, its viewport.
 *
 * @remarks
 * The viewport is the geometry of the project's producing variant. A runner command needs none; a
 * reader refuses a project that declares none.
 *
 * @example
 * ```ts
 * const entry: CaptureHostEntry = { project, viewport: { name: 'light-390', width: 390, height: 844 } }
 * ```
 */
export interface CaptureHostEntry {
	readonly project: CaptureProject
	readonly viewport?: CaptureViewport
}

/**
 * Carries the description a wrapper writes back to the runner that discovered it.
 *
 * @remarks
 * `id`, `nonce`, and `config` echo the request. `parent` is the runner's process id the wrapper read
 * as its own parent and `pid` the wrapper process's own id, so the runner can tie the answer to the
 * child it spawned. `projects` lists one entry per wrapper project in declaration order.
 *
 * @example
 * ```ts
 * const description: CaptureHostDescription = {
 * 	version: 2,
 * 	id: 'run-1',
 * 	nonce: 'a1b2',
 * 	config: 'configs/vite.journey.config.ts',
 * 	parent: 4242,
 * 	pid: 4343,
 * 	projects: [{ project }],
 * }
 * ```
 */
export interface CaptureHostDescription {
	readonly version: typeof CAPTURE_VERSION
	readonly id: string
	readonly nonce: string
	readonly config: string
	readonly parent: number
	readonly pid: number
	readonly projects: readonly CaptureHostEntry[]
}

/**
 * Names what a description must echo for the runner to accept it.
 *
 * @remarks
 * `id`, `nonce`, and `config` are the request's own. `parent` is the runner's process id and `pid`
 * the discovery child's, which the runner read from the spawn.
 *
 * @example
 * ```ts
 * const expected: CaptureDescriptionExpectation = {
 * 	id: 'run-1',
 * 	nonce: 'a1b2',
 * 	config: 'configs/vite.journey.config.ts',
 * 	parent: process.pid,
 * 	pid: 4343,
 * }
 * ```
 */
export interface CaptureDescriptionExpectation {
	readonly id: string
	readonly nonce: string
	readonly config: string
	readonly parent: number
	readonly pid: number | undefined
}

/**
 * Configures how a wrapper answers the runner's discovery request.
 *
 * @remarks
 * `ppid`, `argv`, `directory`, and `config` are the ones `CaptureRequestOptions` names. `projects`
 * is the wrapper's own `test.projects` list, each entry an inline project, a promise of one, or a
 * factory, which the answer resolves with the requested mode or the default test mode.
 *
 * @example
 * ```ts
 * const options: CaptureDiscoveryOptions = {
 * 	ppid: process.ppid,
 * 	argv: process.argv.slice(1),
 * 	config: 'configs/vite.journey.config.ts',
 * 	projects,
 * }
 * ```
 */
export interface CaptureDiscoveryOptions {
	readonly ppid: number
	readonly argv: readonly string[]
	readonly directory?: string
	readonly config: string
	readonly projects: readonly unknown[]
}

/**
 * Describes the empty Node configuration a wrapper returns after it has answered a discovery request.
 *
 * @remarks `include` is a mutable list because Vitest's `test.include` option declares one.
 *
 * @example
 * ```ts
 * const config: CaptureDiscoveryConfig = { test: { include: [], passWithNoTests: true, watch: false } }
 * ```
 */
export interface CaptureDiscoveryConfig {
	readonly test: {
		readonly include: string[]
		readonly passWithNoTests: boolean
		readonly watch: boolean
	}
}

/**
 * Describes the values capture merges into each variant's Vitest project.
 *
 * @remarks
 * `tags` declares every owner tag, `provide` carries the values the runner and the suite read, and
 * `browser.commands` registers `readCaptureFrames`, which lists the frames under the project's
 * provided directory. The lists are mutable because Vitest's `test.tags` option declares one, and
 * the command record is an object type so it assigns to Vitest's command record.
 *
 * @example
 * ```ts
 * const override: CaptureWrapperOverride = {
 * 	test: { tags: [{ name: 'owner:pages' }], provide, browser: { commands: { readCaptureFrames } } },
 * }
 * ```
 */
export interface CaptureWrapperOverride {
	readonly test: {
		readonly tags: Array<{ readonly name: string }>
		readonly provide: CaptureProvided
		readonly browser: {
			readonly commands: { readonly readCaptureFrames: () => readonly string[] }
		}
	}
}

/**
 * Builds one variant's Vitest project from the host's own defaults and capture's override.
 *
 * @remarks The host names the project and merges `override` into it last, so capture's tags,
 * provided values, and browser command reach the project. The runner reads the project name the
 * host chose.
 *
 * @example
 * ```ts
 * const project: CaptureProjectHandler<UserWorkspaceConfig> = (variant, override) => ({
 * 	test: { ...override.test, name: `journey:${variant.name}` },
 * })
 * ```
 */
export type CaptureProjectHandler<TProject> = (
	variant: CaptureViewport,
	override: CaptureWrapperOverride,
) => TProject

/**
 * Configures the journey wrapper `buildCaptureWrapper` assembles.
 *
 * @remarks
 * `url` is the wrapper module's own `import.meta.url`. `variants` declares the producing
 * viewports in host order, `owners` every canonical owner path, `first` the narrow-stage variant,
 * and `final` the case that writes each run record. `directory` is the workspace-relative evidence
 * root. `inputs` lists the integrity input patterns, `sources` the shared and test source patterns
 * the suite attributes to every destination, `portfolios` the primary portfolio roots, and
 * `uniform` the owner selectors the preflight judges for mixed observations. `project` builds each
 * variant's project from capture's override.
 *
 * @example
 * ```ts
 * const options: CaptureWrapperOptions<UserWorkspaceConfig> = {
 * 	url: import.meta.url,
 * 	variants: [{ name: 'light-390', width: 390, height: 844 }],
 * 	owners: ['pages:mail'],
 * 	first: 'light-390',
 * 	final: 'closes the run',
 * 	directory: 'tmp/captures/states',
 * 	inputs: ['src/**'],
 * 	sources: { shared: ['src/core/**'], tests: ['tests/**'] },
 * 	portfolios: [{ portfolio: 'states', directory: 'tmp/captures/states', scoped: true }],
 * 	project: (variant, override) => ({ test: { ...override.test, name: `journey:${variant.name}` } }),
 * }
 * ```
 */
export interface CaptureWrapperOptions<TProject> {
	readonly url: string
	readonly variants: readonly CaptureViewport[]
	readonly owners: readonly string[]
	readonly first: string
	readonly final: string
	readonly directory: string
	readonly inputs: readonly string[]
	readonly sources: Pick<CaptureSources, 'shared' | 'tests'>
	readonly portfolios: readonly CapturePortfolioRoot[]
	readonly uniform?: readonly string[]
	readonly project: CaptureProjectHandler<TProject>
}

/**
 * Describes the Vitest configuration a journey wrapper returns for an execution child.
 *
 * @remarks `plugins` holds one progress plugin and `projects` one project per variant. Both lists
 * are mutable because Vitest's `plugins` and `test.projects` options declare mutable lists.
 *
 * @example
 * ```ts
 * const config: CaptureWrapperConfig<UserWorkspaceConfig> = {
 * 	plugins: [createProgressPlugin()],
 * 	test: { projects: [project] },
 * }
 * ```
 */
export interface CaptureWrapperConfig<TProject> {
	readonly plugins: ProgressPluginInterface[]
	readonly test: { readonly projects: TProject[] }
}

/**
 * Carries the progress file of the stage that ran last in a workspace, and every run it holds.
 *
 * @remarks `file` is workspace-relative and slash-separated. `runs` holds one reading per writing
 * process, and is empty while the stage has not written a complete line. A run with no `end` line
 * whose writer has ended reads as `interrupted`, with no running case and no estimate.
 * `uninspected` lists the process id of each run with no `end` line whose writer the host could not
 * inspect: that run keeps the `live` state its file records, and whether it still runs is unknown.
 *
 * @example
 * ```ts
 * const progress: CaptureProgress = {
 * 	file: 'tmp/capture/runs/a/selected.progress.jsonl',
 * 	runs: [],
 * 	uninspected: [],
 * }
 * ```
 */
export interface CaptureProgress {
	readonly file: string
	readonly runs: readonly ProgressRun[]
	readonly uninspected: readonly number[]
}

/**
 * Carries parsed `capture progress` command-line options.
 *
 * @example
 * ```ts
 * const parsed: CaptureProgressArguments = { follow: true, json: false, interval: 250 }
 * ```
 */
export interface CaptureProgressArguments {
	readonly follow: boolean
	readonly json: boolean
	readonly interval?: number
}

/**
 * Holds one active request holder read from the request directory alongside its stage progress path.
 *
 * @example
 * ```ts
 * const active: CaptureActiveRequest = {
 * 	holders: [],
 * 	file: 'tmp/capture/runs/run-1/selected.progress.jsonl',
 * 	request,
 * }
 * ```
 */
export interface CaptureActiveRequest {
	readonly holders: readonly CaptureHolder[]
	readonly request?: CaptureRequest
	readonly file?: string
}

/**
 * Holds one incremental JSON progress record emitted by `capture progress --follow --json`.
 *
 * @example
 * ```ts
 * const update: CaptureProgressUpdate = { file: 'tmp/capture/runs/run-1/selected.progress.jsonl', event }
 * ```
 */
export interface CaptureProgressUpdate {
	readonly file: string
	readonly stage?: string
	readonly owner?: string
	readonly variants?: readonly string[]
	readonly event?: ProgressEvent
	readonly run?: ProgressRun
	readonly interrupted?: boolean
}

/**
 * Configures live stderr narration respecting TTY, line, and silent display modes.
 *
 * @example
 * ```ts
 * const options: CaptureNarratorOptions = { mode: 'line', stream: (text) => process.stderr.write(text) }
 * ```
 */
export interface CaptureNarratorOptions {
	readonly mode?: ProgressDisplayMode
	readonly stream?: CaptureWriteHandler
	readonly environment?: Readonly<Record<string, string | undefined>>
	readonly columns?: number
	readonly tty?: boolean
}

/**
 * Emits live stage, registry, and sheet progress lines to an interactive terminal or plain line stream.
 *
 * @example
 * ```ts
 * const narrator: CaptureNarratorInterface = createCaptureNarrator({ mode: 'line' })
 * narrator.line('[stage selected] starting')
 * ```
 */
export interface CaptureNarratorInterface {
	readonly mode: Exclude<ProgressDisplayMode, 'auto'>
	readonly styled: boolean
	/** Clears any active TTY status line and writes a permanent line terminated by `\n`. */
	line(text: string): void
	/** Updates an interactive TTY progress bar, or writes a plain status line in `line` mode. */
	bar(label: string, current: number, total: number): void
	/** Clears any active interactive TTY status line without ending output. */
	clear(): void
}

/**
 * Configures an incremental progress follower for `capture progress --follow`.
 *
 * @example
 * ```ts
 * const options: CaptureFollowerOptions = { root: process.cwd(), requests: 'tmp/capture', json: true }
 * ```
 */
export interface CaptureFollowerOptions {
	readonly root: string
	readonly requests: string
	readonly stdout?: CaptureWriteHandler
	readonly json?: boolean
	readonly interval?: number
	readonly progress?: ProgressDisplayMode
	readonly environment?: Readonly<Record<string, string | undefined>>
	readonly tty?: boolean
	readonly columns?: number
	readonly alive?: (pid: number) => boolean | undefined
	readonly signal?: AbortSignal
}

/**
 * Follows the active or newest stage `.progress.jsonl` incrementally until stage `end` arrives and no request holder remains.
 *
 * @example
 * ```ts
 * const follower: CaptureFollowerInterface = createCaptureFollower({ root: process.cwd(), requests: 'tmp/capture' })
 * const exit = await follower.follow()
 * ```
 */
export interface CaptureFollowerInterface {
	/** Streams live events or JSON updates and resolves to exit `0` when the active stage settles. */
	follow(): Promise<number>
}

/**
 * Configures one discovery: the workspace, the wrapper, the invocation that owns the child, and its bounds.
 *
 * @remarks
 * `root` is the absolute workspace path and `config` the absolute wrapper path. `invocation` owns
 * the request file, the child, and its interruption. `mode` is Vitest's `--mode` value when the
 * command forwards one. `deadline` bounds the child in milliseconds; default:
 * `CAPTURE_DISCOVERY.deadline`.
 *
 * @example
 * ```ts
 * const options: CaptureDiscoveryRunOptions = { root: process.cwd(), config, invocation }
 * ```
 */
export interface CaptureDiscoveryRunOptions {
	readonly root: string
	readonly config: string
	readonly invocation: CaptureInvocationInterface
	readonly mode?: string
	readonly deadline?: number
}

/**
 * Reads a consumer's wrapper by running its installed Vitest in discovery mode.
 *
 * @example
 * ```ts
 * const discovery: CaptureDiscoveryInterface = createCaptureDiscovery(options)
 * ```
 */
export interface CaptureDiscoveryInterface {
	/**
	 * Publishes the discovery request, runs the wrapper's Vitest as a bounded child, and reads back its description.
	 *
	 * @returns The validated host description, accepted only after the exchange and the child's exit both succeeded
	 * @throws Thrown as a `USAGE` capture error for a wrapper outside the workspace, and as a `HOST`
	 * capture error for a missing Vitest, a failed or expired child, and a missing, replayed,
	 * mismatched, or malformed description. Interruption and lost child observation throw `STAGE`.
	 *
	 * @example
	 * ```ts
	 * const { projects } = await discovery.describe()
	 * ```
	 */
	describe(): Promise<CaptureHostDescription>
}

/**
 * Carries one project's owner-bearing passed work count from a finished stage.
 *
 * @example
 * ```ts
 * const outcome: CaptureOutcome = { project: 'journey:light-390', variant: 'light-390', count: 3 }
 * ```
 */
export interface CaptureOutcome {
	readonly project: string
	readonly variant: string
	readonly count: number
}

/**
 * Carries everything every stage of one invocation shares.
 *
 * @remarks
 * `directory` is the repository-relative primary portfolio root, `config` the repository-relative
 * wrapper path, and `final` the full name of the case that closes a variant's run. `filter` is
 * the tag expression. `case` and `state` appear only when the command line named them, and `case`
 * holds the resolved declaring case after a state selects one. `command` is the request command
 * every stage records. `mode` selects the wrapper's Vitest mode when present. A `false` `bail`
 * runs every selected case after a failure.
 *
 * @example
 * ```ts
 * const plan: CaptureRunPlan = {
 * 	command: 'journey',
 * 	projects: [project],
 * 	selector: 'pages:mail',
 * 	filter: 'owner:pages:mail',
 * 	final: 'closes the run',
 * 	directory: 'tmp/captures/states',
 * 	config: 'configs/vite.journey.config.ts',
 * }
 * ```
 */
export interface CaptureRunPlan {
	readonly command: CaptureRequest['command']
	readonly projects: readonly CaptureProject[]
	readonly selector: string
	readonly filter: string
	readonly case?: string
	readonly state?: string
	readonly final: string
	readonly directory: string
	readonly config: string
	readonly mode?: string
	readonly bail?: boolean
}

/**
 * Configures one runner invocation's identity, workspace, and output.
 *
 * @remarks
 * `root` is the absolute workspace path. `requests` is the repository-relative directory that
 * holds the request file and the invocation's reports and logs. `stdout` and `stderr` receive the
 * runner's own lines and each child's output.
 *
 * @example
 * ```ts
 * const options: CaptureInvocationOptions = {
 * 	command: 'journey',
 * 	root: process.cwd(),
 * 	requests: 'tmp/units',
 * 	stdout: (text) => process.stdout.write(text),
 * 	stderr: (text) => process.stderr.write(text),
 * }
 * ```
 */
export interface CaptureInvocationOptions {
	readonly command: CaptureCommand
	readonly root: string
	readonly requests: string
	readonly stdout: CaptureWriteHandler
	readonly stderr: CaptureWriteHandler
	/** Overrides child termination; false keeps ownership and reports the child's pid. */
	readonly terminate?: CaptureChildTerminationHandler
	/** Supplies host ownership operations; omitted members use the local filesystem and process probe. */
	readonly ownership?: Partial<CaptureOwnershipHost>
}

/** Supplies the filesystem and liveness boundary for ownership arbitration.
 * @example
 * ```ts
 * const host: Partial<CaptureOwnershipHost> = { alive: (pid) => inspectProcess(pid) }
 * ```
 */
export interface CaptureOwnershipHost {
	readonly platform: NodeJS.Platform
	readonly read: (file: string) => string
	/** Writes a temporary claim or survivor record exclusively with flag wx. */
	readonly write: (file: string, text: string) => void
	readonly link: (source: string, target: string) => void
	readonly remove: (file: string) => void
	/** Reports whether a process exists; `undefined` when the host cannot tell keeps every claim it holds. */
	readonly alive: (pid: number) => boolean | undefined
}

/** Bounds a PNG's decoded pixels, side length, and encoded bytes.
 * @example
 * ```ts
 * const limits: CapturePngLimits = { pixels: 100, side: 10, bytes: 492 }
 * ```
 */
export interface CapturePngLimits {
	readonly pixels: number
	readonly side: number
	readonly bytes: number
}

/**
 * Terminates one supervised child and reports whether its exit was confirmed.
 * @example
 * ```ts
 * const terminate: CaptureChildTerminationHandler = (child) => child.stop()
 * ```
 */
export type CaptureChildTerminationHandler = (child: DuplexInterface) => Promise<boolean>

/**
 * Removes one invocation's published request during shutdown.
 *
 * @example
 * ```ts
 * const retract: CaptureRetractionHandler = () => invocation.retract()
 * ```
 */
export type CaptureRetractionHandler = () => void

/**
 * Begins one independent child termination only after request removal has been attempted.
 * @example
 * ```ts
 * const terminate: CaptureTerminationHandler = () => child.stop()
 * ```
 */
export type CaptureTerminationHandler = () => Promise<boolean>

/**
 * Describes another process that holds a request file in the request directory.
 *
 * @remarks `inspected` is `true` when the host read the process as running, and `false` when the
 * host could not read its state.
 *
 * @example
 * ```ts
 * const holder: CaptureHolder = { pid: 4242, inspected: true }
 * ```
 */
export interface CaptureHolder {
	readonly pid: number
	readonly inspected: boolean
}

/**
 * Owns one runner invocation's identity, request file, children, and interruption.
 *
 * @example
 * ```ts
 * const invocation: CaptureInvocationInterface = new CaptureInvocation(options)
 * ```
 */
export interface CaptureInvocationInterface {
	/** Holds the invocation identity, which names its report directory and its request records. */
	readonly id: string

	/** Holds the absolute path of the request file this process names. */
	readonly request: string

	/** Holds the absolute directory that holds this invocation's reports and logs. */
	readonly directory: string

	/** Holds the signal that aborts when the invocation is interrupted. */
	readonly signal: AbortSignal

	/** Holds whether an interrupt has arrived. */
	readonly interrupted: boolean

	/**
	 * Installs the interrupt handler on the process.
	 *
	 * @example
	 * ```ts
	 * invocation.attach()
	 * ```
	 */
	attach(): void

	/**
	 * Releases confirmed ownership and removes interrupt handlers even when shutdown fails.
	 *
	 * @returns Nothing after the children are gone and the handler is removed
	 *
	 * @example
	 * ```ts
	 * await invocation.release()
	 * ```
	 */
	release(): Promise<void>

	/**
	 * Claims invocation ownership, refuses an existing marker, and removes temporary claims and requests from dead processes.
	 *
	 * @remarks A request file under a live process id is never touched, this process's own included.
	 *
	 * @example
	 * ```ts
	 * invocation.prepare()
	 * ```
	 */
	prepare(): void

	/**
	 * Lists the other live processes that hold a request file in the request directory.
	 *
	 * @returns One holder per distinct process id in directory order, excluding this invocation's own
	 * lease and every process the host reads as ended; a process whose state cannot be read stays
	 * listed with `inspected` set to `false`
	 *
	 * @example
	 * ```ts
	 * invocation.holders() // [] when no other runner is mid-stage
	 * ```
	 */
	holders(): readonly CaptureHolder[]

	/**
	 * Writes the stage or discovery request atomically, so no reader sees a partial file.
	 *
	 * @param request - The stage request, or the discovery request that precedes the stages
	 *
	 * @example
	 * ```ts
	 * invocation.publish(request)
	 * ```
	 */
	publish(request: CaptureRequest | CaptureDiscoveryRequest): void

	/**
	 * Removes this process's request file and its temporary sibling.
	 *
	 * @example
	 * ```ts
	 * invocation.retract()
	 * ```
	 */
	retract(): void

	/**
	 * Reports whether a child with this log path has been spawned by this invocation.
	 *
	 * @param log - The absolute log path the spawn was given
	 * @returns True if the spawn began; false otherwise
	 *
	 * @example
	 * ```ts
	 * invocation.launched(log) // false before the spawn
	 * ```
	 */
	launched(log: string): boolean

	/**
	 * Spawns the Vitest child, writes child output to the log, and forwards stderr live.
	 *
	 * @param args - The Node argument array, starting with the Vitest entry
	 * @param log - The absolute path of the file that receives the child's output
	 * @param capture - If `true`, sets the capture variable in the child; if `false`, removes it
	 * @param deadline - Milliseconds after which the runner ends the child's process tree; default: unbounded
	 * @returns The drained child outcome, its process id, and whether the deadline ended it
	 * @throws Thrown as a `STAGE` capture error for a pre-aborted invocation, a child observation
	 * cutoff, or a writer, log, or child fault.
	 *
	 * @example
	 * ```ts
	 * const { code } = await invocation.spawn(args, log, true)
	 * ```
	 */
	spawn(
		args: readonly string[],
		log: string,
		capture: boolean,
		deadline?: number,
	): Promise<CaptureExecutionResult>
}

/**
 * Configures one runner invocation: its command, its workspace, and the command line it reads.
 *
 * @remarks
 * `root` is the absolute workspace path. `config` is the repository-relative wrapper default,
 * used when the command line names no `--config`. `requests` is the repository-relative
 * directory that holds the runner's request file. The runner hands it to every child it spawns in
 * the `CAPTURE_REQUESTS` variable, so a wrapper that names no directory of its own reads the same
 * one. `argv` is the command line after the entry name. `stdout` and `stderr` receive the
 * runner's own lines and each child's output; default: the process streams. `integrity` creates
 * the engine from the options the runner derives from the wrapper; default: the package's own
 * engine. `deadline` bounds the discovery child in milliseconds; default:
 * `CAPTURE_DISCOVERY.deadline`.
 *
 * @example
 * ```ts
 * const options: CaptureRunnerOptions = {
 * 	command: 'journey',
 * 	root: process.cwd(),
 * 	config: 'configs/app/vite.journey.config.ts',
 * 	requests: 'tmp/units',
 * 	argv: ['pages:mail', '--variant', 'light-390'],
 * }
 * ```
 */
export interface CaptureRunnerOptions {
	readonly command: CaptureCommand
	readonly root: string
	readonly config: string
	readonly requests: string
	readonly argv: readonly string[]
	readonly stdout?: CaptureWriteHandler
	readonly stderr?: CaptureWriteHandler
	readonly integrity?: CaptureIntegrityHandler
	readonly deadline?: number
	readonly progress?: ProgressDisplayMode
	readonly environment?: Readonly<Record<string, string | undefined>>
	readonly tty?: boolean
	readonly columns?: number
}

/**
 * Carries parsed runner arguments, including an optional wrapper mode, while leaving omitted
 * selectors available to the usage diagnostic.
 *
 * @remarks `bail` is `false` when the command line carries `--no-bail`, and absent otherwise, which
 * keeps the stage's default first-failure stop.
 *
 * @example
 * ```ts
 * const parsed: CaptureRunnerArguments = { config: '/repo/configs/vite.journey.config.ts', variants: [] }
 * ```
 */
export interface CaptureRunnerArguments {
	readonly selector?: string
	readonly changed?: string
	readonly plan?: boolean
	readonly bail?: boolean
	readonly config: string
	readonly mode?: string
	readonly variants: readonly string[]
	readonly case?: string
	readonly state?: string
	readonly portfolio?: string
}

/**
 * Classifies one changed Git path against accepted source attribution.
 *
 * @remarks Shared and test patterns take precedence over ownership; shared owners name every destination owner.
 * @example
 * ```ts
 * const change: CaptureChange = { path: 'src/mail/view.ts', classification: 'own', owners: ['pages:mail'] }
 * ```
 */
export interface CaptureChange {
	readonly path: string
	readonly classification: 'own' | 'shared' | 'outside'
	readonly owners: readonly string[]
}

/**
 * Holds changed paths and the stable owner selection reduced by ancestry.
 *
 * @example
 * ```ts
 * const plan: CaptureChangePlan = { changes: [], owners: [] }
 * ```
 */
export interface CaptureChangePlan {
	readonly changes: readonly CaptureChange[]
	readonly owners: readonly string[]
}

/**
 * Records one changed owner's exit and whether an execution child started.
 *
 * @example
 * ```ts
 * const outcome: CaptureOwnerOutcome = { owner: 'pages:mail', code: 0, ran: true }
 * ```
 */
export interface CaptureOwnerOutcome {
	readonly owner: string
	readonly code: number
	readonly ran: boolean
}

/**
 * Drives selected owners through one journey stage or staged frame captures.
 *
 * @example
 * ```ts
 * const runner: CaptureRunnerInterface = createCaptureRunner(options)
 * const exit = await runner.execute()
 * ```
 */
export interface CaptureRunnerInterface {
	/**
	 * Executes the command line without widening its owner or variant selection.
	 *
	 * @returns Exit 0 for passed work, 1 for failure or no work, or 64 for refused usage
	 *
	 * @example
	 * ```ts
	 * const exit = await runner.execute() // 0
	 * ```
	 */
	execute(): Promise<number>
}

/**
 * Carries a decoded RGB image for the image checks and the contact sheets.
 *
 * @example
 * ```ts
 * const picture: CapturePicture = { width: 1, height: 1, pixels: Uint8Array.from([255, 255, 255]) }
 * ```
 */
export interface CapturePicture {
	readonly width: number
	readonly height: number
	readonly pixels: Uint8Array
}

/**
 * Configures a read-only capture consumer using the wrapper's host declarations.
 *
 * @remarks
 * `root` is the absolute workspace and `config` the absolute wrapper path. `mode` selects Vitest's
 * wrapper mode when present. `selection` bounds the
 * population, and `journeys` is the absolute directory of journey artifacts. `checks`, when
 * supplied, is the path of a module, absolute or relative to `root`, that exports the host's
 * `CAPTURE_CHECKS` list of frame readers. The reader loads it through the runtime's own module
 * loader by the module's file URL, so a TypeScript module needs a Node that strips types.
 * `requests` is the repository-relative directory that holds the discovery request; default:
 * `CAPTURE_DEFAULTS.requests`. `invocation`, when supplied, reuses that caller-owned invocation
 * without attaching or releasing it.
 * `deadline` bounds the discovery child in milliseconds; default: `CAPTURE_DISCOVERY.deadline`.
 * `stdout` receives the report line and `stderr` each refusal; default: the process streams.
 *
 * @example
 * ```ts
 * const reader: CaptureReaderOptions = {
 * 	root: process.cwd(),
 * 	config: `${process.cwd()}/configs/app/vite.journey.config.ts`,
 * 	selection: { selector: 'pages:mail' },
 * 	journeys: `${process.cwd()}/tmp/journey`,
 * 	checks: 'tests/setupCapture.ts',
 * }
 * ```
 */
export interface CaptureReaderOptions {
	readonly root: string
	readonly config: string
	readonly mode?: string
	readonly selection: CaptureReadOptions
	readonly journeys: string
	readonly checks?: string
	readonly requests?: string
	readonly invocation?: CaptureInvocationInterface
	readonly deadline?: number
	readonly stdout?: CaptureWriteHandler
	readonly stderr?: CaptureWriteHandler
	readonly progress?: ProgressDisplayMode
	readonly environment?: Readonly<Record<string, string | undefined>>
	readonly tty?: boolean
	readonly columns?: number
}

/**
 * Declares the viewport one wrapper project produces beside the project's own name.
 *
 * @remarks
 * `project` is the Vitest project label, which a destination names as its producer. The geometry
 * is the viewport the wrapper declares for that project's producing variant, never one derived from
 * an output name.
 *
 * @example
 * ```ts
 * const producer: CaptureProducer = { project: 'journey:light-390', name: 'light-390', width: 390, height: 844 }
 * ```
 */
export interface CaptureProducer extends CaptureViewport {
	readonly project: string
}

/**
 * Supplies the wrapper path, the journey artifact directory, and the request directory a reader command line falls back to.
 *
 * @remarks
 * All are repository-relative; the command line's `--config` and `--journeys` replace the first two.
 * An omitted `requests` is `CAPTURE_DEFAULTS.requests`.
 *
 * @example
 * ```ts
 * const defaults: CaptureReaderDefaults = { config: 'configs/app/vite.journey.config.ts', journeys: 'tmp/journey' }
 * ```
 */
export interface CaptureReaderDefaults {
	readonly config: string
	readonly journeys: string
	readonly requests?: string
}

/**
 * Returns a reader's authenticated selection, uniform scopes, and engine for pixel classification.
 *
 * @remarks
 * `directory` is the host's primary run directory, which holds the stamped run records. `uniform`
 * preserves the wrapper's uniform scopes for mixed observations only. Default: every scope. An
 * empty list judges none, while the authenticated selection retains every frame for the other checks.
 *
 * @example
 * ```ts
 * const { population, variants } = await preflight.read()
 * ```
 */
export interface CaptureReaderSelection {
	readonly integrity: CaptureIntegrityInterface
	readonly population: CaptureReadResult
	readonly variants: readonly CaptureProducer[]
	readonly directory: string
	readonly uniform?: readonly string[]
}

/**
 * Carries a judged run record and the verified text of the journey artifact it names.
 *
 * @example
 * ```ts
 * const result: CaptureArtifactResult = { record, run, file, text }
 * ```
 */
export interface CaptureArtifactResult {
	readonly record: string
	readonly run: CaptureRun
	readonly file: string
	readonly text: string
}

/**
 * Names the run record a judged frame's stamp points at and the case that stamped it.
 *
 * @example
 * ```ts
 * const judged: CaptureJudgedRecord = { record: 'tmp/captures/states/runs/a/narrow/light-390.json', case: 'mail shows the inbox' }
 * ```
 */
export interface CaptureJudgedRecord {
	readonly record: string
	readonly case: string
}

/**
 * Pairs a judged frame with its verified artifact, when one was read, and its coverage issues.
 *
 * @example
 * ```ts
 * const frame: CaptureJudgedFrame = { entry, artifact: undefined, issues: [] }
 * ```
 */
export interface CaptureJudgedFrame {
	readonly entry: CaptureDestination
	readonly artifact: CaptureArtifactResult | undefined
	readonly issues: readonly string[]
}

/**
 * Records one selected image's real bytes, geometry, and canonical destination.
 *
 * @example
 * ```ts
 * const result: CaptureDecodedImage = { entry, picture, digest, size: 2048 }
 * ```
 */
export interface CaptureDecodedImage {
	readonly entry: CaptureDestination
	readonly picture: CapturePicture
	readonly digest: string
	readonly size: number
}

/**
 * Retains source geometry and a bounded sheet thumbnail after a full frame has been judged.
 * @example
 * ```ts
 * const result: CaptureImageResult = { entry, picture: { width: 2880, height: 6000 }, thumbnail, digest, size: 2048 }
 * ```
 */
export interface CaptureImageResult extends Omit<CaptureDecodedImage, 'picture'> {
	readonly picture: Pick<CapturePicture, 'width' | 'height'>
	readonly thumbnail: CapturePicture
}

/**
 * Identifies the process and invocation that own a request directory.
 * @example
 * ```ts
 * const owner: CaptureOwnership = { pid: process.pid, id: 'capture-run' }
 * ```
 */
export interface CaptureOwnership {
	readonly pid: number
	readonly id: string
}

/**
 * Carries one judged frame to a host check: its destination, its decoded pixels, and its artifact.
 *
 * @remarks
 * `picture` is `undefined` when the frame's image could not be read, and `artifact` is `undefined`
 * when no verified journey artifact covers the frame. A check that needs either decides what an
 * absent one means; the reader already reports an unreadable image and an uncovered record.
 *
 * @example
 * ```ts
 * const frame: CaptureCheckFrame = { entry, picture, artifact: undefined }
 * ```
 */
export interface CaptureCheckFrame {
	readonly entry: CaptureDestination
	readonly picture: CapturePicture | undefined
	readonly artifact: CaptureArtifactResult | undefined
}

/**
 * Reads one judged frame against a host rule and returns the issues it finds, none when it passes.
 *
 * @example
 * ```ts
 * const check: CaptureCheckHandler = (frame) => (frame.picture.width < 100 ? ['frame is too narrow'] : [])
 * ```
 */
export type CaptureCheckHandler = (frame: CaptureCheckFrame) => readonly string[]

/**
 * Reports selected image checks without upgrading their engine freshness classifications.
 *
 * @remarks
 * `mixed` reports dimension mixtures without inferring intended or actual capture mode.
 * `directory` names the host's primary run directory, which holds the stamped run records.
 *
 * @example
 * ```ts
 * const result = await preflight.check()
 * result.issues // readonly string[]
 * ```
 */
export interface CapturePreflightResult {
	readonly mixed: readonly string[]
	readonly variants: readonly CaptureProducer[]
	readonly directory: string
	readonly selection: CaptureReadResult
	readonly freshness: CaptureCheckResult
	readonly images: readonly CaptureImageResult[]
	readonly issues: readonly string[]
}

/**
 * Reads the selected population's frames and reports their freshness, mixed observations, and coverage.
 *
 * @example
 * ```ts
 * const preflight: CapturePreflightInterface = createCapturePreflight(reader)
 * ```
 */
export interface CapturePreflightInterface {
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
	read(): Promise<CaptureReaderSelection>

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
	check(): Promise<CapturePreflightResult>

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
	execute(): Promise<number>
}

/**
 * Carries a contact-sheet output request separately from the population selection.
 *
 * @example
 * ```ts
 * const options: CaptureSheetOptions = { reader, output: '/repo/tmp/sheets' }
 * ```
 */
export interface CaptureSheetOptions {
	readonly reader: CaptureReaderOptions
	readonly output: string
}

/**
 * Holds one contact-sheet cell: a frame's destination, its shrunk picture, and what the sheet reports about it.
 *
 * @remarks
 * `source` is the decoded image's size, `undefined` when the image could not be read, and `factor`
 * is the whole-number reduction applied. `clipped` is true when the shrunk picture was cut at the
 * sheet's height limit.
 *
 * @example
 * ```ts
 * const cell: CaptureSheetCell = { entry, picture, source: undefined, factor: 1, clipped: false, freshness: undefined }
 * ```
 */
export interface CaptureSheetCell {
	readonly entry: CaptureDestination
	readonly picture: CapturePicture
	readonly source:
		| { readonly width: number; readonly height: number; readonly bytes: number }
		| undefined
	readonly factor: number
	readonly clipped: boolean
	readonly freshness: CaptureFreshness | undefined
}

/**
 * Holds the cells of one portfolio, owner, and state side by side as one composite picture.
 *
 * @example
 * ```ts
 * const group: CaptureSheetGroup = { identity: '["states","pages:mail","mail-screen"]', cells: [], picture }
 * ```
 */
export interface CaptureSheetGroup {
	readonly identity: string
	readonly cells: readonly CaptureSheetCell[]
	readonly picture: CapturePicture
}

/**
 * Holds a pair of groups side by side as one composite picture.
 *
 * @example
 * ```ts
 * const row: CaptureSheetRow = { groups: [], picture }
 * ```
 */
export interface CaptureSheetRow {
	readonly groups: readonly CaptureSheetGroup[]
	readonly picture: CapturePicture
}

/**
 * Holds one written sheet: its file name, the rows it stacks, and the composite picture.
 *
 * @example
 * ```ts
 * const page: CaptureSheetPage = { file: 'sheet-001.png', rows: [], picture }
 * ```
 */
export interface CaptureSheetPage {
	readonly file: string
	readonly rows: readonly CaptureSheetRow[]
	readonly picture: CapturePicture
}

/**
 * Holds the report a preflight prints on its `READER` line and a contact-sheet index carries.
 *
 * @remarks
 * `identical` groups the files whose bytes are identical, and `sizes` gives each readable image's
 * decoded dimensions and its file size in bytes. `acceptance` is always `false`: the report is
 * iteration evidence and never assembled-portfolio acceptance.
 *
 * @example
 * ```ts
 * const report: CaptureReaderReport = buildCaptureReaderReport(await preflight.check())
 * ```
 */
export interface CaptureReaderReport {
	readonly selection: CaptureReadResult
	readonly freshness: CaptureCheckResult
	readonly mixed: readonly string[]
	readonly issues: readonly string[]
	readonly identical: ReadonlyArray<readonly string[]>
	readonly sizes: ReadonlyArray<{
		readonly file: string
		readonly width: number
		readonly height: number
		readonly bytes: number
	}>
	readonly acceptance: false
}

/**
 * Holds a contact-sheet run's `index.json` document, which its `SHEETS` line also prints.
 *
 * @remarks
 * It carries every member of the preflight report beside `sheets`, which lists each written sheet
 * with its size and its rows of groups. A cell keeps every member of its sheet cell except the
 * picture, and `displayed` gives the size of the shrunk picture the sheet shows.
 *
 * @example
 * ```ts
 * const index: CaptureSheetIndex = { ...buildCaptureReaderReport(result), sheets: [] }
 * ```
 */
export interface CaptureSheetIndex extends CaptureReaderReport {
	readonly sheets: ReadonlyArray<{
		readonly file: string
		readonly width: number
		readonly height: number
		readonly rows: ReadonlyArray<
			ReadonlyArray<{
				readonly identity: string
				readonly cells: ReadonlyArray<
					Omit<CaptureSheetCell, 'picture'> & {
						readonly displayed: { readonly width: number; readonly height: number }
					}
				>
			}>
		>
	}>
}

/**
 * Carries parsed reader arguments and an optional contact-sheet output directory.
 *
 * @example
 * ```ts
 * const command: CaptureReaderCommand = { reader, output: '/repo/tmp/sheets' }
 * ```
 */
export interface CaptureReaderCommand {
	readonly reader: CaptureReaderOptions
	readonly output?: string
}

/**
 * Composes exactly the authenticated sparse state and output pairs for iteration review.
 *
 * @remarks Sheets remain preflight artifacts, never assembled-portfolio acceptance.
 *
 * @example
 * ```ts
 * const sheets: CaptureSheetsInterface = createCaptureSheets(options)
 * ```
 */
export interface CaptureSheetsInterface {
	/**
	 * Reads selected physical images, writes complete indexed sheets, and retains all refusals.
	 *
	 * @returns Exit 0 for current selected images without preflight defects, 1 for any defect or containment refusal, or 64 for refused usage
	 *
	 * @example
	 * ```ts
	 * const exit = await sheets.execute() // 0
	 * ```
	 */
	execute(): Promise<number>
}

/**
 * Carries the parsed registry command line: the wrapper, the variants to refresh, and the mode.
 *
 * @remarks `config` is absolute. An empty `variants` list refreshes every declared producing variant.
 * `bail` is `false` when the command line carries `--no-bail`, and absent otherwise.
 *
 * @example
 * ```ts
 * const parsed: CaptureRegistryArguments = { config: '/repo/configs/vite.journey.config.ts', variants: [] }
 * ```
 */
export interface CaptureRegistryArguments {
	readonly config: string
	readonly variants: readonly string[]
	readonly mode?: string
	readonly bail?: boolean
}

/**
 * Configures one registry refresh: its workspace, wrapper default, request directory, and command line.
 *
 * @remarks
 * `root` is the absolute workspace path. `config` is the repository-relative wrapper default, used
 * when the command line names no `--config`. `requests` is the repository-relative directory that
 * holds the request file the wrapper reads back. `argv` is the command line after the subcommand.
 * `stdout` and `stderr` receive the refresh's own lines and each child's output; default: the
 * process streams. `deadline` bounds the discovery child in milliseconds; default:
 * `CAPTURE_DISCOVERY.deadline`.
 *
 * @example
 * ```ts
 * const options: CaptureRegistrarOptions = {
 * 	root: process.cwd(),
 * 	config: 'configs/app/vite.journey.config.ts',
 * 	requests: 'tmp/capture',
 * 	argv: ['--variant', 'light-390'],
 * }
 * ```
 */
export interface CaptureRegistrarOptions {
	readonly root: string
	readonly config: string
	readonly requests: string
	readonly argv: readonly string[]
	readonly stdout?: CaptureWriteHandler
	readonly stderr?: CaptureWriteHandler
	readonly deadline?: number
	readonly progress?: ProgressDisplayMode
	readonly environment?: Readonly<Record<string, string | undefined>>
	readonly tty?: boolean
	readonly columns?: number
}

/**
 * Refreshes the accepted registry from one complete capture-free journey stage over the selected variants.
 *
 * @example
 * ```ts
 * const registrar: CaptureRegistrarInterface = createCaptureRegistrar(options)
 * const exit = await registrar.execute()
 * ```
 */
export interface CaptureRegistrarInterface {
	/**
	 * Runs each producing variant's complete journey, imports the receipts, and publishes the registry.
	 *
	 * @returns Exit 0 for a published registry, 1 for a refused, failed, or interrupted refresh, or 64 for refused usage
	 *
	 * @example
	 * ```ts
	 * const exit = await registrar.execute() // 0
	 * ```
	 */
	execute(): Promise<number>
}
