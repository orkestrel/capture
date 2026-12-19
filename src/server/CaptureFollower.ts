import type { NDJSONParserInterface } from '@orkestrel/ndjson'
import type {
	ProgressCancel,
	ProgressEndReason,
	ProgressError,
	ProgressEvent,
	ProgressFailure,
	ProgressProject,
	ProgressRun,
} from '@orkestrel/test/server'
import type { CaptureRequest } from '@src/core'
import type {
	CaptureFollowerInterface,
	CaptureFollowerOptions,
	CaptureNarratorInterface,
	CaptureProgressUpdate,
	CaptureWriteHandler,
} from './types.js'
import { closeSync, existsSync, openSync, readSync, statSync, watch } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import { attempt, isCodedError, isSafeInteger } from '@orkestrel/contract'
import { createNDJSONParser } from '@orkestrel/ndjson'
import { inspectProcess } from '@orkestrel/process/server'
import { computeProgressSpans, extractProgressEvents } from '@orkestrel/test/server'
import { CaptureError, describeCaptureError } from '@src/core'
import { CaptureNarrator } from './CaptureNarrator.js'
import { CAPTURE_EXIT, CAPTURE_PROGRESS_FOLLOW, CAPTURE_RUNS_DIRECTORY } from './constants.js'
import {
	collectCaptureProgressFiles,
	describeCaptureOutput,
	readCaptureActiveRequest,
	renderCaptureProgressEvent,
	resolveCaptureRelative,
} from './helpers.js'

/**
 * Tails the active or newest stage `.progress.jsonl` incrementally until stage `end` arrives and no request holder remains.
 *
 * @remarks
 * Watches the request and stage-run directories using `fs.watch` with bounded timed reads (`interval`),
 * reads in bounded `65_536`-byte slices while skipping oversized lines past `CAPTURE_PROGRESS_FOLLOW.lineBytes`,
 * decodes appended lines with `@orkestrel/ndjson`'s `createNDJSONParser()`, and streams either NDJSON
 * update objects (`json: true`) or live terminal/line progress with variant, owner, case, and `Journal`
 * `span` steps until stage completion and request-holder release.
 *
 * @example
 * ```ts
 * const follower = new CaptureFollower({ root: process.cwd(), requests: 'tmp/capture' })
 * const exit = await follower.follow()
 * ```
 */
export class CaptureFollower implements CaptureFollowerInterface {
	readonly #options: CaptureFollowerOptions
	readonly #stdout: CaptureWriteHandler
	readonly #alive: (pid: number) => boolean | undefined
	readonly #narrator: CaptureNarratorInterface
	readonly #interval: number
	readonly #cases = new Map<
		string,
		{ readonly project: string; readonly name: string; readonly time: number }
	>()
	readonly #projects = new Map<
		string,
		{
			planned: number
			done: number
			passed: number
			failed: number
			skipped: number
			pending: number
			modules: number
			collected: number
		}
	>()
	readonly #failures: ProgressFailure[] = []
	readonly #events: ProgressEvent[] = []
	#parser: NDJSONParserInterface = createNDJSONParser()
	#decoder = new StringDecoder('utf8')
	#request: CaptureRequest | undefined = undefined
	#file: string | undefined = undefined
	#offset = 0
	#pending = 0
	#skipLine = false
	#done = 0
	#planned = 0
	#passed = 0
	#failed = 0
	#initPid: number | undefined = undefined
	#initWall = 0
	#initTime = 0
	#bail = 0
	#lastTime = 0
	#endTime: number | undefined = undefined
	#firstCaseTime: number | undefined = undefined
	#endReason: ProgressEndReason | undefined = undefined
	#overhead: number | undefined = undefined
	#unhandled: readonly ProgressError[] = []
	#cancel: ProgressCancel | undefined = undefined
	#ended = false
	#writerDead = false
	#sawHolder = false
	readonly #active = new Set<symbol>()

	/**
	 * Binds the workspace, request directory, output stream, and incremental read interval.
	 *
	 * @param options - Follower root, request directory, JSON/TTY options, interval bound, liveness probe, and abort signal
	 */
	constructor(options: CaptureFollowerOptions) {
		this.#options = options
		this.#stdout = options.stdout ?? process.stdout.write.bind(process.stdout)
		this.#alive = options.alive ?? inspectProcess
		this.#interval = options.interval ?? CAPTURE_PROGRESS_FOLLOW.interval
		const columns =
			options.columns ?? (options.stdout === undefined ? process.stdout.columns : undefined)
		const tty = options.tty ?? (options.stdout === undefined && process.stdout.isTTY === true)
		this.#narrator = new CaptureNarrator({
			...(options.progress === undefined ? {} : { mode: options.progress }),
			...(options.environment === undefined ? {} : { environment: options.environment }),
			stream: this.#stdout,
			tty,
			...(columns === undefined ? {} : { columns }),
		})
	}

	async follow(): Promise<number> {
		if (this.#active.size > 0)
			throw new CaptureError('Capture follower is already active', { code: 'STAGE' })
		const token = Symbol('follow')
		this.#active.add(token)
		try {
			const { root, requests, signal } = this.#options
			this.#resetFileState()
			this.#file = undefined
			this.#request = undefined
			this.#sawHolder = false
			const initial = readCaptureActiveRequest(root, requests, this.#alive)
			const existing = collectCaptureProgressFiles(root, requests)
			if (initial.holders.length === 0 && existing.length === 0) {
				const runs = resolve(root, requests, CAPTURE_RUNS_DIRECTORY)
				throw new CaptureError(
					`No stage has written a progress file under ${resolveCaptureRelative(root, runs)}; run a journey, frames, or registry command first`,
					{ code: 'STAGE', context: { directory: resolveCaptureRelative(root, runs) } },
				)
			}
			if (initial.holders.length > 0) this.#sawHolder = true
			for (;;) {
				signal?.throwIfAborted()
				const active = readCaptureActiveRequest(root, requests, this.#alive)
				if (active.holders.length > 0) this.#sawHolder = true
				this.#select(active)
				this.#drain()
				if (
					this.#file !== undefined &&
					this.#initPid !== undefined &&
					this.#alive(this.#initPid) === false
				) {
					this.#writerDead = true
				}
				if (this.#settled(active.holders.length)) {
					this.#finish()
					return CAPTURE_EXIT.passed
				}
				if (
					active.request !== undefined &&
					active.file !== undefined &&
					active.file !== this.#file &&
					(this.#ended || this.#writerDead)
				) {
					continue
				}
				await this.#wait(this.#watchTargets(), this.#interval, signal)
			}
		} finally {
			this.#active.delete(token)
			this.#narrator.clear()
		}
	}

	#resetFileState(): void {
		this.#offset = 0
		this.#pending = 0
		this.#skipLine = false
		this.#parser = createNDJSONParser()
		this.#decoder = new StringDecoder('utf8')
		this.#cases.clear()
		this.#projects.clear()
		this.#failures.length = 0
		this.#events.length = 0
		this.#done = 0
		this.#planned = 0
		this.#passed = 0
		this.#failed = 0
		this.#initPid = undefined
		this.#initWall = 0
		this.#initTime = 0
		this.#bail = 0
		this.#lastTime = 0
		this.#endTime = undefined
		this.#firstCaseTime = undefined
		this.#endReason = undefined
		this.#overhead = undefined
		this.#unhandled = []
		this.#cancel = undefined
		this.#ended = false
		this.#writerDead = false
	}

	#select(active: ReturnType<typeof readCaptureActiveRequest>): void {
		const { root, requests } = this.#options
		if (active.request !== undefined && active.file !== undefined) {
			if (
				this.#file === undefined ||
				(active.file !== this.#file && (this.#ended || this.#writerDead))
			) {
				if (this.#file !== undefined) this.#drain()
				this.#switch(active.file, active.request)
				return
			}
			if (active.file === this.#file) this.#request = active.request
			return
		}
		if (this.#file === undefined) {
			const [newest] = collectCaptureProgressFiles(root, requests)
			if (newest !== undefined) this.#switch(newest, undefined)
		}
	}

	#switch(file: string, request: CaptureRequest | undefined): void {
		this.#file = file
		this.#request = request
		this.#resetFileState()
		if (this.#options.json !== true) {
			const scope =
				request === undefined
					? ''
					: ` (${request.selector}${request.variants.length === 0 ? '' : `: ${request.variants.join(', ')}`})`
			this.#narrator.line(`follow ${file}${scope}`)
		}
	}

	#drain(): void {
		if (this.#file === undefined) return
		const full = resolve(this.#options.root, this.#file)
		if (!existsSync(full)) return
		const stat = attempt(() => statSync(full))
		if (!stat.success || !stat.value.isFile()) return
		if (stat.value.size < this.#offset) this.#resetFileState()
		if (stat.value.size === this.#offset) return
		const read = attempt(() => {
			const handle = openSync(full, 'r')
			const buffer = Buffer.allocUnsafe(CAPTURE_PROGRESS_FOLLOW.chunkBytes)
			try {
				for (;;) {
					const remaining = stat.value.size - this.#offset
					if (remaining <= 0) break
					const length = Math.min(remaining, CAPTURE_PROGRESS_FOLLOW.chunkBytes)
					const bytes = readSync(handle, buffer, 0, length, this.#offset)
					if (bytes <= 0) break
					this.#offset += bytes
					this.#consume(this.#decoder.write(buffer.subarray(0, bytes)))
				}
			} finally {
				closeSync(handle)
			}
		})
		if (!read.success) {
			if (isCodedError(read.error) && read.error.code === 'ENOENT') return
			if (read.error instanceof CaptureError) throw read.error
			throw new CaptureError(
				`Cannot read the progress file ${this.#file}: ${describeCaptureOutput(describeCaptureError(read.error))}`,
				{ code: 'STAGE', cause: read.error, context: { file: this.#file } },
			)
		}
	}

	#consume(chunk: string): void {
		if (chunk === '') return
		const parts = chunk.split('\n')
		for (const part of parts.slice(0, -1)) {
			if (this.#skipLine) {
				this.#skipLine = false
				this.#pending = 0
				continue
			}
			if (this.#pending + part.length > CAPTURE_PROGRESS_FOLLOW.lineBytes) {
				this.#parser.clear()
				this.#pending = 0
				continue
			}
			this.#pending = 0
			this.#parse(`${part}\n`)
		}
		const tail = parts.at(-1) ?? ''
		if (tail === '' || this.#skipLine) return
		if (this.#pending + tail.length > CAPTURE_PROGRESS_FOLLOW.lineBytes) {
			this.#parser.clear()
			this.#pending = 0
			this.#skipLine = true
			return
		}
		this.#pending += tail.length
		this.#parse(tail)
	}

	#parse(text: string): void {
		const records = attempt(() => this.#parser.parse(text))
		if (!records.success) {
			throw new CaptureError(
				`Cannot read the progress file ${this.#file ?? ''}: ${describeCaptureOutput(describeCaptureError(records.error))}`,
				{ code: 'STAGE', cause: records.error, context: { file: this.#file } },
			)
		}
		for (const record of records.value) {
			const parsed = attempt(() => extractProgressEvents(`${JSON.stringify(record)}\n`)[0])
			if (!parsed.success || parsed.value === undefined) {
				const cause = parsed.success ? new Error('Invalid progress event') : parsed.error
				throw new CaptureError(
					`Cannot read the progress file ${this.#file ?? ''}: ${describeCaptureOutput(describeCaptureError(cause))}`,
					{ code: 'STAGE', cause, context: { file: this.#file } },
				)
			}
			this.#apply(parsed.value)
		}
	}

	#ensureProject(name: string): {
		planned: number
		done: number
		passed: number
		failed: number
		skipped: number
		pending: number
		modules: number
		collected: number
	} {
		const existing = this.#projects.get(name)
		if (existing !== undefined) return existing
		const created = {
			planned: 0,
			done: 0,
			passed: 0,
			failed: 0,
			skipped: 0,
			pending: 0,
			modules: 0,
			collected: 0,
		}
		this.#projects.set(name, created)
		return created
	}

	#apply(event: ProgressEvent): void {
		// Stage spans carry the runner's clock rather than Vitest's, so only child events advance #lastTime.
		if (!(event.event === 'span' && event.category === 'stage')) this.#lastTime = event.time
		if (event.event === 'init') {
			this.#initPid = isSafeInteger(event.pid) && event.pid > 0 ? event.pid : undefined
			this.#initWall = event.wall
			this.#initTime = event.time
			this.#bail = event.bail
			this.#cases.clear()
			this.#projects.clear()
			this.#failures.length = 0
			this.#events.length = 0
			this.#done = 0
			this.#planned = 0
			this.#passed = 0
			this.#failed = 0
			this.#endTime = undefined
			this.#firstCaseTime = undefined
			this.#endReason = undefined
			this.#overhead = undefined
			this.#unhandled = []
			this.#cancel = undefined
			this.#ended = false
			this.#writerDead = false
		} else if (event.event === 'start') {
			for (const spec of event.specifications) this.#ensureProject(spec.project).modules += 1
		} else if (event.event === 'collected') {
			const project = this.#ensureProject(event.project)
			project.collected += 1
			project.planned += event.planned
			this.#planned += event.planned
			if (event.errors.length > 0) {
				project.failed += 1
				this.#failed += 1
				this.#failures.push({
					project: event.project,
					module: event.module,
					name: undefined,
					time: event.time,
					relation: this.#failures.length === 0 ? 'first' : 'later',
					error: event.errors[0],
				})
			}
		} else if (event.event === 'ready') {
			this.#cases.set(event.id, { project: event.project, name: event.name, time: event.time })
		} else if (event.event === 'cancel') {
			this.#cancel ??= { reason: event.reason, time: event.time }
		} else if (event.event === 'case') {
			this.#cases.delete(event.id)
			const project = this.#ensureProject(event.project)
			if (event.state !== 'pending') {
				this.#done += 1
				project.done += 1
				if (this.#firstCaseTime === undefined) {
					this.#firstCaseTime = event.time - (event.duration ?? 0)
				}
			}
			if (event.state === 'passed') {
				this.#passed += 1
				project.passed += 1
			} else if (event.state === 'failed') {
				this.#failed += 1
				project.failed += 1
				this.#failures.push({
					project: event.project,
					module: event.module,
					name: event.name,
					time: event.time,
					relation:
						this.#failures.length === 0 ? 'first' : this.#cancel !== undefined ? 'bail' : 'later',
					error: event.errors?.[0],
				})
			} else if (event.state === 'skipped') {
				project.skipped += 1
			} else {
				project.pending += 1
			}
		} else if (event.event === 'end') {
			this.#ended = true
			this.#endTime = event.time
			this.#endReason = event.reason
			this.#overhead = event.overhead
			this.#unhandled = event.unhandled
			this.#cases.clear()
		}
		this.#events.push(event)
		if (this.#options.json === true) {
			const run = this.#buildRun(Date.now())
			const update: CaptureProgressUpdate = {
				file: this.#file ?? '',
				...(this.#request === undefined
					? {}
					: {
							stage: this.#request.stage,
							owner: this.#request.selector,
							variants: this.#request.variants,
						}),
				event,
				...(run === undefined ? {} : { run }),
			}
			this.#stdout(`${JSON.stringify(update)}\n`)
			return
		}
		const caseName =
			'id' in event && event.id !== undefined ? this.#cases.get(event.id)?.name : undefined
		const line = renderCaptureProgressEvent(event, this.#request?.selector, caseName, {
			done: this.#done,
			planned: this.#planned,
			passed: this.#passed,
			failed: this.#failed,
		})
		if (line !== undefined) this.#narrator.line(line)
		if (!this.#ended && this.#planned > 0) {
			this.#narrator.bar(
				`${this.#request?.selector ?? 'stage'} (${String(this.#done)}/${String(this.#planned)})`,
				this.#done,
				this.#planned,
			)
		}
	}

	#buildRun(now: number): ProgressRun | undefined {
		if (this.#initPid === undefined) return undefined
		const projects: readonly ProgressProject[] = [...this.#projects.entries()].map(
			([name, stats]) => ({ name, ...stats }),
		)
		const exact =
			projects.length > 0 &&
			projects.every((project) => project.modules > 0 && project.collected >= project.modules)
		// The runner's stage span line follows Vitest's end line, so an ended run reads its clock at the end line.
		const last = this.#endTime ?? this.#lastTime
		const elapsed = this.#ended
			? Math.max(0, last - this.#initTime)
			: Math.max(0, now - this.#initWall)
		const span = this.#firstCaseTime === undefined ? 0 : last - this.#firstCaseTime
		const rate = this.#done > 0 && span > 0 ? (this.#done / span) * 60_000 : undefined
		const remaining =
			!this.#ended && exact && rate !== undefined && this.#planned > this.#done
				? ((this.#planned - this.#done) / rate) * 60_000
				: undefined
		return {
			pid: this.#initPid,
			wall: this.#initWall,
			state: this.#endReason ?? 'live',
			bail: this.#bail,
			elapsed,
			done: this.#done,
			planned: this.#planned,
			exact,
			rate,
			remaining,
			projects,
			running: [...this.#cases.values()].map((entry) => ({
				project: entry.project,
				name: entry.name,
				duration: Math.max(0, now - (this.#initWall + entry.time - this.#initTime)),
			})),
			cancel: this.#cancel,
			failures: this.#failures,
			overhead: this.#overhead,
			unhandled: this.#unhandled,
			spans: computeProgressSpans(this.#events),
		}
	}

	#settled(holders: number): boolean {
		if (holders > 0) return false
		if (this.#file === undefined) return this.#sawHolder
		return this.#ended || this.#writerDead || this.#initPid === undefined
	}

	#finish(): void {
		if (
			this.#file !== undefined &&
			!this.#ended &&
			(this.#writerDead || (this.#sawHolder && this.#initPid === undefined))
		) {
			if (this.#options.json === true) {
				const update: CaptureProgressUpdate = {
					file: this.#file,
					...(this.#request === undefined
						? {}
						: {
								stage: this.#request.stage,
								owner: this.#request.selector,
								variants: this.#request.variants,
							}),
					interrupted: true,
				}
				this.#stdout(`${JSON.stringify(update)}\n`)
			} else {
				this.#narrator.line(`interrupted ${this.#file}`)
			}
			return
		}
		this.#narrator.clear()
	}

	#watchTargets(): readonly string[] {
		const { root, requests } = this.#options
		const requestsDir = resolve(root, requests)
		const runsDir = resolve(requestsDir, CAPTURE_RUNS_DIRECTORY)
		const fileDir = this.#file === undefined ? undefined : dirname(resolve(root, this.#file))
		return [...new Set([requestsDir, runsDir, ...(fileDir === undefined ? [] : [fileDir])])].filter(
			(directory) => existsSync(directory),
		)
	}

	async #wait(
		directories: readonly string[],
		interval: number,
		signal?: AbortSignal,
	): Promise<void> {
		signal?.throwIfAborted()
		const settled = Promise.withResolvers<void>()
		const controller = new AbortController()
		const watchers = directories.flatMap((directory) => {
			const opened = attempt(() => watch(directory, { persistent: false }, () => settled.resolve()))
			if (!opened.success) return []
			opened.value.on('error', () => settled.resolve())
			return [opened.value]
		})
		signal?.addEventListener('abort', () => settled.reject(signal.reason), {
			once: true,
			signal: controller.signal,
		})
		const timer = setTimeout(() => settled.resolve(), interval)
		try {
			await settled.promise
		} finally {
			controller.abort()
			clearTimeout(timer)
			for (const watcher of watchers) watcher.close()
		}
	}
}
