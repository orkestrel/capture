import type { DuplexInterface } from '@orkestrel/process'
import type { CaptureRequest } from '@src/core'
import type {
	CaptureDiscoveryRequest,
	CaptureExecutionResult,
	CaptureHolder,
	CaptureInvocationInterface,
	CaptureInvocationOptions,
	CaptureOwnership,
} from './types.js'
import { randomUUID } from 'node:crypto'
import {
	appendFileSync,
	linkSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	renameSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs'
import { resolve } from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import {
	attempt,
	isCodedError,
	isRecord,
	isSafeInteger,
	parseJSON,
	preview,
} from '@orkestrel/contract'
import { createDuplex, inspectProcess } from '@orkestrel/process/server'
import { createTimeout } from '@orkestrel/timeout'
import {
	CAPTURE_REQUEST_PREFIX,
	CaptureError,
	describeCaptureError,
	isCaptureError,
} from '@src/core'
import {
	CAPTURE_FLAG,
	CAPTURE_FLAG_VALUE,
	CAPTURE_REFUSAL_LIMIT,
	CAPTURE_REQUESTS_FLAG,
	CAPTURE_RUNS_DIRECTORY,
	CAPTURE_SURVIVORS_FILE,
	CAPTURE_OWNER_FILE,
	CAPTURE_OWNER_TIMEOUT,
	CAPTURE_OWNER_BACKOFF,
} from './constants.js'
import {
	readCaptureRequestOwner,
	settleCaptureShutdown,
	matchesCaptureTransient,
} from './helpers.js'

/**
 * Owns one runner invocation's identity, request file, children, and interruption.
 *
 * @remarks
 * The runner creates one for discovery and each changed owner, so the abort controller, session
 * registry, and spawn log belong to an invocation. Interruption derives from the controller's
 * signal. Sessions end the Windows process tree, or signal the POSIX group with SIGTERM and then
 * SIGKILL after a 250 ms grace. A linked timeout ends discovery without interrupting the invocation.
 * Raw stdout is decoded across chunk boundaries and flushed at termination. A writer failure or
 * an observation cutoff refuses the stage rather than accepting incomplete evidence.
 *
 * @example
 * ```ts
 * const invocation = new CaptureInvocation({
 * 	command: 'journey',
 * 	root: process.cwd(),
 * 	requests: 'tmp/units',
 * 	stdout: (text) => process.stdout.write(text),
 * 	stderr: (text) => process.stderr.write(text),
 * })
 * invocation.attach()
 * ```
 */
export class CaptureInvocation implements CaptureInvocationInterface {
	readonly #options: CaptureInvocationOptions
	readonly #id = randomUUID()
	readonly #controller = new AbortController()
	readonly #children = new Set<DuplexInterface>()
	readonly #unconfirmed = new Set<number>()
	readonly #stopping = new Map<DuplexInterface, Promise<boolean>>()
	readonly #launches: string[] = []
	readonly #interrupt = this.#abort.bind(this)
	readonly #request: string
	readonly #directory: string
	readonly #lock: string
	#lease: string | undefined
	#termination: Promise<readonly unknown[]> | undefined

	/**
	 * Creates the invocation entity for one runner call.
	 *
	 * @param options - The command, the workspace, the request directory, and the output writers
	 */
	constructor(options: CaptureInvocationOptions) {
		this.#options = options
		this.#request = resolve(
			options.root,
			options.requests,
			`${CAPTURE_REQUEST_PREFIX}-${String(process.pid)}.json`,
		)
		this.#directory = resolve(options.root, options.requests, CAPTURE_RUNS_DIRECTORY, this.#id)
		this.#lock = resolve(options.root, options.requests, CAPTURE_OWNER_FILE)
	}

	get id(): string {
		return this.#id
	}

	get request(): string {
		return this.#request
	}

	get directory(): string {
		return this.#directory
	}

	get signal(): AbortSignal {
		return this.#controller.signal
	}

	get interrupted(): boolean {
		return this.#controller.signal.aborted
	}

	attach(): void {
		process.on('SIGINT', this.#interrupt)
		process.on('SIGTERM', this.#interrupt)
	}

	async release(): Promise<void> {
		const failures: unknown[] = []
		const kept: string[] = []
		try {
			if (this.#termination !== undefined) await this.#termination
			failures.push(
				...(await settleCaptureShutdown(
					() => this.retract(),
					[...this.#children].map((child) => () => this.#stop(child)),
				)),
			)
		} catch (error) {
			failures.push(error)
		} finally {
			process.off('SIGINT', this.#interrupt)
			process.off('SIGTERM', this.#interrupt)
			if (this.#lease !== undefined) {
				const removal = attempt(() => {
					const deadline = performance.now() + CAPTURE_OWNER_TIMEOUT
					const marker = attempt(() => this.#read(deadline))
					if (!marker.success) {
						if (isCodedError(marker.error) && marker.error.code === 'ENOENT') return
						throw marker.error
					}
					if (this.#owner(marker.value).id !== this.id) return
					if (this.#unconfirmed.size > 0) {
						kept.push(`ownership marker retained: ${this.#lock}`)
						const record = attempt(() => this.#record())
						if (record.success) kept.push(`child record: ${record.value}`)
						else failures.push(record.error)
						return
					}
					this.#remove(deadline)
				})
				if (removal.success && this.#unconfirmed.size === 0) this.#lease = undefined
				else if (!removal.success) failures.push(removal.error)
			}
		}
		if (failures.length > 0 || this.#unconfirmed.size > 0)
			throw new CaptureError(
				`Capture shutdown failed${this.#unconfirmed.size === 0 ? '' : `; child termination was not confirmed for process ${[...this.#unconfirmed].join(', ')}`}${kept.map((entry) => `; ${entry}`).join('')}`,
				{
					code: 'STAGE',
					cause: new AggregateError(failures),
				},
			)
	}

	prepare(): void {
		this.#requireNotRetained()
		const requests = resolve(this.#options.root, this.#options.requests)
		attempt(() => mkdirSync(requests, { recursive: true }))
		this.#claim()
		for (const name of readdirSync(requests)) {
			const pid = readCaptureRequestOwner(name)
			if (pid === undefined || pid === process.pid) continue
			// A directory under a request file's name survives the nonrecursive removal, as a claim temporary does.
			if (this.#alive(pid) === false)
				attempt(() => rmSync(resolve(requests, name), { force: true }))
		}
	}

	holders(): readonly CaptureHolder[] {
		const requests = resolve(this.#options.root, this.#options.requests)
		const pids = new Set(
			readdirSync(requests).flatMap((name) => {
				const pid = readCaptureRequestOwner(name)
				return pid === undefined || (pid === process.pid && this.#lease !== undefined) ? [] : [pid]
			}),
		)
		return [...pids].flatMap((pid) => {
			const alive = this.#alive(pid)
			return alive === false ? [] : [{ pid, inspected: alive === true }]
		})
	}

	publish(request: CaptureRequest | CaptureDiscoveryRequest): void {
		this.#requireNotRetained()
		this.#claim()
		writeFileSync(`${this.#request}.tmp`, `${JSON.stringify(request)}\n`)
		renameSync(`${this.#request}.tmp`, this.#request)
	}

	retract(): void {
		if (this.#lease === undefined) return
		const results = [
			attempt(() => rmSync(this.#request, { force: true })),
			attempt(() => rmSync(`${this.#request}.tmp`, { force: true })),
		]
		const failures = results.flatMap((result) => (result.success ? [] : [result.error]))
		if (failures.length > 0)
			throw new CaptureError('Capture request removal failed', {
				code: 'STAGE',
				cause: new AggregateError(failures),
			})
	}

	launched(log: string): boolean {
		return this.#launches.includes(log)
	}

	async spawn(
		args: readonly string[],
		log: string,
		capture: boolean,
		deadline?: number,
	): Promise<CaptureExecutionResult> {
		this.#requireNotRetained()
		this.signal.throwIfAborted()
		const timeout =
			deadline === undefined ? undefined : createTimeout({ ms: deadline, signal: this.signal })
		// Keep the armed signal: a later parent abort clears the handle's expiry reading.
		const expiry = timeout?.signal
		const failure = new AbortController()
		const decoder = new StringDecoder('utf8')
		const signal = AbortSignal.any([
			this.signal,
			failure.signal,
			...(expiry === undefined ? [] : [expiry]),
		])
		try {
			mkdirSync(this.#directory, { recursive: true })
			writeFileSync(log, '')
			const session = createDuplex({
				command: {
					file: process.execPath,
					arguments: args,
					// The merge drops every inherited name an override claims by case, the unset flag included.
					environment: {
						[CAPTURE_REQUESTS_FLAG]: resolve(this.#options.root, this.#options.requests),
						[CAPTURE_FLAG]: capture ? CAPTURE_FLAG_VALUE : undefined,
					},
				},
				workspace: this.#options.root,
				grace: 250,
				signal,
				on: {
					stdout: (bytes) => {
						appendFileSync(log, decoder.write(Buffer.from(bytes)))
					},
					stderr: (text) => {
						this.#options.stderr(text)
						appendFileSync(log, text)
					},
					error: (error) =>
						failure.abort(
							new CaptureError(`Capture child failed: ${describeCaptureError(error)}`, {
								code: 'STAGE',
								cause: error,
							}),
						),
				},
				// Session listeners isolate throws; a lost tee must still refuse all evidence.
				error: (error) =>
					failure.abort(
						new CaptureError('Capture child output could not be recorded', {
							code: 'STAGE',
							cause: error,
						}),
					),
			})
			this.#children.add(session)
			this.#launches.push(log)
			try {
				timeout?.start()
				this.#options.stdout(`pid=${String(session.pid)}\n`)
				await session.end()
				const outcome = await session.exit
				const tail = decoder.end()
				// The tail is written outside the session's listener isolation, so its failure joins the same refusal.
				try {
					if (tail !== '') {
						appendFileSync(log, tail)
					}
				} catch (error) {
					failure.abort(
						new CaptureError('Capture child output could not be recorded', {
							code: 'STAGE',
							cause: error,
						}),
					)
				}
				failure.signal.throwIfAborted()
				if (!outcome.drained)
					throw new CaptureError(
						'Capture child observation was cut off before its output drained',
						{
							code: 'STAGE',
						},
					)
				return {
					code: outcome.code,
					signal: outcome.signal,
					...(session.pid === undefined ? {} : { pid: session.pid }),
					...(expiry?.aborted === true ? { expired: true } : {}),
				}
			} finally {
				await this.#stop(session)
			}
		} catch (error) {
			if (isCaptureError(error)) throw error
			throw new CaptureError('Capture child execution failed', { code: 'STAGE', cause: error })
		} finally {
			timeout?.clear()
		}
	}

	#abort(): void {
		if (this.signal.aborted) return
		this.#controller.abort(new CaptureError('Runner interrupted', { code: 'STAGE' }))
		this.#termination = settleCaptureShutdown(
			() => this.retract(),
			[...this.#children].map((child) => () => this.#stop(child)),
		)
	}

	#requireNotRetained(): void {
		if (this.#unconfirmed.size > 0)
			throw new CaptureError(
				`Capture ownership is retained by unconfirmed child process ${[...this.#unconfirmed].join(', ')}`,
				{ code: 'STAGE' },
			)
	}

	#stop(child: DuplexInterface): Promise<boolean> {
		const active = this.#stopping.get(child)
		if (active !== undefined) return active
		if (!this.#children.has(child)) return Promise.resolve(true)
		const stopping = this.#stopChild(child).finally(() => {
			this.#stopping.delete(child)
		})
		this.#stopping.set(child, stopping)
		return stopping
	}

	async #stopChild(child: DuplexInterface): Promise<boolean> {
		if (child.pid !== undefined) this.#unconfirmed.add(child.pid)
		const confirmed = await (this.#options.terminate === undefined
			? child.stop()
			: this.#options.terminate(child))
		if (confirmed && child.pid !== undefined) this.#unconfirmed.delete(child.pid)
		if (confirmed) {
			await child.destroy()
			this.#children.delete(child)
		}
		return confirmed
	}

	#read(deadline: number): string {
		const result = attempt(() =>
			this.#options.ownership?.read === undefined
				? readFileSync(this.#lock, 'utf8')
				: this.#options.ownership.read(this.#lock),
		)
		if (result.success) return result.value
		if (!matchesCaptureTransient(result.error, this.#options.ownership?.platform))
			throw result.error
		this.#backoff(deadline, result.error)
		return this.#read(deadline)
	}

	#remove(deadline: number): void {
		const result = attempt(() => {
			// Re-read on every retry, including after a failed unlink.
			if (this.#owner(this.#read(deadline)).id !== this.id) return
			if (this.#options.ownership?.remove === undefined) rmSync(this.#lock, { force: true })
			else this.#options.ownership.remove(this.#lock)
		})
		if (result.success) return
		if (isCodedError(result.error) && result.error.code === 'ENOENT') return
		if (!matchesCaptureTransient(result.error, this.#options.ownership?.platform))
			throw result.error
		this.#backoff(deadline, result.error)
		this.#remove(deadline)
	}

	#record(retry = true): string {
		const file = resolve(this.#directory, CAPTURE_SURVIVORS_FILE)
		const text = JSON.stringify({
			pid: process.pid,
			id: this.id,
			command: this.#options.command,
			children: [...this.#unconfirmed],
			at: new Date().toISOString(),
		})
		try {
			if (this.#options.ownership?.write === undefined) writeFileSync(file, text, { flag: 'wx' })
			else this.#options.ownership.write(file, text)
			return file
		} catch (error) {
			const code =
				error instanceof Error && 'code' in error ? String(error.code) : describeCaptureError(error)
			if (code === 'EEXIST') return file
			if (code === 'ENOENT' && retry) {
				mkdirSync(this.#directory, { recursive: true })
				return this.#record(false)
			}
			throw new CaptureError(`Cannot write capture child record (${code}): ${file}`, {
				code: 'STAGE',
				cause: error,
			})
		}
	}

	#write(file: string, text: string): void {
		try {
			if (this.#options.ownership?.write === undefined) writeFileSync(file, text, { flag: 'wx' })
			else this.#options.ownership.write(file, text)
		} catch (error) {
			throw new CaptureError(
				`Cannot write capture ownership temporary (${error instanceof Error && 'code' in error ? String(error.code) : describeCaptureError(error)}): ${file}`,
				{ code: 'STAGE', cause: error },
			)
		}
	}

	#backoff(deadline: number, error?: unknown): void {
		const left = deadline - performance.now()
		if (left <= 0)
			throw new CaptureError(
				error === undefined
					? `Capture ownership marker kept changing until the deadline: ${this.#lock}; rerun after serializing capture commands`
					: `Capture ownership marker is temporarily unavailable (${error instanceof Error && 'code' in error ? String(error.code) : describeCaptureError(error)}): ${this.#lock}; rerun after serializing capture commands`,
				{ code: 'STAGE', ...(error === undefined ? {} : { cause: error }) },
			)
		Atomics.wait(
			new Int32Array(new SharedArrayBuffer(4)),
			0,
			0,
			Math.min(CAPTURE_OWNER_BACKOFF, left),
		)
	}

	#claim(): void {
		if (this.#lease !== undefined) return
		const directory = attempt(() => statSync(resolve(this.#options.root, this.#options.requests)))
		if (!directory.success || !directory.value.isDirectory())
			throw new CaptureError(
				`Capture request directory is unavailable: ${resolve(this.#options.root, this.#options.requests)}`,
				{ code: 'STAGE', ...(!directory.success ? { cause: directory.error } : {}) },
			)
		const requests = resolve(this.#options.root, this.#options.requests)
		for (const name of readdirSync(requests)) {
			if (!name.startsWith(`${CAPTURE_OWNER_FILE}.`) || !name.endsWith('.tmp')) continue
			const [pid] = name.slice(CAPTURE_OWNER_FILE.length + 1).split('.')
			if (
				pid !== undefined &&
				/^\d+$/u.test(pid) &&
				isSafeInteger(Number(pid)) &&
				Number(pid) > 0 &&
				this.#alive(Number(pid)) === false
			)
				attempt(() => rmSync(resolve(requests, name), { force: true }))
		}
		const temporary = `${this.#lock}.${String(process.pid)}.${this.id}.tmp`
		try {
			this.#write(temporary, JSON.stringify({ pid: process.pid, id: this.id }))
			const deadline = performance.now() + CAPTURE_OWNER_TIMEOUT
			this.#acquire(temporary, deadline)
		} catch (error) {
			if (isCaptureError(error)) throw error
			const code =
				error instanceof Error && 'code' in error ? String(error.code) : describeCaptureError(error)
			const unsupported = [
				'ENOTSUP',
				'EOPNOTSUPP',
				'ENOSYS',
				'EXDEV',
				...((this.#options.ownership?.platform ?? process.platform) === 'win32' ? [] : ['EPERM']),
			].includes(code)
			throw new CaptureError(
				`Cannot link capture ownership (${code}): ${this.#lock}${unsupported ? '; the store directory must support hard links' : '; inspect the filesystem error and rerun'}`,
				{ code: 'STAGE', cause: error },
			)
		} finally {
			// A leftover names this live pid, so a later claim sweeps it after this process ends.
			attempt(() => rmSync(temporary, { force: true }))
		}
	}

	#acquire(temporary: string, deadline: number): void {
		const opened = attempt(() =>
			this.#options.ownership?.link === undefined
				? linkSync(temporary, this.#lock)
				: this.#options.ownership.link(temporary, this.#lock),
		)
		if (opened.success) {
			this.#lease = this.id
			return
		}
		if (matchesCaptureTransient(opened.error, this.#options.ownership?.platform)) {
			this.#backoff(deadline, opened.error)
			return this.#acquire(temporary, deadline)
		}
		if (!isCodedError(opened.error) || opened.error.code !== 'EEXIST') throw opened.error
		const marker = attempt(() => this.#read(deadline))
		if (!marker.success) {
			if (isCodedError(marker.error) && marker.error.code === 'ENOENT') {
				this.#backoff(deadline)
				return this.#acquire(temporary, deadline)
			}
			if (isCaptureError(marker.error)) throw marker.error
			throw new CaptureError(
				`Capture ownership marker is unreadable: ${this.#lock}; rerun after inspecting the filesystem error`,
				{
					code: 'STAGE',
					cause: marker.error,
				},
			)
		}
		const owner = attempt(() => this.#owner(marker.value))
		const alive = owner.success ? this.#alive(owner.value.pid) : undefined
		// Confirm the content after the liveness probe, or after a yield for malformed content.
		if (!owner.success) this.#backoff(deadline)
		const confirmed = attempt(() => this.#read(deadline))
		if (!confirmed.success) {
			if (isCodedError(confirmed.error) && confirmed.error.code === 'ENOENT') {
				this.#backoff(deadline)
				return this.#acquire(temporary, deadline)
			}
			if (isCaptureError(confirmed.error)) throw confirmed.error
			throw new CaptureError(
				`Capture ownership marker is unreadable: ${this.#lock}; rerun after inspecting the filesystem error`,
				{ code: 'STAGE', cause: confirmed.error },
			)
		}
		if (confirmed.value !== marker.value) {
			this.#backoff(deadline)
			return this.#acquire(temporary, deadline)
		}
		if (!owner.success) throw owner.error
		this.#refuse(owner.value, alive)
	}

	#alive(pid: number): boolean | undefined {
		return (this.#options.ownership?.alive ?? inspectProcess)(pid)
	}

	#owner(marker: string): CaptureOwnership {
		if (marker === '')
			throw new CaptureError(
				`Capture ownership marker is empty; confirm no capture process or surviving child is running and inspect this file: ${this.#lock}; its holder cannot be established`,
				{ code: 'STAGE' },
			)
		const owner = attempt(() => parseJSON(marker))
		if (
			!owner.success ||
			!isRecord(owner.value) ||
			typeof owner.value.pid !== 'number' ||
			!isSafeInteger(owner.value.pid) ||
			owner.value.pid <= 0 ||
			typeof owner.value.id !== 'string' ||
			owner.value.id === ''
		)
			throw new CaptureError(
				`Capture ownership marker is malformed; expected { pid: positive integer, id: nonempty string }, received ${preview(marker)}; confirm no capture process or surviving child is running and inspect this file: ${this.#lock}`,
				{ code: 'STAGE' },
			)
		return {
			pid: owner.value.pid,
			id: owner.value.id,
		}
	}

	#refuse(holder: CaptureOwnership, alive: boolean | undefined): never {
		if (alive === false)
			throw new CaptureError(
				`Capture ownership process ${String(holder.pid)} is not running; invocation ${preview(holder.id)}. ${this.#survivors(holder)} Confirm no capture process or surviving child is running and re-read ${this.#lock} to confirm it still names pid ${String(holder.pid)} before you delete this file and rerun`,
				{ code: 'STAGE' },
			)
		if (alive === undefined)
			throw new CaptureError(
				`Capture ownership process ${String(holder.pid)} could not be inspected; invocation ${preview(holder.id)}; serialize capture commands. Confirm no capture process or surviving child is running and re-read ${this.#lock} to confirm it still names pid ${String(holder.pid)} before deleting`,
				{ code: 'STAGE' },
			)
		throw new CaptureError(
			`Another runner holds this workspace (process ${preview(holder.pid)}); invocation ${preview(holder.id)}; serialize capture commands. If this pid is not a capture run, confirm no capture process or surviving child is running and re-read ${this.#lock} to confirm it still names pid ${String(holder.pid)} before deleting`,
			{ code: 'STAGE' },
		)
	}

	#survivors(holder: CaptureOwnership): string {
		// Only an id of the shape this class generates names a directory under the runs directory.
		if (!/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/u.test(holder.id))
			return `Invocation ${preview(holder.id)} is not an invocation id; no child record is read.`
		const file = resolve(
			this.#options.root,
			this.#options.requests,
			CAPTURE_RUNS_DIRECTORY,
			holder.id,
			CAPTURE_SURVIVORS_FILE,
		)
		try {
			const record: unknown = parseJSON(
				this.#options.ownership?.read === undefined
					? readFileSync(file, 'utf8')
					: this.#options.ownership.read(file),
			)
			if (
				!isRecord(record) ||
				record.pid !== holder.pid ||
				record.id !== holder.id ||
				typeof record.command !== 'string' ||
				record.command === '' ||
				typeof record.at !== 'string' ||
				!Number.isFinite(Date.parse(record.at)) ||
				!Array.isArray(record.children) ||
				!record.children.every(
					(pid: unknown) => typeof pid === 'number' && isSafeInteger(pid) && pid > 0,
				)
			)
				return `Child record could not be read (EINVAL): ${file}.`
			const omitted = record.children.length - CAPTURE_REFUSAL_LIMIT
			return `Unconfirmed child processes: ${[...record.children.slice(0, CAPTURE_REFUSAL_LIMIT), ...(omitted > 0 ? [`… ${String(omitted)} more`] : [])].join(', ')}; stop them before deleting. Child record: ${file}.`
		} catch (error) {
			const code =
				error instanceof SyntaxError
					? 'EINVAL'
					: error instanceof Error && 'code' in error
						? String(error.code)
						: describeCaptureError(error)
			return code === 'ENOENT'
				? `No child record exists at ${file}.`
				: `Child record could not be read (${code}): ${file}.`
		}
	}
}
