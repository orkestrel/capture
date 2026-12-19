import * as core from '@src/core'
import * as server from '@src/server'
import { randomUUID } from 'node:crypto'
import {
	existsSync,
	linkSync,
	readFileSync,
	mkdirSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { resolve } from 'node:path'
import { attempt, isNumber, isRecord, parseJSON } from '@orkestrel/contract'
import { waitForCondition } from '@orkestrel/test'
import { createScratch, isRunning } from '@orkestrel/test/server'
import { isCaptureError } from '@src/core'
import {
	CAPTURE_DEFAULTS,
	CaptureCLI,
	CaptureInvocation,
	CAPTURE_OWNER_FILE,
	CAPTURE_REFUSAL_LIMIT,
	CAPTURE_SURVIVORS_FILE,
	escapeCapturePattern,
	settleCaptureShutdown,
} from '@src/server'
import { describe, expect, it } from 'vitest'
import { createRequestFixture } from '../../setup.js'
import {
	createCaptureReadFault,
	createCapturePermanentFault,
	createCaptureLinkFault,
	throwCaptureBusy,
	writeCaptureRefusedOutput,
	InvocationFixture,
	readExitedPid,
	startCaptureZombie,
	startSleeper,
	stopFixtureChild,
	FIXTURE_TIMEOUT,
	RUNNER_REQUESTS,
	SUPPORTS_GROUP_SIGNAL,
	withEnvironment,
	runCaptureOwnershipRace,
	leaveCaptureTemporary,
	readCaptureHeld,
	leaveCaptureSurvivor,
	leaveCaptureUnconfirmed,
	CAPTURE_OWNERSHIP_CASES,
	stopCaptureTree,
} from '../../setupServer.js'
const REPORTER = resolve(import.meta.dirname, '../../fixtures/capture/Reporter.ts')
const SLEEPER = resolve(import.meta.dirname, '../../fixtures/capture/Sleeper.ts')
const OUTPUT = resolve(import.meta.dirname, '../../fixtures/capture/Output.ts')

// Each case spawns real Node children, which the default five-second budget leaves thin on a loaded host.
describe('CaptureInvocation', { timeout: FIXTURE_TIMEOUT }, () => {
	// X7
	it('refuses a request path occupied by a file with a CaptureError and a CLI diagnostic', async () => {
		const scratch = createScratch({ prefix: 'x7-requests-file-' })
		const invocation = new CaptureInvocation({
			command: 'journey',
			root: scratch.path,
			requests: CAPTURE_DEFAULTS.requests,
			stdout: () => undefined,
			stderr: () => undefined,
		})
		try {
			scratch.write(CAPTURE_DEFAULTS.requests, 'not a directory\n')
			const result = attempt(() => invocation.prepare())
			const error = result.success ? undefined : result.error
			const message = `Capture request directory is unavailable: ${resolve(scratch.path, CAPTURE_DEFAULTS.requests)}`
			expect
				.soft({
					refused: !result.success,
					capture: isCaptureError(error),
					message: error instanceof Error ? error.message : String(error),
				})
				.toEqual({ refused: true, capture: true, message })
			const stderr: string[] = []
			const code = await new CaptureCLI({
				root: scratch.path,
				stdout: () => undefined,
				stderr: (text) => stderr.push(text),
			}).execute(['journey', 'pages:mail'])
			expect(code).toBe(1)
			expect.soft(stderr.join('')).toContain(message)
			expect(stderr.join('')).not.toMatch(/^E[A-Z]+: /mu)
		} finally {
			await invocation.release()
			scratch.destroy()
		}
	})
	// The process reader reads a zombie through the Linux `/proc` table; without one, a zombie answers the signal probe.
	// C3
	it.skipIf(!existsSync('/proc/self/stat'))(
		'reads an unreaped zombie holder as ended in the claim, holder, and request sweeps',
		async () => {
			const fixture = new InvocationFixture({ core, server })
			const zombie = await startCaptureZombie()
			try {
				const holder = JSON.stringify({ pid: zombie.pid, id: randomUUID() })
				const marker = `${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`
				const request = `${RUNNER_REQUESTS}/${core.CAPTURE_REQUEST_PREFIX}-${String(zombie.pid)}.json`
				const temporary = `${marker}.${String(zombie.pid)}.${randomUUID()}.tmp`
				fixture.scratch.write(request, '{}\n')
				fixture.scratch.write(temporary, 'zombie claim bytes')
				fixture.scratch.write(marker, holder)
				expect(process.kill(zombie.pid, 0)).toBe(true)
				expect(fixture.invocation.holders()).toEqual([])
				expect(() => fixture.invocation.prepare()).toThrow(
					`process ${String(zombie.pid)} is not running`,
				)
				expect(fixture.scratch.has(temporary)).toBe(false)
				expect(fixture.scratch.read(marker)).toBe(holder)
				fixture.scratch.remove(marker)
				fixture.invocation.prepare()
				expect(fixture.scratch.has(request)).toBe(false)
				await fixture.invocation.release()
			} finally {
				await stopFixtureChild(zombie.holder)
				fixture.destroy()
			}
		},
	)
	// C3
	it('keeps a marker, a request, and a claim temporary whose holder the host cannot inspect', async () => {
		const fixture = new InvocationFixture({ core, server })
		const probes: number[] = []
		const invocation = fixture.next({
			ownership: {
				alive: (pid) => {
					probes.push(pid)
					return undefined
				},
			},
		})
		try {
			const dead = await readExitedPid()
			const holder = JSON.stringify({ pid: dead, id: randomUUID() })
			const marker = `${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`
			const request = `${RUNNER_REQUESTS}/${core.CAPTURE_REQUEST_PREFIX}-${String(dead)}.json`
			const temporary = `${marker}.${String(dead)}.${randomUUID()}.tmp`
			fixture.scratch.write(request, '{}\n')
			fixture.scratch.write(temporary, 'unknown claim bytes')
			fixture.scratch.write(marker, holder)
			expect(invocation.holders()).toEqual([{ pid: dead, inspected: false }])
			const refusal = attempt(() => invocation.prepare())
			expect(refusal).toMatchObject({
				success: false,
				error: {
					code: 'STAGE',
					message: expect.stringContaining(
						`Capture ownership process ${String(dead)} could not be inspected`,
					),
				},
			})
			expect(refusal.success ? '' : String(refusal.error)).not.toContain('is not running')
			expect(fixture.scratch.read(temporary)).toBe('unknown claim bytes')
			expect(fixture.scratch.read(marker)).toBe(holder)
			fixture.scratch.remove(marker)
			invocation.prepare()
			expect(fixture.scratch.read(request)).toBe('{}\n')
			expect(probes.every((pid) => pid === dead)).toBe(true)
			await invocation.release()
		} finally {
			fixture.destroy()
		}
	})
	// X7
	it('keeps a held claim when its temporary cannot be removed, and a claim refusal over the same fault', async () => {
		const fixture = new InvocationFixture({ core, server })
		const marker = `${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`
		const held = fixture.next({
			ownership: {
				link: (source, target) => {
					linkSync(source, target)
					rmSync(source)
					mkdirSync(source)
					writeFileSync(resolve(source, 'content'), 'directory prevents nonrecursive removal')
				},
			},
		})
		const refused = fixture.next({
			ownership: {
				write: (file) => {
					mkdirSync(file)
					writeFileSync(resolve(file, 'content'), 'directory prevents nonrecursive removal')
				},
				// Windows retries EACCES as contention until the deadline; the host contract pins it permanent.
				platform: 'linux',
				link: createCapturePermanentFault([], 'EACCES'),
			},
		})
		try {
			expect(() => held.prepare()).not.toThrow()
			expect(parseJSON(fixture.scratch.read(marker) ?? '')).toEqual({
				pid: process.pid,
				id: held.id,
			})
			await held.release()
			expect(fixture.scratch.has(marker)).toBe(false)
			const refusal = attempt(() => refused.prepare())
			expect(refusal).toMatchObject({
				success: false,
				error: {
					code: 'STAGE',
					message: expect.stringContaining('Cannot link capture ownership (EACCES)'),
				},
			})
			expect(fixture.scratch.has(marker)).toBe(false)
		} finally {
			await held.release()
			await refused.release()
			fixture.destroy()
		}
	})
	// X7
	it('names a child record and a retained marker only when release kept them', async () => {
		const fixture = new InvocationFixture({ core, server })
		const confirmation = new AbortController()
		const marker = resolve(fixture.scratch.path, RUNNER_REQUESTS, CAPTURE_OWNER_FILE)
		const invocation = fixture.next({
			terminate: async (child) => (confirmation.signal.aborted ? await child.stop() : false),
			ownership: {
				write: (file, text) => {
					if (file.endsWith(CAPTURE_SURVIVORS_FILE))
						throw Object.assign(new Error('denied record'), { code: 'EACCES' })
					writeFileSync(file, text, { flag: 'wx' })
				},
			},
		})
		invocation.prepare()
		const record = resolve(invocation.directory, CAPTURE_SURVIVORS_FILE)
		const log = resolve(invocation.directory, 'child.log')
		const execution = invocation.spawn([OUTPUT], log, false)
		try {
			await waitForCondition('the unconfirmed child is ready', () =>
				(fixture.scratch.read(log) ?? '').includes('ready'),
			)
			const denied = String(await invocation.release().catch((error: unknown) => error))
			expect(denied).toContain('child termination was not confirmed')
			expect(denied).toContain(`ownership marker retained: ${marker}`)
			expect(denied).not.toContain(record)
			expect(existsSync(record)).toBe(false)
			const foreign = JSON.stringify({ pid: process.pid, id: randomUUID() })
			writeFileSync(marker, foreign)
			const replaced = String(await invocation.release().catch((error: unknown) => error))
			expect(replaced).toContain('child termination was not confirmed')
			expect(replaced).not.toContain(marker)
			expect(replaced).not.toContain(record)
			expect(readFileSync(marker, 'utf8')).toBe(foreign)
		} finally {
			confirmation.abort()
			await invocation.release().catch(() => undefined)
			await Promise.allSettled([execution])
			fixture.destroy()
		}
	})
	// X7
	it('names no child record for a marker id outside the invocation-id shape', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			const dead = await readExitedPid()
			const id = '../escaped'
			const outside = `${RUNNER_REQUESTS}/escaped/${CAPTURE_SURVIVORS_FILE}`
			fixture.scratch.write(
				outside,
				JSON.stringify({
					pid: dead,
					id,
					command: 'journey',
					children: [4242],
					at: new Date(0).toISOString(),
				}),
			)
			fixture.scratch.write(
				`${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`,
				JSON.stringify({ pid: dead, id }),
			)
			const refusal = attempt(() => fixture.invocation.prepare())
			const message = refusal.success ? '' : String(refusal.error)
			expect(message).toContain(`process ${String(dead)} is not running`)
			expect(message).toContain('is not an invocation id; no child record is read')
			expect(message).not.toContain(resolve(fixture.scratch.path, outside))
			expect(message).not.toContain('4242')
		} finally {
			fixture.destroy()
		}
	})
	// X7
	it('caps the child list a dead owner record names at the refusal limit', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			const dead = await readExitedPid()
			const id = randomUUID()
			const children = Array.from(
				{ length: CAPTURE_REFUSAL_LIMIT + 3 },
				(_entry, position) => 7000 + position,
			)
			fixture.scratch.write(
				`${RUNNER_REQUESTS}/runs/${id}/${CAPTURE_SURVIVORS_FILE}`,
				JSON.stringify({
					pid: dead,
					id,
					command: 'journey',
					children,
					at: new Date(0).toISOString(),
				}),
			)
			fixture.scratch.write(
				`${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`,
				JSON.stringify({ pid: dead, id }),
			)
			const refusal = attempt(() => fixture.invocation.prepare())
			const message = refusal.success ? '' : String(refusal.error)
			expect(message).toContain(
				`Unconfirmed child processes: ${children.slice(0, CAPTURE_REFUSAL_LIMIT).join(', ')}, … 3 more; stop them before deleting`,
			)
			expect(message).not.toContain(String(children.at(-1)))
		} finally {
			fixture.destroy()
		}
	})
	// X7
	it('names marker churn at the deadline without a placeholder code', () => {
		const fixture = new InvocationFixture({ core, server })
		const marker = `${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`
		const probes: number[] = []
		const invocation = fixture.next({
			ownership: {
				alive: (pid) => {
					probes.push(pid)
					fixture.scratch.write(
						marker,
						JSON.stringify({ pid, id: `churn-${String(probes.length)}` }),
					)
					return true
				},
			},
		})
		try {
			fixture.scratch.write(marker, JSON.stringify({ pid: process.pid, id: 'churn-0' }))
			const refusal = attempt(() => invocation.prepare())
			const message = refusal.success ? '' : String(refusal.error)
			expect(message).toContain(
				`Capture ownership marker kept changing until the deadline: ${resolve(fixture.scratch.path, marker)}`,
			)
			expect(message).not.toContain('(contention)')
			expect(probes.length).toBeGreaterThan(1)
		} finally {
			fixture.destroy()
		}
	})
	// X7
	it('leaves a directory that carries a dead request file name', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			const dead = await readExitedPid()
			const directory = `${RUNNER_REQUESTS}/${core.CAPTURE_REQUEST_PREFIX}-${String(dead)}.json`
			fixture.scratch.write(`${directory}/content`, 'directory prevents nonrecursive removal')
			expect(() => fixture.invocation.prepare()).not.toThrow()
			expect(fixture.scratch.read(`${directory}/content`)).toBe(
				'directory prevents nonrecursive removal',
			)
			await fixture.invocation.release()
		} finally {
			fixture.destroy()
		}
	})
	// X6
	it('writes a create-only survivor record and keeps the marker byte-identical', async () => {
		const fixture = new InvocationFixture({ core, server })
		const confirmation = new AbortController()
		const invocation = fixture.next({
			terminate: async (child) => (confirmation.signal.aborted ? await child.stop() : false),
		})
		invocation.prepare()
		const marker = resolve(fixture.scratch.path, RUNNER_REQUESTS, CAPTURE_OWNER_FILE)
		const before = readFileSync(marker, 'utf8')
		const record = resolve(invocation.directory, 'survivors.json')
		const logs = ['first', 'second'].map((name) => resolve(invocation.directory, `${name}.log`))
		const executions = logs.map((log) => invocation.spawn([OUTPUT], log, false))
		try {
			await waitForCondition('both survivor children are ready', () =>
				logs.every((log) => (fixture.scratch.read(log) ?? '').includes('ready')),
			)
			const pids = [...fixture.stdout.join('').matchAll(/pid=(\d+)/gu)].map((match) =>
				Number(match[1]),
			)
			const failure: unknown = await invocation.release().catch((error: unknown) => error)
			expect(failure).toMatchObject({ code: 'STAGE' })
			expect.soft(String(failure)).toContain(record)
			expect(String(failure)).toContain(marker)
			for (const pid of pids) expect(String(failure)).toContain(String(pid))
			expect.soft(readFileSync(marker, 'utf8')).toBe(before)
			const bytes = readFileSync(record, 'utf8')
			expect(parseJSON(bytes)).toEqual({
				pid: process.pid,
				id: invocation.id,
				command: 'journey',
				children: pids,
				at: expect.any(String),
			})
			writeFileSync(record, `${bytes}\n`)
			await expect(invocation.release()).rejects.toThrow(record)
			expect(readFileSync(record, 'utf8')).toBe(`${bytes}\n`)
			expect(readFileSync(marker, 'utf8')).toBe(before)
			confirmation.abort()
			await invocation.release()
			await Promise.all(executions)
			expect(readCaptureHeld(fixture.scratch.path, RUNNER_REQUESTS)).toEqual([])
			for (const pid of pids) expect(isRunning(pid)).toBe(false)
		} finally {
			confirmation.abort()
			await invocation.release().catch(() => undefined)
			await Promise.allSettled(executions)
			fixture.destroy()
		}
	})
	// X6
	it.for([
		{
			state: 'present',
			kind: 'file',
			text: (dead: number, id: string) =>
				JSON.stringify({
					pid: dead,
					id,
					command: 'journey',
					children: [process.pid],
					at: new Date().toISOString(),
				}),
			detail: `Unconfirmed child processes: ${String(process.pid)}`,
			suffix: 'Confirm no capture process',
		},
		{
			state: 'absent',
			kind: 'none',
			text: () => '',
			detail: 'No child record exists at',
			suffix: 'Confirm no capture process',
		},
		{
			state: 'unreadable',
			kind: 'dir',
			text: () => '',
			detail: 'Child record could not be read',
			suffix: 'EISDIR',
		},
		{
			state: 'malformed',
			kind: 'file',
			text: () => '{',
			detail: 'Child record could not be read',
			suffix: 'EINVAL',
		},
	])(
		'reports a dead owner with its $state advisory record',
		async ({ kind, text, detail, suffix }) => {
			const fixture = new InvocationFixture({ core, server })
			const dead = await readExitedPid()
			const id = randomUUID()
			const marker = resolve(fixture.scratch.path, RUNNER_REQUESTS, CAPTURE_OWNER_FILE)
			const record = resolve(fixture.scratch.path, RUNNER_REQUESTS, 'runs', id, 'survivors.json')
			const content = JSON.stringify({ pid: dead, id })
			fixture.scratch.write(marker, content)
			for (const _ of kind === 'file' ? [true] : []) fixture.scratch.write(record, text(dead, id))
			for (const _ of kind === 'dir' ? [true] : []) mkdirSync(record, { recursive: true })
			try {
				const result = attempt(() => fixture.invocation.prepare())
				expect(result.success).toBe(false)
				const message = result.success ? '' : String(result.error)
				expect(message).toContain(`process ${String(dead)} is not running`)
				expect.soft(message).toContain(`invocation "${id}"`)
				expect(message).toContain(marker)
				expect(message).toContain(record)
				expect(message).toContain(detail)
				expect(message).toContain(suffix)
				expect(readFileSync(marker, 'utf8')).toBe(content)
			} finally {
				fixture.destroy()
			}
		},
	)
	// X6
	it.each(['ENOENT', 'EACCES', 'EBUSY', 'foreign'])(
		'retains ownership on record write %s and retries only missing directory once',
		async (code) => {
			const fixture = new InvocationFixture({ core, server })
			const confirmation = new AbortController()
			const writes: string[] = []
			const invocation = fixture.next({
				terminate: async (child) => (confirmation.signal.aborted ? await child.stop() : false),
				ownership: {
					write: (file, text) => {
						if (file.endsWith('survivors.json')) {
							writes.push(file)
							throw Object.assign(new Error('record write refused'), { code })
						}
						writeFileSync(file, text, { flag: 'wx' })
					},
				},
			})
			invocation.prepare()
			const marker = resolve(fixture.scratch.path, RUNNER_REQUESTS, CAPTURE_OWNER_FILE)
			const foreign = JSON.stringify({ pid: process.pid, id: 'foreign-record-owner' })
			for (const path of code === 'foreign' ? [marker] : []) writeFileSync(path, foreign)
			const before = readFileSync(marker, 'utf8')
			const record = resolve(invocation.directory, 'survivors.json')
			const log = resolve(invocation.directory, 'refusal.log')
			const execution = invocation.spawn([OUTPUT], log, false)
			try {
				await waitForCondition('the record-fault child is ready', () =>
					(fixture.scratch.read(log) ?? '').includes('ready'),
				)
				const failure: unknown = await invocation.release().catch((error: unknown) => error)
				expect(failure).toMatchObject({
					code: 'STAGE',
					message: expect.stringContaining('child termination was not confirmed'),
				})
				expect(String(failure)).not.toContain(record)
				expect(String(failure).includes(`ownership marker retained: ${marker}`)).toBe(
					code !== 'foreign',
				)
				if (!(failure instanceof Error) || !(failure.cause instanceof AggregateError))
					throw new Error('Missing shutdown cause')
				expect(failure.cause.errors.map(String).join('\n')).toContain(
					code === 'foreign' ? 'termination was not confirmed' : `(${code})`,
				)
				expect(writes).toHaveLength(code === 'foreign' ? 0 : code === 'ENOENT' ? 2 : 1)
				expect(readFileSync(marker, 'utf8')).toBe(before)
			} finally {
				confirmation.abort()
				await invocation.release().catch(() => undefined)
				await execution.catch(() => undefined)
				fixture.destroy()
			}
		},
	)
	// X6
	it('creates a missing run directory for the survivor record', async () => {
		const fixture = new InvocationFixture({ core, server })
		const confirmation = new AbortController()
		const invocation = fixture.next({
			terminate: async (child) => (confirmation.signal.aborted ? await child.stop() : false),
		})
		invocation.prepare()
		const marker = resolve(fixture.scratch.path, RUNNER_REQUESTS, CAPTURE_OWNER_FILE)
		const before = readFileSync(marker, 'utf8')
		const log = resolve(invocation.directory, 'missing.log')
		const execution = invocation.spawn([OUTPUT], log, false)
		try {
			await waitForCondition('the missing-directory child is ready', () =>
				(fixture.scratch.read(log) ?? '').includes('ready'),
			)
			rmSync(invocation.directory, { recursive: true, force: true })
			const record = resolve(invocation.directory, 'survivors.json')
			await expect(invocation.release()).rejects.toThrow(record)
			expect(parseJSON(readFileSync(record, 'utf8'))).toMatchObject({
				id: invocation.id,
				command: 'journey',
			})
			expect(readFileSync(marker, 'utf8')).toBe(before)
		} finally {
			confirmation.abort()
			await invocation.release().catch(() => undefined)
			await execution.catch(() => undefined)
			fixture.destroy()
		}
	})
	// X6
	it.each([false, true])(
		'reads a dead holder record once and a live holder record never, alive=%s',
		async (alive) => {
			const fixture = new InvocationFixture({ core, server })
			const reads: string[] = []
			const id = randomUUID()
			const marker = resolve(fixture.scratch.path, RUNNER_REQUESTS, CAPTURE_OWNER_FILE)
			const record = resolve(fixture.scratch.path, RUNNER_REQUESTS, 'runs', id, 'survivors.json')
			const invocation = fixture.next({
				ownership: {
					alive: () => alive,
					read: (file) => {
						reads.push(file)
						if (file === record) throw Object.assign(new Error('record busy'), { code: 'EBUSY' })
						return readFileSync(file, 'utf8')
					},
				},
			})
			try {
				fixture.scratch.write(
					marker,
					JSON.stringify({
						pid: process.pid,
						id,
						children: 'ignored extra member',
					}),
				)
				const refusal = attempt(() => invocation.prepare())
				expect(refusal.success).toBe(false)
				const message = refusal.success ? '' : String(refusal.error)
				expect(message).toContain(
					alive ? 'Another runner holds' : 'Child record could not be read (EBUSY)',
				)
				expect(reads).toEqual(alive ? [marker, marker] : [marker, marker, record])
			} finally {
				fixture.destroy()
			}
		},
	)
	// X6
	it('ignores a dead temporary removal failure and preserves a live temporary', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			const dead = await readExitedPid()
			const blocked = resolve(
				fixture.scratch.path,
				RUNNER_REQUESTS,
				`${CAPTURE_OWNER_FILE}.${String(dead)}.blocked.tmp`,
			)
			mkdirSync(blocked, { recursive: true })
			writeFileSync(resolve(blocked, 'content'), 'directory prevents nonrecursive removal')
			const live = resolve(
				fixture.scratch.path,
				RUNNER_REQUESTS,
				`${CAPTURE_OWNER_FILE}.${String(process.pid)}.live.tmp`,
			)
			writeFileSync(live, 'live claim bytes')
			expect(() => fixture.invocation.prepare()).not.toThrow()
			expect(readFileSync(live, 'utf8')).toBe('live claim bytes')
			expect(readFileSync(resolve(blocked, 'content'), 'utf8')).toBe(
				'directory prevents nonrecursive removal',
			)
			await fixture.invocation.release()
		} finally {
			fixture.destroy()
		}
	})
	// X6
	it('checks the id after a failed removal and leaves a foreign marker untouched', async () => {
		const fixture = new InvocationFixture({ core, server })
		const removals: string[] = []
		const foreign = JSON.stringify({ pid: process.pid, id: 'foreign-after-remove' })
		const invocation = fixture.next({
			ownership: {
				remove: (file) => {
					removals.push(file)
					writeFileSync(file, foreign)
					throw Object.assign(new Error('busy removal'), { code: 'EBUSY' })
				},
			},
		})
		try {
			invocation.prepare()
			await invocation.release()
			expect(removals).toHaveLength(1)
			expect(fixture.scratch.read(`${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`)).toBe(foreign)
		} finally {
			fixture.destroy()
		}
	})
	// X6
	it('retains the marker after removal exhaustion and reports the code without deletion advice', async () => {
		const fixture = new InvocationFixture({ core, server })
		const inactive = new AbortController()
		const invocation = fixture.next({
			ownership: {
				remove: (file) => {
					if (!inactive.signal.aborted)
						throw Object.assign(new Error('busy removal'), { code: 'EBUSY' })
					rmSync(file, { force: true })
				},
			},
		})
		try {
			invocation.prepare()
			const marker = resolve(fixture.scratch.path, RUNNER_REQUESTS, CAPTURE_OWNER_FILE)
			const before = readFileSync(marker, 'utf8')
			const failure: unknown = await invocation.release().catch((error: unknown) => error)
			if (!(failure instanceof Error) || !(failure.cause instanceof AggregateError))
				throw new Error('Missing shutdown cause')
			const message = failure.cause.errors.map(String).join('\n')
			expect(message).toContain('temporarily unavailable (EBUSY)')
			expect(message).not.toContain('delet')
			expect(readFileSync(marker, 'utf8')).toBe(before)
		} finally {
			inactive.abort()
			await invocation.release()
			fixture.destroy()
		}
	})
	// X6
	it('labels a permanent error on the liveness re-read as unreadable', () => {
		const fixture = new InvocationFixture({ core, server })
		const probed = new AbortController()
		const invocation = fixture.next({
			ownership: {
				alive: () => {
					probed.abort()
					return false
				},
				read: (file) => {
					if (probed.signal.aborted) throw Object.assign(new Error('read fault'), { code: 'EIO' })
					return readFileSync(file, 'utf8')
				},
			},
		})
		try {
			fixture.scratch.write(
				`${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`,
				JSON.stringify({ pid: process.pid, id: 'probe-error' }),
			)
			const refusal = attempt(() => invocation.prepare())
			expect(refusal).toMatchObject({
				success: false,
				error: { message: expect.stringContaining('marker is unreadable'), cause: { code: 'EIO' } },
			})
			expect(refusal.success ? '' : String(refusal.error)).not.toContain('delet')
		} finally {
			fixture.destroy()
		}
	})
	// H1x
	it.each(['linux', 'win32'] as const)(
		'classifies read and remove errors on %s',
		async (platform) => {
			for (const operation of ['read', 'remove'] as const) {
				for (const code of ['EPERM', 'EACCES', 'EBUSY', 'EMFILE']) {
					const fixture = new InvocationFixture({ core, server })
					const calls: string[] = []
					const inactive = new AbortController()
					const invocation = fixture.next({
						ownership: {
							platform,
							[operation]: createCaptureReadFault(operation, code, calls, inactive.signal),
						},
					})
					try {
						invocation.prepare()
						const result = await invocation.release().then(
							() => true,
							() => false,
						)
						const transient = platform === 'win32' || ['EBUSY', 'EMFILE'].includes(code)
						expect(result).toBe(transient)
						expect(calls).toHaveLength(transient ? (operation === 'read' ? 3 : 2) : 1)
					} finally {
						inactive.abort()
						await invocation.release()
						fixture.destroy()
					}
				}
			}
		},
	)
	// H1x
	it.each(CAPTURE_OWNERSHIP_CASES)(
		'classifies link $code on $platform',
		async ({ platform, code }) => {
			const fixture = new InvocationFixture({ core, server })
			const calls: string[] = []
			const invocation = fixture.next({
				ownership: {
					platform,
					link: (source, target) => {
						calls.push(code)
						if (calls.length === 1) throw Object.assign(new Error(code), { code })
						linkSync(source, target)
					},
				},
			})
			try {
				const result = attempt(() => invocation.prepare())
				const transient = platform === 'win32' || ['EBUSY', 'EMFILE'].includes(code)
				expect(result.success).toBe(transient)
				expect(calls).toEqual(transient ? [code, code] : [code])
			} finally {
				await invocation.release()
				fixture.destroy()
			}
		},
	)
	// X6
	it('consumes Survivor composition production release after the real owner exits', async () => {
		const fixture = new InvocationFixture({ core, server })
		const owner = await leaveCaptureUnconfirmed(fixture.scratch.path, RUNNER_REQUESTS)
		try {
			expect(owner.published).toBe(true)
			expect(isRunning(owner.owner)).toBe(false)
			// Windows ends the supervised child when its owner's job closes, a moment after the owner's own exit.
			for (const _ of process.platform === 'win32' ? [true] : [])
				await waitForCondition(
					'the supervised child exits with its owner',
					() => !isRunning(owner.pid),
					{ budget: 20_000 },
				)
			const marker = fixture.scratch.read(`${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`)
			expect(parseJSON(marker ?? '')).toEqual({
				pid: owner.owner,
				id: expect.any(String),
			})
			const status: unknown = parseJSON(fixture.scratch.read('survivor-status.json') ?? '')
			if (!isRecord(status) || typeof status.record !== 'string')
				throw new Error('Missing survivor receipt')
			expect(marker).toBe(status.before)
			expect(String(status.error)).toContain(status.record)
			expect(String(status.error)).toContain(
				resolve(fixture.scratch.path, RUNNER_REQUESTS, CAPTURE_OWNER_FILE),
			)
			expect(parseJSON(readFileSync(status.record, 'utf8'))).toMatchObject({
				pid: owner.owner,
				children: [owner.pid],
			})
			const refusal = attempt(() => fixture.invocation.prepare())
			expect(refusal).toMatchObject({
				success: false,
				error: expect.objectContaining({
					message: expect.stringContaining(`process ${String(owner.owner)} is not running`),
				}),
			})
			const message = refusal.success ? '' : String(refusal.error)
			expect(message).toContain(`Unconfirmed child processes: ${String(owner.pid)}`)
			expect(message).toContain(status.record)
			expect(message).toContain('Confirm no capture process or surviving child is running')
			expect(message).not.toMatch(/\b(?:live|running|surviving) child processes?: \d/iu)
			expect(fixture.scratch.read(`${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`)).toBe(marker)
		} finally {
			await stopCaptureTree(owner.pid)
			fixture.destroy()
		}
	})
	// H1w
	it.each(['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EXDEV'])(
		'refuses unsupported POSIX link %s immediately',
		async (code) => {
			const fixture = new InvocationFixture({ core, server })
			const calls: string[] = []
			const invocation = fixture.next({
				ownership: {
					platform: 'linux',
					link: () => {
						calls.push(code)
						throw Object.assign(new Error(code), { code })
					},
				},
			})
			try {
				expect(() => invocation.prepare()).toThrow(/link.*must support hard links/u)
				expect(calls).toEqual([code])
				await invocation.release()
				expect(readCaptureHeld(fixture.scratch.path, RUNNER_REQUESTS)).toEqual([])
			} finally {
				fixture.destroy()
			}
		},
	)
	// H1w
	it.each(['write', 'link'] as const)(
		'names %s and its permanent failure code without hard-link advice',
		async (operation) => {
			for (const code of ['ENOSPC', 'EACCES']) {
				const fixture = new InvocationFixture({ core, server })
				const calls: string[] = []
				const invocation = fixture.next({
					ownership: {
						platform: 'linux',
						[operation]: createCapturePermanentFault(calls, code),
					},
				})
				try {
					const result = attempt(() => invocation.prepare())
					expect(result).toMatchObject({
						success: false,
						error: expect.objectContaining({
							code: 'STAGE',
							message: expect.stringContaining(`${operation} capture ownership`),
						}),
					})
					const message = result.success ? '' : String(result.error)
					expect(message).toContain(code)
					expect(message).not.toContain('hard links')
					expect(calls).toEqual([code])
					await invocation.release()
					expect(readCaptureHeld(fixture.scratch.path, RUNNER_REQUESTS)).toEqual([])
				} finally {
					fixture.destroy()
				}
			}
		},
	)
	// H1v
	it('retries a changed marker after the liveness probe and preserves its new holder', async () => {
		const fixture = new InvocationFixture({ core, server })
		const probes: number[] = []
		const marker = `${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`
		const replacement = JSON.stringify({ pid: process.pid, id: 'replacement-after-probe' })
		const invocation = fixture.next({
			ownership: {
				alive: (pid) => {
					probes.push(pid)
					fixture.scratch.write(marker, replacement)
					return probes.length > 1
				},
			},
		})
		try {
			fixture.scratch.write(marker, JSON.stringify({ pid: process.pid, id: 'departed' }))
			expect(() => invocation.prepare()).toThrow('Another runner holds')
			expect(probes).toHaveLength(2)
			expect(fixture.scratch.read(marker)).toBe(replacement)
			rmSync(resolve(fixture.scratch.path, marker))
			expect(readCaptureHeld(fixture.scratch.path, RUNNER_REQUESTS)).toEqual([])
		} finally {
			fixture.destroy()
		}
	})
	// X6
	it('names a real surviving child via DetachedSurvivor after its owner process exits', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			const survivor = await leaveCaptureSurvivor(fixture.scratch.path, RUNNER_REQUESTS)
			try {
				expect(isRunning(survivor.owner)).toBe(false)
				expect(isRunning(survivor.pid)).toBe(true)
				const marker = fixture.scratch.read(`${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`)
				const holder: unknown = parseJSON(marker ?? '')
				if (!isRecord(holder) || typeof holder.id !== 'string')
					throw new Error('Missing detached owner')
				const record = resolve(
					fixture.scratch.path,
					RUNNER_REQUESTS,
					'runs',
					holder.id,
					'survivors.json',
				)
				expect(() => fixture.invocation.prepare()).toThrow(
					`process ${String(survivor.owner)} is not running`,
				)
				expect(() => fixture.invocation.prepare()).toThrow(
					`Unconfirmed child processes: ${String(survivor.pid)}; stop them before deleting`,
				)
				expect(() => fixture.invocation.prepare()).toThrow(record)
				expect(() => fixture.invocation.prepare()).toThrow(holder.id)
				expect(isRunning(survivor.pid)).toBe(true)
				expect(fixture.scratch.read(`${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`)).toBe(marker)
				expect(
					fixture.scratch
						.names(RUNNER_REQUESTS)
						.filter((name) => name.startsWith(`${CAPTURE_OWNER_FILE}.`)),
				).toEqual([])
			} finally {
				await stopCaptureTree(survivor.pid)
				await waitForCondition('the survivor has exited', () => !isRunning(survivor.pid))
			}
		} finally {
			fixture.destroy()
		}
	})
	// H1v
	it('records unconfirmed children and retries their stop on a later release', async () => {
		const fixture = new InvocationFixture({ core, server })
		const calls: number[] = []
		const invocation = fixture.next({
			terminate: async (child) => {
				calls.push(child.pid ?? 0)
				return calls.length === 1 ? false : await child.stop()
			},
		})
		invocation.prepare()
		const log = resolve(invocation.directory, 'retry.log')
		const execution = invocation.spawn([OUTPUT], log, false)
		try {
			await waitForCondition('the retry child is ready', () =>
				(fixture.scratch.read(log) ?? '').includes('ready'),
			)
			const pid = Number(/pid=(\d+)/u.exec(fixture.stdout.join(''))?.[1])
			await expect(invocation.release()).rejects.toThrow(`process ${String(pid)}`)
			expect(
				parseJSON(fixture.scratch.read(`${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`) ?? ''),
			).toEqual({ pid: process.pid, id: invocation.id })
			expect(
				parseJSON(readFileSync(resolve(invocation.directory, 'survivors.json'), 'utf8')),
			).toMatchObject({ id: invocation.id, children: [pid] })
			await expect(invocation.release()).resolves.toBeUndefined()
			await execution
			expect(isRunning(pid)).toBe(false)
			expect(calls.length).toBeGreaterThan(1)
			expect(readCaptureHeld(fixture.scratch.path, RUNNER_REQUESTS)).toEqual([])
		} finally {
			await invocation.release().catch(() => undefined)
			await execution.catch(() => undefined)
			fixture.destroy()
		}
	})
	// H1v
	it.each(['EPERM', 'EACCES', 'EBUSY', 'EMFILE'])(
		'retries transient %s on link and marker read',
		async (code) => {
			const fixture = new InvocationFixture({ core, server })
			try {
				for (const operation of ['link', 'read'] as const) {
					const calls: string[] = []
					const invocation = fixture.next({
						ownership: {
							platform: 'win32',
							[operation]: createCaptureLinkFault(operation, code, calls),
						},
					})
					for (const _ of operation === 'read' ? [true] : []) fixture.invocation.prepare()
					const start = performance.now()
					const result = attempt(() => invocation.prepare())
					expect(result.success).toBe(operation === 'link')
					expect(
						result.success
							? ''
							: result.error instanceof Error
								? result.error.message
								: String(result.error),
					).toContain(operation === 'link' ? '' : 'Another runner holds')
					expect(calls.length).toBeGreaterThanOrEqual(2)
					expect(performance.now() - start).toBeGreaterThanOrEqual(5)
					await invocation.release()
					await fixture.invocation.release()
					expect(readCaptureHeld(fixture.scratch.path, RUNNER_REQUESTS)).toEqual([])
				}
			} finally {
				fixture.destroy()
			}
		},
	)
	// H1v
	it.each(['link', 'read'] as const)(
		'bounds persistent transient errors on %s without deletion advice',
		async (operation) => {
			const fixture = new InvocationFixture({ core, server })
			const invocation = fixture.next({
				ownership: {
					[operation]: throwCaptureBusy,
				},
			})
			try {
				for (const _ of operation === 'read' ? [true] : []) fixture.invocation.prepare()
				const start = performance.now()
				expect(() => invocation.prepare()).toThrow(/temporarily unavailable.*EBUSY.*rerun/u)
				expect(performance.now() - start).toBeGreaterThanOrEqual(900)
				expect(performance.now() - start).toBeLessThan(3000)
				await fixture.invocation.release()
				expect(readCaptureHeld(fixture.scratch.path, RUNNER_REQUESTS)).toEqual([])
			} finally {
				fixture.destroy()
			}
		},
	)
	// H1v
	it.each(['EPERM', 'EBUSY'])('retries %s while removing its own marker', async (code) => {
		const fixture = new InvocationFixture({ core, server })
		const calls: string[] = []
		const invocation = fixture.next({
			ownership: {
				platform: 'win32',
				remove: (file) => {
					calls.push(file)
					if (calls.length === 1) throw Object.assign(new Error(code), { code })
					rmSync(file, { force: true })
				},
			},
		})
		try {
			invocation.prepare()
			await expect(invocation.release()).resolves.toBeUndefined()
			expect(calls).toHaveLength(2)
			expect(readCaptureHeld(fixture.scratch.path, RUNNER_REQUESTS)).toEqual([])
		} finally {
			fixture.destroy()
		}
	})
	// H1v
	it('retries when the marker vanishes during the liveness probe', async () => {
		const fixture = new InvocationFixture({ core, server })
		const invocation = fixture.next({
			ownership: {
				alive: () => {
					rmSync(resolve(fixture.scratch.path, RUNNER_REQUESTS, CAPTURE_OWNER_FILE))
					return false
				},
			},
		})
		try {
			fixture.scratch.write(
				`${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`,
				JSON.stringify({ pid: process.pid, id: 'departed' }),
			)
			expect(() => invocation.prepare()).not.toThrow()
			await invocation.release()
			expect(readCaptureHeld(fixture.scratch.path, RUNNER_REQUESTS)).toEqual([])
		} finally {
			fixture.destroy()
		}
	})
	// H1v
	it('confirms malformed content twice before refusing without deletion advice', async () => {
		const fixture = new InvocationFixture({ core, server })
		const reads: string[] = []
		const invocation = fixture.next({
			ownership: {
				read: (file) => {
					reads.push(file)
					return readFileSync(file, 'utf8')
				},
			},
		})
		try {
			fixture.scratch.write(`${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`, '')
			expect(() => invocation.prepare()).toThrow(/empty.*confirm no capture process/u)
			expect(reads).toHaveLength(2)
			rmSync(resolve(fixture.scratch.path, RUNNER_REQUESTS, CAPTURE_OWNER_FILE))
			expect(readCaptureHeld(fixture.scratch.path, RUNNER_REQUESTS)).toEqual([])
		} finally {
			fixture.destroy()
		}
	})
	// H1t
	it('retains ownership and reports the child pid when real termination is unconfirmed', async () => {
		const fixture = new InvocationFixture({ core, server })
		const dead = await readExitedPid()
		const invocation = fixture.next({ terminate: () => stopCaptureTree(dead) })
		invocation.prepare()
		const log = resolve(invocation.directory, 'unconfirmed.log')
		const running = invocation.spawn([OUTPUT], log, false)
		try {
			await waitForCondition('the unconfirmed child is ready', () =>
				(fixture.scratch.read(log) ?? '').includes('ready'),
			)
			const pid = Number(/pid=(\d+)/u.exec(fixture.stdout.join(''))?.[1])
			await expect(invocation.release()).rejects.toThrow(`process ${String(pid)}`)
			expect(isRunning(pid)).toBe(true)
			expect(fixture.scratch.read(`${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`)).toContain(
				invocation.id,
			)
			expect(() => fixture.invocation.prepare()).toThrow('Another runner holds')
		} finally {
			const pid = Number(/pid=(\d+)/u.exec(fixture.stdout.join(''))?.[1])
			await stopCaptureTree(pid)
			await running.catch(() => undefined)
			await invocation.release().catch(() => undefined)
			fixture.destroy()
		}
	})
	// H1t
	it('keeps at most one active owner while winners exit during repeated process races', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			for (const round of Array.from({ length: 6 }, (_, index) => index)) {
				const outcomes = await runCaptureOwnershipRace(fixture.scratch.path, RUNNER_REQUESTS)
				expect({ round, outcomes }).toMatchObject({
					outcomes: expect.arrayContaining(['released']),
				})
				expect({ round, invalid: outcomes.filter((outcome) => outcome !== 'released') }).toEqual({
					round,
					invalid: [],
				})
			}
		} finally {
			fixture.destroy()
		}
	})
	// H1s
	it('leaves a replacement owner marker intact on release', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			fixture.invocation.prepare()
			const replacement = JSON.stringify({ pid: process.pid, id: 'replacement-owner' })
			fixture.scratch.write(`${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`, replacement)
			await fixture.invocation.release()
			expect(fixture.scratch.read(`${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`)).toBe(replacement)
		} finally {
			fixture.destroy()
		}
	})
	// H1t
	it('cleans a dead process temporary claim without removing a marker', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			const dead = await leaveCaptureTemporary(fixture.scratch.path, RUNNER_REQUESTS)
			const temporary = `${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}.${String(dead)}.crashed.tmp`
			const live = `${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}.${String(process.pid)}.pending.tmp`
			expect(fixture.scratch.has(temporary)).toBe(true)
			expect(isRunning(dead)).toBe(false)
			fixture.scratch.write(live, JSON.stringify({ pid: process.pid, id: 'pending-owner' }))
			fixture.invocation.prepare()
			expect(fixture.scratch.has(temporary)).toBe(false)
			expect(fixture.scratch.has(live)).toBe(true)
			expect(
				parseJSON(fixture.scratch.read(`${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`) ?? ''),
			).toMatchObject({ id: fixture.invocation.id })
		} finally {
			await fixture.invocation.release()
			fixture.destroy()
		}
	})
	// H1t
	it('refuses dead and live owners with their recovery instructions and preserves the marker', async () => {
		const fixture = new InvocationFixture({ core, server })
		const live = await startSleeper()
		try {
			const dead = await readExitedPid()
			const marker = `${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`
			fixture.scratch.write(marker, JSON.stringify({ pid: live.pid, id: 'live-holder' }))
			expect(() => fixture.invocation.prepare()).toThrow(`process ${String(live.pid)}`)
			expect(() => fixture.invocation.prepare()).toThrow('If this pid is not a capture run')
			const content = JSON.stringify({ pid: dead, id: 'dead-holder' })
			fixture.scratch.write(marker, content)
			expect(() => fixture.invocation.prepare()).toThrow(`process ${String(dead)} is not running`)
			expect(() => fixture.invocation.prepare()).toThrow(
				`re-read ${resolve(fixture.scratch.path, marker)} to confirm it still names pid ${String(dead)} before you delete`,
			)
			expect(fixture.scratch.read(marker)).toBe(content)
		} finally {
			await stopFixtureChild(live)
			await fixture.invocation.release()
			fixture.destroy()
		}
	})
	// H1r
	it('distinguishes empty, unreadable, and absent ownership paths', async () => {
		const fixture = new InvocationFixture({ core, server })
		const marker = `${RUNNER_REQUESTS}/${CAPTURE_OWNER_FILE}`
		try {
			expect(() => fixture.invocation.publish(createRequestFixture())).toThrow(
				'Capture request directory is unavailable',
			)
			fixture.scratch.write(marker, '')
			expect(() => fixture.invocation.prepare()).toThrow('Capture ownership marker is empty')
			expect(() => fixture.invocation.prepare()).toThrow(
				`confirm no capture process or surviving child is running and inspect this file: ${resolve(fixture.scratch.path, marker)}`,
			)
			fixture.scratch.write(marker, 'not json')
			expect(() => fixture.invocation.prepare()).toThrow('Capture ownership marker is malformed')
			rmSync(resolve(fixture.scratch.path, marker))
			mkdirSync(resolve(fixture.scratch.path, marker))
			expect(() => fixture.invocation.prepare()).toThrow('Capture ownership marker is unreadable')
		} finally {
			await fixture.invocation.release()
			fixture.destroy()
		}
	})
	// H1r
	it('preserves the shutdown failure when the ownership marker cannot be removed', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			fixture.invocation.prepare()
			fixture.invocation.attach()
			mkdirSync(fixture.invocation.request)
			const marker = resolve(fixture.scratch.path, RUNNER_REQUESTS, CAPTURE_OWNER_FILE)
			rmSync(marker)
			mkdirSync(marker)
			const failure: unknown = await fixture.invocation.release().catch((error: unknown) => error)
			expect(failure).toMatchObject({
				code: 'STAGE',
				message: 'Capture shutdown failed',
				cause: expect.any(AggregateError),
			})
			if (!(failure instanceof Error) || !(failure.cause instanceof AggregateError))
				throw new Error('Missing aggregate shutdown cause')
			expect(failure.cause.errors).toMatchObject([
				{ code: 'STAGE', message: 'Capture request removal failed' },
				{ code: 'EISDIR' },
			])
		} finally {
			await fixture.invocation.release().catch(() => undefined)
			fixture.destroy()
		}
	})
	// H1r
	it('removes the request before beginning even a synchronously refused termination', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			fixture.invocation.prepare()
			fixture.invocation.publish(createRequestFixture())
			const failures = await settleCaptureShutdown(
				() => fixture.invocation.retract(),
				[
					() => {
						expect(fixture.scratch.has(fixture.invocation.request)).toBe(false)
						throw new Error('termination refused synchronously')
					},
				],
			)
			expect(failures).toMatchObject([{ message: 'termination refused synchronously' }])
		} finally {
			await fixture.invocation.release()
			fixture.destroy()
		}
	})
	it('keeps ownership until release has ended a live child', async () => {
		const fixture = new InvocationFixture({ core, server })
		const other = fixture.next()
		fixture.invocation.prepare()
		fixture.invocation.attach()
		const log = resolve(fixture.invocation.directory, 'release-live.log')
		const running = fixture.invocation.spawn([OUTPUT], log, false)
		try {
			await waitForCondition('the release child is ready', () =>
				(fixture.scratch.read(log) ?? '').includes('ready'),
			)
			const pid = Number(/pid=(\d+)/u.exec(fixture.stdout.join(''))?.[1])
			await fixture.invocation.release()
			expect(isRunning(pid)).toBe(false)
			other.prepare()
			const outcome = await running
			expect(outcome.code !== 0 || outcome.signal !== null).toBe(true)
		} finally {
			const pid = Number(/pid=(\d+)/u.exec(fixture.stdout.join(''))?.[1])
			await stopCaptureTree(pid)
			await running
			await other.release()
			await fixture.invocation.release()
			fixture.destroy()
		}
	})
	it('settles real child failures and removal failures independently', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			fixture.invocation.prepare()
			mkdirSync(fixture.invocation.request)
			fixture.scratch.write(`${fixture.invocation.request}.tmp`, 'pending')
			const termination = fixture.invocation
				.spawn([REPORTER, '3'], resolve(fixture.invocation.directory, 'termination.log'), false)
				.then((outcome) => {
					if (outcome.code !== 0)
						throw new Error(`Termination command exited ${String(outcome.code)}`)
					return true
				})
			const failures = await settleCaptureShutdown(
				() => fixture.invocation.retract(),
				[() => termination],
			)
			expect(failures).toHaveLength(2)
			expect(fixture.scratch.has(`${fixture.invocation.request}.tmp`)).toBe(false)
			expect(failures[1]).toMatchObject({ message: 'Termination command exited 3' })
			const dead = await readExitedPid()
			expect(
				await settleCaptureShutdown(() => undefined, [() => stopCaptureTree(dead)]),
			).toMatchObject([{ code: 'STAGE', message: 'Capture child termination was not confirmed' }])
		} finally {
			await fixture.invocation.release().catch(() => undefined)
			fixture.destroy()
		}
	})
	it('refuses overlapping ownership and preserves the named holder request', async () => {
		const fixture = new InvocationFixture({ core, server })
		const other = fixture.next()
		try {
			fixture.invocation.prepare()
			fixture.invocation.publish(createRequestFixture({ pid: process.pid }))
			const before = fixture.scratch.read(fixture.invocation.request)
			expect(() => other.prepare()).toThrow(`process ${String(process.pid)}`)
			expect(() => other.publish(createRequestFixture({ pid: process.pid }))).toThrow(
				fixture.invocation.id,
			)
			other.retract()
			expect(fixture.scratch.read(fixture.invocation.request)).toBe(before)
			await fixture.invocation.release()
			other.prepare()
			other.publish(createRequestFixture({ pid: process.pid }))
			expect(fixture.scratch.has(other.request)).toBe(true)
		} finally {
			await other.release()
			await fixture.invocation.release()
			fixture.destroy()
		}
	})

	it('removes listeners and ends a real child when request removal fails during shutdown', async () => {
		const fixture = new InvocationFixture({ core, server })
		const { invocation, scratch } = fixture
		const before = [process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')]
		try {
			invocation.prepare()
			invocation.attach()
			const log = resolve(invocation.directory, 'shutdown.log')
			const running = invocation.spawn([OUTPUT], log, false)
			await waitForCondition('the shutdown child is ready', () =>
				(scratch.read(log) ?? '').includes('ready'),
			)
			mkdirSync(invocation.request)
			expect(() => process.emit('SIGINT')).not.toThrow()
			await expect(invocation.release()).rejects.toMatchObject({ code: 'STAGE' })
			const result = await running
			expect([process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')]).toEqual(before)
			expect(result.pid).toBeDefined()
			if (result.pid === undefined) throw new Error('Missing child pid')
			expect(isRunning(result.pid)).toBe(false)
		} finally {
			await invocation.release().catch(() => undefined)
			fixture.destroy()
		}
	})
	it('passes the complete filtered environment without reintroducing case-folded request aliases', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			const { invocation, stdout, scratch } = fixture
			invocation.prepare()
			const log = resolve(invocation.directory, 'environment.log')
			const outcome = await withEnvironment(
				{ Capture: 'old', capture_requests: 'wrong', CAPTURE_FIXTURE: 'inherited' },
				() => invocation.spawn([OUTPUT, 'environment'], log, true),
			)
			expect(stdout.join('')).toBe(`pid=${String(outcome.pid)}\n`)
			expect(parseJSON(scratch.read(log) ?? '')).toEqual({
				capture: [['CAPTURE', '1']],
				requests: [['CAPTURE_REQUESTS', resolve(scratch.path, RUNNER_REQUESTS)]],
				inherited: 'inherited',
			})
		} finally {
			fixture.destroy()
		}
	})

	it('destroys a launched child when the initial pid writer throws', async () => {
		const fixture = new InvocationFixture({ core, server })
		const invocation = fixture.next({
			stdout: (text) => {
				fixture.stdout.push(text)
				throw new Error('pid writer refused')
			},
		})
		try {
			invocation.prepare()
			await expect(
				invocation.spawn([OUTPUT], resolve(invocation.directory, 'pid.log'), false),
			).rejects.toMatchObject({
				code: 'STAGE',
				cause: expect.objectContaining({ message: 'pid writer refused' }),
			})
			const pid = Number(/pid=(\d+)/u.exec(fixture.stdout.join(''))?.[1])
			expect(Number.isInteger(pid)).toBe(true)
			await waitForCondition('the child with a failed pid writer is gone', () => !isRunning(pid))
		} finally {
			fixture.destroy()
		}
	})
	it('routes child stdout only to the log while keeping stderr live and stdout pure', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			const { invocation, stdout, stderr, scratch } = fixture
			invocation.prepare()
			const log = resolve(invocation.directory, 'bytes.log')
			const outcome = await invocation.spawn([OUTPUT, 'bytes'], log, false)
			expect(outcome.code).toBe(0)
			expect(stdout.join('')).toBe(`pid=${String(outcome.pid)}\n`)
			expect(stderr.join('')).toBe('diagnostic\rno newline')
			const text = scratch.read(log) ?? ''
			for (const stream of ['€\rprogress\rcomplete', 'diagnostic\rno newline'])
				expect(text).toMatch(
					new RegExp([...stream].map(escapeCapturePattern).join('[\\s\\S]*'), 'u'),
				)
			expect(text.length).toBe('€\rprogress\rcomplete'.length + 'diagnostic\rno newline'.length)
			expect(text).not.toContain('\uFFFD')
			expect(text.endsWith('\n')).toBe(false)
		} finally {
			fixture.destroy()
		}
	})

	it('flushes an incomplete final UTF-8 sequence into the log without writing stdout', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			const { invocation, stdout, scratch } = fixture
			invocation.prepare()
			const log = resolve(invocation.directory, 'partial.log')
			const outcome = await invocation.spawn([OUTPUT, 'partial'], log, false)
			expect(stdout.join('')).toBe(`pid=${String(outcome.pid)}\n`)
			expect(scratch.read(log)).toBe('\uFFFD')
		} finally {
			fixture.destroy()
		}
	})

	it('refuses a pre-aborted invocation before launching a child or opening its log', async () => {
		const fixture = new InvocationFixture({ core, server })
		const { invocation, scratch, stdout } = fixture
		try {
			invocation.prepare()
			invocation.attach()
			process.emit('SIGINT')
			const log = resolve(invocation.directory, 'never.log')
			await expect(invocation.spawn([OUTPUT], log, false, 0)).rejects.toMatchObject({
				code: 'STAGE',
				message: 'Runner interrupted',
			})
			expect(invocation.launched(log)).toBe(false)
			expect(scratch.has(log)).toBe(false)
			expect(stdout).toEqual([])
		} finally {
			await invocation.release()
			fixture.destroy()
		}
	})

	it('refuses a stderr writer failure despite session listener isolation while keeping stdout pure after pid', async () => {
		const fixture = new InvocationFixture({ core, server })
		const invocation = fixture.next({
			stderr: writeCaptureRefusedOutput.bind(undefined, fixture),
		})
		try {
			invocation.prepare()
			await expect(
				invocation.spawn([OUTPUT, 'bytes'], resolve(invocation.directory, 'writer.log'), false),
			).rejects.toMatchObject({
				code: 'STAGE',
				message: 'Capture child output could not be recorded',
			})
			const pid = Number(/pid=(\d+)/u.exec(fixture.stdout.join(''))?.[1])
			await waitForCondition('the child with a failed writer is gone', () => !isRunning(pid))
		} finally {
			fixture.destroy()
		}
		const cleanFixture = new InvocationFixture({ core, server })
		const cleanInvocation = cleanFixture.next({
			stdout: writeCaptureRefusedOutput.bind(undefined, cleanFixture),
		})
		try {
			cleanInvocation.prepare()
			const outcome = await cleanInvocation.spawn(
				[OUTPUT, 'bytes'],
				resolve(cleanInvocation.directory, 'pure-stdout.log'),
				false,
			)
			expect(outcome.code).toBe(0)
			expect(cleanFixture.stdout.join('')).toBe(`pid=${String(outcome.pid)}\n`)
		} finally {
			cleanFixture.destroy()
		}
	})

	it('refuses a log append failure on the flushed final sequence', async () => {
		const fixture = new InvocationFixture({ core, server })
		const invocation = fixture.next({
			stdout: (text) => {
				fixture.stdout.push(text)
				if (text.startsWith('pid=')) {
					const log = resolve(invocation.directory, 'tail.log')
					rmSync(log)
					mkdirSync(log)
				}
			},
		})
		try {
			invocation.prepare()
			await expect(
				invocation.spawn([OUTPUT, 'partial'], resolve(invocation.directory, 'tail.log'), false),
			).rejects.toMatchObject({
				code: 'STAGE',
				message: 'Capture child output could not be recorded',
			})
		} finally {
			fixture.destroy()
		}
	})

	it('refuses a log append failure and destroys the child', async () => {
		const fixture = new InvocationFixture({ core, server })
		const invocation = fixture.next({
			stdout: (text) => {
				fixture.stdout.push(text)
				if (text.startsWith('pid=')) {
					const log = resolve(invocation.directory, 'broken.log')
					rmSync(log)
					mkdirSync(log)
				}
			},
		})
		try {
			invocation.prepare()
			await expect(
				invocation.spawn([OUTPUT], resolve(invocation.directory, 'broken.log'), false),
			).rejects.toMatchObject({
				code: 'STAGE',
				message: 'Capture child output could not be recorded',
			})
			const pid = Number(/pid=(\d+)/u.exec(fixture.stdout.join(''))?.[1])
			await waitForCondition('the child with a failed log is gone', () => !isRunning(pid))
		} finally {
			fixture.destroy()
		}
	})

	it('ends a child and its descendant together on interruption', async () => {
		const fixture = new InvocationFixture({ core, server })
		const { invocation, scratch } = fixture
		try {
			invocation.prepare()
			invocation.attach()
			const log = resolve(invocation.directory, 'tree.log')
			const execution = invocation.spawn([OUTPUT, 'tree'], log, false)
			await waitForCondition('the descendant is ready', () =>
				(scratch.read(log) ?? '').includes('descendant='),
			)
			const descendant: unknown = parseJSON(scratch.read('descendant.json') ?? '')
			expect(isNumber(descendant)).toBe(true)
			process.emit('SIGINT')
			const outcome = await execution
			await waitForCondition(
				'the whole tree has exited',
				() =>
					isNumber(descendant) &&
					!isRunning(descendant) &&
					outcome.pid !== undefined &&
					!isRunning(outcome.pid),
			)
		} finally {
			await invocation.release()
			fixture.destroy()
		}
	})

	it('refuses a successful root exit when an inherited pipe cuts observation off', async () => {
		const fixture = new InvocationFixture({ core, server })
		const { invocation, scratch } = fixture
		try {
			invocation.prepare()
			await expect(
				invocation.spawn([OUTPUT, 'orphan'], resolve(invocation.directory, 'orphan.log'), false),
			).rejects.toMatchObject({
				code: 'STAGE',
				message: 'Capture child observation was cut off before its output drained',
			})
		} finally {
			const descendant: unknown = parseJSON(scratch.read('descendant.json') ?? 'null')
			for (const pid of isNumber(descendant) ? [descendant] : []) {
				await stopCaptureTree(pid)
				await waitForCondition('the orphan fixture is gone', () => !isRunning(pid))
			}
			fixture.destroy()
		}
	})

	it('keeps interruption ahead of a still-armed deadline', async () => {
		const fixture = new InvocationFixture({ core, server })
		const { invocation, scratch } = fixture
		try {
			invocation.prepare()
			invocation.attach()
			const log = resolve(invocation.directory, 'interrupt-first.log')
			const execution = invocation.spawn([OUTPUT], log, false, 10_000)
			await waitForCondition('the interrupt-first child is ready', () =>
				(scratch.read(log) ?? '').includes('ready'),
			)
			process.emit('SIGINT')
			const outcome = await execution
			expect(outcome.expired).toBeUndefined()
			expect(invocation.interrupted).toBe(true)
		} finally {
			await invocation.release()
			fixture.destroy()
		}
	})

	// Windows tree termination delivers no SIGTERM callback in which to schedule this interrupt.
	it.runIf(SUPPORTS_GROUP_SIGNAL)(
		'retains deadline expiry when an interrupt arrives during the POSIX grace window',
		async () => {
			const fixture = new InvocationFixture({ core, server })
			const { invocation, scratch } = fixture
			try {
				invocation.prepare()
				invocation.attach()
				const log = resolve(invocation.directory, 'deadline-first.log')
				const execution = invocation.spawn([OUTPUT, 'grace'], log, false, 1_500)
				// The child reports `terminating` only after the 1_500 ms deadline, so the budget exceeds it.
				await waitForCondition(
					'the grace child is terminating',
					() => (scratch.read(log) ?? '').includes('terminating'),
					{ budget: 5_000 },
				)
				process.emit('SIGINT')
				const outcome = await execution
				expect(scratch.read(log) ?? '').toContain('terminating')
				expect(outcome.expired).toBe(true)
				expect(invocation.interrupted).toBe(true)
			} finally {
				await invocation.release()
				fixture.destroy()
			}
		},
	)
	it('names its request by the process id and its report directory by its own identity', () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			const { invocation, scratch } = fixture
			const other = fixture.next()
			expect(invocation.request).toBe(
				resolve(scratch.path, RUNNER_REQUESTS, `selection-${String(process.pid)}.json`),
			)
			expect(invocation.directory).toBe(
				resolve(scratch.path, RUNNER_REQUESTS, 'runs', invocation.id),
			)
			expect(invocation.id).not.toBe(other.id)
			expect(invocation.directory).not.toBe(other.directory)
			expect(invocation.interrupted).toBe(false)
			expect(invocation.signal.aborted).toBe(false)
		} finally {
			fixture.destroy()
		}
	})

	it('publishes the request whole and retracts it with its temporary sibling', () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			const { invocation, scratch } = fixture
			const request = createRequestFixture({ pid: process.pid })
			scratch.ensure(RUNNER_REQUESTS)
			invocation.publish(request)
			expect(parseJSON(scratch.read(invocation.request) ?? '')).toEqual(request)
			expect(scratch.read(invocation.request)?.endsWith('}\n')).toBe(true)
			expect(scratch.has(`${invocation.request}.tmp`)).toBe(false)
			scratch.write(`${invocation.request}.tmp`, 'leftover')
			invocation.retract()
			expect(scratch.has(invocation.request)).toBe(false)
			expect(scratch.has(`${invocation.request}.tmp`)).toBe(false)
			expect(() => invocation.retract()).not.toThrow()
		} finally {
			fixture.destroy()
		}
	})

	it('prunes a request under a dead process id and keeps a live one, an unrelated name, and its own', async () => {
		const fixture = new InvocationFixture({ core, server })
		const live = await startSleeper()
		try {
			const { invocation, scratch } = fixture
			const dead = await readExitedPid()
			const kept = [
				`selection-${String(live.pid)}.json`,
				`selection-${String(live.pid)}.json.tmp`,
				`selection-${String(process.pid)}.json`,
				'selection.json',
				'selection-0.json',
				'selection-abc.json',
				'unrelated.txt',
			]
			const pruned = [`selection-${String(dead)}.json`, `selection-${String(dead)}.json.tmp`]
			for (const name of [...kept, ...pruned])
				scratch.write(`${RUNNER_REQUESTS}/${name}`, `bytes of ${name}`)
			invocation.prepare()
			expect(
				scratch
					.names(RUNNER_REQUESTS)
					.filter((name) => name !== 'runs' && !name.startsWith(CAPTURE_OWNER_FILE))
					.toSorted(),
			).toEqual(kept.toSorted())
			for (const name of kept)
				expect(scratch.read(`${RUNNER_REQUESTS}/${name}`)).toBe(`bytes of ${name}`)
			expect(scratch.has(`${RUNNER_REQUESTS}/runs/${invocation.id}`)).toBe(false)
		} finally {
			await stopFixtureChild(live)
			fixture.destroy()
		}
	})

	it('writes child stdout to the log alone while streaming stderr live and keeping stdout pure', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			const { invocation, scratch, stdout, stderr } = fixture
			invocation.prepare()
			const log = resolve(invocation.directory, 'journey-narrow.log')
			expect(invocation.launched(log)).toBe(false)
			const outcome = await invocation.spawn([REPORTER, '3'], log, false)
			expect(outcome).toEqual({ code: 3, signal: null, pid: expect.any(Number) })
			expect(stdout.join('')).toBe(`pid=${String(outcome.pid)}\n`)
			expect(invocation.launched(log)).toBe(true)
			expect(stderr.join('')).toBe('reporter stderr\n')
			const text = scratch.read(log) ?? ''
			expect(text).toContain('reporter stderr')
			expect(parseJSON(text.replace('reporter stderr\n', ''))).toEqual({
				cwd: realpathSync(scratch.path),
				capture: [],
				requests: resolve(scratch.path, RUNNER_REQUESTS),
			})
		} finally {
			fixture.destroy()
		}
	})

	it.each([
		{ capture: false, expected: [] },
		{ capture: true, expected: [['CAPTURE', '1']] },
	])(
		'folds an inherited capture variable when capture is $capture',
		async ({ capture, expected }) => {
			const fixture = new InvocationFixture({ core, server })
			try {
				const { invocation, scratch, stdout } = fixture
				invocation.prepare()
				const log = resolve(invocation.directory, 'fold.log')
				const outcome = await withEnvironment({ Capture: 'old' }, () =>
					invocation.spawn([REPORTER], log, capture),
				)
				expect(stdout.join('')).toBe(`pid=${String(outcome.pid)}\n`)
				expect(parseJSON((scratch.read(log) ?? '').replace('reporter stderr\n', ''))).toMatchObject(
					{
						capture: expected,
					},
				)
			} finally {
				fixture.destroy()
			}
		},
	)

	it('ends a running child on an interrupt, aborts its signal, and restores the handlers', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			const { invocation, scratch, stdout } = fixture
			invocation.prepare()
			const before = [process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')]
			invocation.attach()
			expect([process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')]).toEqual([
				(before[0] ?? 0) + 1,
				(before[1] ?? 0) + 1,
			])
			const log = resolve(invocation.directory, 'sleep.log')
			const execution = invocation.spawn([SLEEPER], log, false)
			await waitForCondition('the sleeper reports ready', () =>
				(scratch.read(log) ?? '').includes('descendant ready'),
			)
			const pid = Number(/pid=(\d+)/u.exec(stdout.join(''))?.[1])
			expect(isRunning(pid)).toBe(true)
			scratch.write(invocation.request, 'a published request')
			process.emit('SIGINT')
			// A second interrupt reaches the same handler and changes nothing.
			process.emit('SIGINT')
			await invocation.release()
			const outcome = await execution
			await waitForCondition('the sleeper has exited', () => !isRunning(pid))
			expect(outcome.code !== 0 || outcome.signal !== null).toBe(true)
			expect(invocation.interrupted).toBe(true)
			expect(invocation.signal.aborted).toBe(true)
			expect(isCaptureError(invocation.signal.reason)).toBe(true)
			expect(scratch.has(invocation.request)).toBe(false)
			expect([process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')]).toEqual(before)
		} finally {
			fixture.destroy()
		}
	})

	it('ends a child that outlives its deadline and says the deadline ended it, not an interrupt', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			const { invocation, stdout } = fixture
			invocation.prepare()
			const outcome = await invocation.spawn(
				[SLEEPER],
				resolve(invocation.directory, 'late.log'),
				false,
				1_500,
			)
			const pid = Number(/pid=(\d+)/u.exec(stdout.join(''))?.[1])
			expect(outcome).toMatchObject({ pid, expired: true })
			await waitForCondition('the expired child has exited', () => !isRunning(pid))
			expect(invocation.interrupted).toBe(false)
			expect(invocation.signal.aborted).toBe(false)
		} finally {
			fixture.destroy()
		}
	})

	it('releases without an interrupt and leaves no handler behind', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			const { invocation } = fixture
			const before = [process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')]
			invocation.attach()
			await invocation.release()
			expect([process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')]).toEqual(before)
			expect(invocation.interrupted).toBe(false)
		} finally {
			fixture.destroy()
		}
	})

	it('lists every other holder including a request under the same process id', async () => {
		const fixture = new InvocationFixture({ core, server })
		const live = await startSleeper()
		try {
			const { invocation, scratch } = fixture
			scratch.ensure(RUNNER_REQUESTS)
			expect(invocation.holders()).toEqual([])
			const dead = await readExitedPid()
			for (const name of [
				`selection-${String(live.pid)}.json`,
				`selection-${String(live.pid)}.json.tmp`,
				`selection-${String(process.pid)}.json`,
				`selection-${String(dead)}.json`,
				'selection-abc.json',
				'unrelated.txt',
			])
				scratch.write(`${RUNNER_REQUESTS}/${name}`, `bytes of ${name}`)
			const holders = invocation.holders()
			expect(holders.map((holder) => holder.pid).toSorted()).toEqual(
				[live.pid, process.pid].toSorted(),
			)
			expect(holders.map((holder) => holder.inspected)).toEqual([true, true])
			// Listing changes nothing: the dead process's file is pruned by `prepare`, not by this read.
			expect(scratch.has(`${RUNNER_REQUESTS}/selection-${String(dead)}.json`)).toBe(true)
		} finally {
			await stopFixtureChild(live)
			fixture.destroy()
		}
	})

	it('reads a request naming a pid above the process id range as malformed: no holder lists it and the sweep keeps it', async () => {
		const fixture = new InvocationFixture({ core, server })
		try {
			const { invocation, scratch } = fixture
			const request = `${RUNNER_REQUESTS}/selection-4294967296.json`
			scratch.write(request, 'bytes of an out-of-range request')
			expect(invocation.holders()).toEqual([])
			invocation.prepare()
			expect(scratch.read(request)).toBe('bytes of an out-of-range request')
			expect(invocation.holders()).toEqual([])
			await invocation.release()
		} finally {
			fixture.destroy()
		}
	})

	it('deduplicates concurrent stop calls under custom async terminate without false unconfirmed errors', async () => {
		const fixture = new InvocationFixture({ core, server })
		const gate = Promise.withResolvers<boolean>()
		const calls = { terminate: 0 }
		const invocation = fixture.next({
			terminate: async (child) => {
				calls.terminate += 1
				const proceed = await gate.promise
				return proceed ? await child.stop() : false
			},
		})
		invocation.prepare()
		const log = resolve(invocation.directory, 'dedupe.log')
		const execution = invocation.spawn([OUTPUT], log, false)
		try {
			await waitForCondition('dedupe child is ready', () =>
				(fixture.scratch.read(log) ?? '').includes('ready'),
			)
			const firstRelease = invocation.release()
			await waitForCondition('first terminate entered', () => calls.terminate === 1)
			const secondRelease = invocation.release()
			gate.resolve(true)
			await expect(Promise.all([firstRelease, secondRelease])).resolves.toEqual([
				undefined,
				undefined,
			])
			await execution
			expect(calls.terminate).toBe(1)
			expect(readCaptureHeld(fixture.scratch.path, RUNNER_REQUESTS)).toEqual([])
		} finally {
			gate.resolve(true)
			await invocation.release().catch(() => undefined)
			await execution.catch(() => undefined)
			fixture.destroy()
		}
	})

	it('refuses prepare, publish, and spawn while ownership is retained by unconfirmed children', async () => {
		const fixture = new InvocationFixture({ core, server })
		const control = { allowStop: false }
		const invocation = fixture.next({
			terminate: async (child) => (control.allowStop ? await child.stop() : false),
		})
		invocation.prepare()
		const log = resolve(invocation.directory, 'retained-guard.log')
		const execution = invocation.spawn([OUTPUT], log, false)
		try {
			await waitForCondition('retained-guard child is ready', () =>
				(fixture.scratch.read(log) ?? '').includes('ready'),
			)
			await expect(invocation.release()).rejects.toMatchObject({ code: 'STAGE' })
			expect(() => invocation.prepare()).toThrow('retained by unconfirmed child')
			expect(() => invocation.publish(createRequestFixture({ pid: process.pid }))).toThrow(
				'retained by unconfirmed child',
			)
			await expect(invocation.spawn([OUTPUT], log, false)).rejects.toMatchObject({
				code: 'STAGE',
				message: expect.stringContaining('retained by unconfirmed child'),
			})
			control.allowStop = true
			await expect(invocation.release()).resolves.toBeUndefined()
			await execution
		} finally {
			control.allowStop = true
			await invocation.release().catch(() => undefined)
			await execution.catch(() => undefined)
			fixture.destroy()
		}
	})
})
