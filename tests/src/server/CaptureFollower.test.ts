import { parseJSON } from '@orkestrel/contract'
import { waitForCondition, waitForDelay } from '@orkestrel/test'
import { createScratch } from '@orkestrel/test/server'
import { CAPTURE_VERSION } from '@src/core'
import { CAPTURE_DEFAULTS, CaptureFollower, createCaptureFollower } from '@src/server'
import { describe, expect, it } from 'vitest'

describe('CaptureFollower', () => {
	it('constructs through the server factory and refuses an empty workspace', async () => {
		const scratch = createScratch({ prefix: 'follower-empty-' })
		try {
			const follower = createCaptureFollower({
				root: scratch.path,
				requests: CAPTURE_DEFAULTS.requests,
			})
			expect(follower).toBeInstanceOf(CaptureFollower)
			await expect(follower.follow()).rejects.toMatchObject({
				code: 'STAGE',
				message: expect.stringContaining('No stage has written a progress file'),
			})
		} finally {
			scratch.destroy()
		}
	})

	it('tails partial NDJSON lines across stages, surfaces Journal span steps, and settles on holder release', async () => {
		const scratch = createScratch({ prefix: 'follower-multi-' })
		const stdout: string[] = []
		const request = `${CAPTURE_DEFAULTS.requests}/selection-${String(process.pid)}.json`
		const narrowFile = `${CAPTURE_DEFAULTS.requests}/runs/run-1/narrow.progress.jsonl`
		const restFile = `${CAPTURE_DEFAULTS.requests}/runs/run-1/rest.progress.jsonl`
		try {
			scratch.write(
				request,
				JSON.stringify({
					version: CAPTURE_VERSION,
					id: 'run-1',
					stage: 'narrow',
					config: CAPTURE_DEFAULTS.config,
					pid: process.pid,
					command: 'journey',
					selector: 'pages:mail',
					variants: ['light-390'],
					args: [],
				}),
			)
			const ready = JSON.stringify({
				event: 'ready',
				project: 'journey:light-390',
				id: 'case-1',
				name: 'opens inbox',
				time: 5,
				pid: process.pid,
			})
			const splitIndex = Math.floor(ready.length / 2)
			scratch.write(
				narrowFile,
				`${JSON.stringify({ event: 'init', version: 2, wall: 1000, bail: 1, time: 0, pid: process.pid })}\n${ready.slice(0, splitIndex)}`,
			)
			const following = createCaptureFollower({
				root: scratch.path,
				requests: CAPTURE_DEFAULTS.requests,
				stdout: (text) => stdout.push(text),
				interval: 20,
				progress: 'line',
			}).follow()
			await waitForCondition('follow opens stage header', () =>
				stdout.join('').includes(`follow ${narrowFile} (pages:mail: light-390)`),
			)
			expect(stdout.join('')).not.toContain('opens inbox')
			scratch.write(
				narrowFile,
				`${scratch.read(narrowFile) ?? ''}${ready.slice(splitIndex)}\n${JSON.stringify({
					event: 'span',
					category: 'journey',
					label: 'step',
					phase: 'act',
					step: 'click Inbox',
					detail: 'nav',
					duration: 9,
					project: 'journey:light-390',
					id: 'case-1',
					time: 12,
					pid: process.pid,
				})}\n${JSON.stringify({
					event: 'case',
					project: 'journey:light-390',
					module: 'mail.test.ts',
					id: 'case-1',
					name: 'opens inbox',
					state: 'passed',
					duration: 15,
					time: 20,
					pid: process.pid,
				})}\n${JSON.stringify({
					event: 'end',
					reason: 'passed',
					overhead: 1,
					unhandled: [],
					time: 25,
					pid: process.pid,
				})}\n`,
			)
			await waitForCondition('follow surfaces Journal span step', () =>
				stdout.join('').includes('click Inbox -> nav'),
			)
			scratch.write(
				request,
				JSON.stringify({
					version: CAPTURE_VERSION,
					id: 'run-1',
					stage: 'rest',
					config: CAPTURE_DEFAULTS.config,
					pid: process.pid,
					command: 'journey',
					selector: 'pages:mail',
					variants: ['dark-1280'],
					args: [],
				}),
			)
			scratch.write(
				restFile,
				`${JSON.stringify({ event: 'init', version: 2, wall: 2000, bail: 1, time: 0, pid: process.pid })}\n${JSON.stringify(
					{
						event: 'end',
						reason: 'passed',
						overhead: 1,
						unhandled: [],
						time: 30,
						pid: process.pid,
					},
				)}\n`,
			)
			await waitForCondition('follow switches to rest stage', () =>
				stdout.join('').includes(`follow ${restFile} (pages:mail: dark-1280)`),
			)
			scratch.remove(request)
			expect(await following).toBe(0)
			const text = stdout.join('')
			expect(text).toContain('span [journey:light-390 | pages:mail] opens inbox: [act] click Inbox')
			expect(text).not.toContain('\r')
			expect(text).not.toContain('\x1b')
		} finally {
			scratch.destroy()
		}
	})

	it('emits JSON interruption record when the writer exits without end and no holder remains', async () => {
		const scratch = createScratch({ prefix: 'follower-dead-' })
		const stdout: string[] = []
		const file = `${CAPTURE_DEFAULTS.requests}/runs/run-1/selected.progress.jsonl`
		try {
			scratch.write(
				file,
				`${JSON.stringify({ event: 'init', version: 2, wall: 1000, bail: 1, time: 0, pid: 999999 })}\n`,
			)
			const exit = await createCaptureFollower({
				root: scratch.path,
				requests: CAPTURE_DEFAULTS.requests,
				stdout: (text) => stdout.push(text),
				json: true,
				interval: 20,
				alive: () => false,
			}).follow()
			expect(exit).toBe(0)
			const records = stdout
				.join('')
				.trim()
				.split('\n')
				.map((line) => parseJSON(line))
			expect(records).toHaveLength(2)
			expect(records[1]).toEqual({ file, interrupted: true })
		} finally {
			scratch.destroy()
		}
	})

	it('folds the trailing stage span into run spans and keeps the elapsed time at the end line', async () => {
		const scratch = createScratch({ prefix: 'follower-spans-' })
		const stdout: string[] = []
		const file = `${CAPTURE_DEFAULTS.requests}/runs/run-1/selected.progress.jsonl`
		const lines = [
			{ event: 'init', version: 2, wall: 1000, bail: 1, time: 0, pid: process.pid },
			{
				event: 'collected',
				project: 'journey:light-390',
				module: 'mail.test.ts',
				planned: 1,
				errors: [],
				time: 5,
				pid: process.pid,
			},
			{
				event: 'case',
				id: 'case-1',
				project: 'journey:light-390',
				module: 'mail.test.ts',
				name: 'opens inbox',
				state: 'passed',
				duration: 20,
				time: 30,
				pid: process.pid,
			},
			{
				event: 'module',
				project: 'journey:light-390',
				module: 'mail.test.ts',
				state: 'passed',
				duration: 40,
				time: 50,
				pid: process.pid,
			},
			{ event: 'end', reason: 'passed', overhead: 1, unhandled: [], time: 60, pid: process.pid },
			{
				event: 'span',
				category: 'stage',
				label: 'journey:selected',
				phase: 'end',
				duration: 5000,
				detail: 'light-390',
				time: 5000,
				pid: process.pid,
			},
		]
		try {
			scratch.write(file, `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`)
			const exit = await createCaptureFollower({
				root: scratch.path,
				requests: CAPTURE_DEFAULTS.requests,
				stdout: (text) => stdout.push(text),
				json: true,
				interval: 20,
			}).follow()
			expect(exit).toBe(0)
			const records = stdout
				.join('')
				.trim()
				.split('\n')
				.map((line) => parseJSON(line))
			expect(records).toHaveLength(6)
			expect(records[4]).toMatchObject({
				event: { event: 'end' },
				run: {
					state: 'passed',
					elapsed: 60,
					rate: 1200,
					spans: [
						{ scope: 'project', name: 'journey:light-390', duration: 40 },
						{ scope: 'module', name: 'mail.test.ts', duration: 40 },
						{ scope: 'case', name: 'opens inbox', duration: 20 },
					],
				},
			})
			expect(records[5]).toMatchObject({
				event: { event: 'span', category: 'stage' },
				run: {
					state: 'passed',
					elapsed: 60,
					rate: 1200,
					spans: [
						{ scope: 'stage', name: 'journey:selected (light-390)', duration: 5000 },
						{ scope: 'project', name: 'journey:light-390', duration: 40 },
						{ scope: 'module', name: 'mail.test.ts', duration: 40 },
						{ scope: 'case', name: 'opens inbox', duration: 20 },
					],
				},
			})
		} finally {
			scratch.destroy()
		}
	})

	it('keeps live rate and remaining on Vitest event time when a failed stage span arrives without an end line', async () => {
		const scratch = createScratch({ prefix: 'follower-failed-span-' })
		const stdout: string[] = []
		const file = `${CAPTURE_DEFAULTS.requests}/runs/run-1/selected.progress.jsonl`
		const lines = [
			{ event: 'init', version: 2, wall: 1000, bail: 1, time: 0, pid: 999999 },
			{
				event: 'start',
				specifications: [{ project: 'journey:light-390', module: 'mail.test.ts' }],
				time: 2,
				pid: 999999,
			},
			{
				event: 'collected',
				project: 'journey:light-390',
				module: 'mail.test.ts',
				planned: 2,
				errors: [],
				time: 5,
				pid: 999999,
			},
			{
				event: 'case',
				id: 'case-1',
				project: 'journey:light-390',
				module: 'mail.test.ts',
				name: 'opens inbox',
				state: 'passed',
				duration: 20,
				time: 30,
				pid: 999999,
			},
			{
				event: 'module',
				project: 'journey:light-390',
				module: 'mail.test.ts',
				state: 'failed',
				duration: 40,
				time: 50,
				pid: 999999,
			},
			{
				event: 'span',
				category: 'stage',
				label: 'journey:selected',
				phase: 'failed',
				duration: 5000,
				detail: 'light-390',
				time: 5000,
				pid: process.pid,
			},
		]
		try {
			scratch.write(file, `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`)
			const exit = await createCaptureFollower({
				root: scratch.path,
				requests: CAPTURE_DEFAULTS.requests,
				stdout: (text) => stdout.push(text),
				json: true,
				interval: 20,
				alive: () => false,
			}).follow()
			expect(exit).toBe(0)
			const records = stdout
				.join('')
				.trim()
				.split('\n')
				.map((line) => parseJSON(line))
			expect(records).toHaveLength(7)
			expect(records[5]).toMatchObject({
				event: { event: 'span', category: 'stage', phase: 'failed' },
				run: {
					state: 'live',
					rate: 1500,
					remaining: 40,
					spans: [
						{ scope: 'stage', name: 'journey:selected (light-390)', duration: 5000 },
						{ scope: 'project', name: 'journey:light-390', duration: 40 },
						{ scope: 'module', name: 'mail.test.ts', duration: 40 },
						{ scope: 'case', name: 'opens inbox', duration: 20 },
					],
				},
			})
			expect(records[6]).toEqual({ file, interrupted: true })
		} finally {
			scratch.destroy()
		}
	})

	it('settles exit 0 when an empty or partial progress file has no init line and its holder releases', async () => {
		const scratch = createScratch({ prefix: 'follower-partial-' })
		const stdout: string[] = []
		const request = `${CAPTURE_DEFAULTS.requests}/selection-${String(process.pid)}.json`
		const file = `${CAPTURE_DEFAULTS.requests}/runs/run-1/selected.progress.jsonl`
		try {
			scratch.write(
				request,
				JSON.stringify({
					version: CAPTURE_VERSION,
					id: 'run-1',
					stage: 'selected',
					config: CAPTURE_DEFAULTS.config,
					pid: process.pid,
					command: 'journey',
					selector: 'pages:mail',
					variants: ['light-390'],
					args: [],
				}),
			)
			scratch.write(file, '{"event":"init","version":2')
			const following = createCaptureFollower({
				root: scratch.path,
				requests: CAPTURE_DEFAULTS.requests,
				stdout: (text) => stdout.push(text),
				interval: 20,
				progress: 'line',
			}).follow()
			await waitForCondition('follow opens partial file', () =>
				stdout.join('').includes(`follow ${file}`),
			)
			scratch.remove(request)
			expect(await following).toBe(0)
			expect(stdout.join('')).toContain(`interrupted ${file}`)
		} finally {
			scratch.destroy()
		}
	})

	it('reads multi-chunk files past 64 KiB, skips oversized lines past lineBytes, and redacts rendered text', async () => {
		const scratch = createScratch({ prefix: 'follower-bounded-' })
		const stdout: string[] = []
		const file = `${CAPTURE_DEFAULTS.requests}/runs/run-1/selected.progress.jsonl`
		try {
			const oversized = `{"event":"span","detail":"${'x'.repeat(1_050_000)}"}\n`
			const padLines = Array.from({ length: 450 }, (_, index) =>
				JSON.stringify({
					event: 'span',
					category: 'journey',
					label: 'step',
					phase: 'act',
					step: `step-${String(index)} ${'a'.repeat(140)}`,
					project: 'journey:wide',
					time: index + 1,
					pid: process.pid,
				}),
			)
			const lines = [
				JSON.stringify({
					event: 'init',
					version: 2,
					wall: 1000,
					bail: 1,
					time: 0,
					pid: process.pid,
				}),
				...padLines,
				oversized.trimEnd(),
				JSON.stringify({
					event: 'ready',
					project: 'journey:wide',
					id: 'c1',
					name: 'Bearer super-secret-token\r\x1b[31mnext',
					time: 500,
					pid: process.pid,
				}),
				JSON.stringify({
					event: 'end',
					reason: 'passed',
					overhead: 1,
					unhandled: [],
					time: 510,
					pid: process.pid,
				}),
			]
			scratch.write(file, `${lines.join('\n')}\n`)
			const exit = await createCaptureFollower({
				root: scratch.path,
				requests: CAPTURE_DEFAULTS.requests,
				stdout: (text) => stdout.push(text),
				interval: 20,
				progress: 'line',
			}).follow()
			expect(exit).toBe(0)
			const text = stdout.join('')
			expect(text).toContain('Bearer [REDACTED]')
			expect(text).not.toContain('super-secret-token')
			expect(text).not.toContain('\r')
			expect(text).not.toContain('\x1b')
			expect(text).toContain('step-449')
		} finally {
			scratch.destroy()
		}
	})

	it('keeps the previous stage request metadata while draining remaining lines before switching files', async () => {
		const scratch = createScratch({ prefix: 'follower-skew-' })
		const stdout: string[] = []
		const request = `${CAPTURE_DEFAULTS.requests}/selection-${String(process.pid)}.json`
		const narrowFile = `${CAPTURE_DEFAULTS.requests}/runs/run-1/narrow.progress.jsonl`
		const restFile = `${CAPTURE_DEFAULTS.requests}/runs/run-1/rest.progress.jsonl`
		const controller = new AbortController()
		const run = { pending: Promise.resolve(0) }
		try {
			scratch.write(
				request,
				JSON.stringify({
					version: CAPTURE_VERSION,
					id: 'run-1',
					stage: 'narrow',
					config: CAPTURE_DEFAULTS.config,
					pid: process.pid,
					command: 'journey',
					selector: 'pages:mail',
					variants: ['light-390'],
					args: [],
				}),
			)
			scratch.write(
				narrowFile,
				`${JSON.stringify({ event: 'init', version: 2, wall: 1000, bail: 1, time: 0, pid: process.pid })}\n`,
			)
			run.pending = createCaptureFollower({
				root: scratch.path,
				requests: CAPTURE_DEFAULTS.requests,
				stdout: (text) => stdout.push(text),
				json: true,
				interval: 20,
				signal: controller.signal,
			}).follow()
			await waitForCondition('follower emits narrow init', () => stdout.join('').includes('"init"'))
			// Append narrow completion and switch request to rest before the next poll cycle.
			scratch.write(
				narrowFile,
				`${scratch.read(narrowFile) ?? ''}${JSON.stringify({
					event: 'case',
					project: 'journey:light-390',
					module: 'mail.test.ts',
					id: 'case-1',
					name: 'opens inbox',
					state: 'passed',
					duration: 10,
					time: 20,
					pid: process.pid,
				})}\n${JSON.stringify({
					event: 'end',
					reason: 'passed',
					overhead: 1,
					unhandled: [],
					time: 25,
					pid: process.pid,
				})}\n`,
			)
			scratch.write(
				restFile,
				`${JSON.stringify({ event: 'init', version: 2, wall: 2000, bail: 1, time: 0, pid: process.pid })}\n${JSON.stringify(
					{
						event: 'end',
						reason: 'passed',
						overhead: 1,
						unhandled: [],
						time: 30,
						pid: process.pid,
					},
				)}\n`,
			)
			scratch.write(
				request,
				JSON.stringify({
					version: CAPTURE_VERSION,
					id: 'run-1',
					stage: 'rest',
					config: CAPTURE_DEFAULTS.config,
					pid: process.pid,
					command: 'journey',
					selector: 'pages:mail',
					variants: ['dark-1280'],
					args: [],
				}),
			)
			await waitForCondition('follower switches to rest file', () =>
				stdout.join('').includes('rest.progress.jsonl'),
			)
			scratch.remove(request)
			expect(await run.pending).toBe(0)
			const updates = stdout
				.join('')
				.trim()
				.split('\n')
				.map((line) => parseJSON(line))
			const narrowUpdates = updates.filter(
				(entry) =>
					typeof entry === 'object' &&
					entry !== null &&
					'file' in entry &&
					typeof entry.file === 'string' &&
					entry.file.endsWith('narrow.progress.jsonl'),
			)
			const restUpdates = updates.filter(
				(entry) =>
					typeof entry === 'object' &&
					entry !== null &&
					'file' in entry &&
					typeof entry.file === 'string' &&
					entry.file.endsWith('rest.progress.jsonl'),
			)
			expect(narrowUpdates.length).toBeGreaterThanOrEqual(3)
			expect(restUpdates.length).toBeGreaterThanOrEqual(2)
			for (const entry of narrowUpdates) {
				expect(entry).toMatchObject({ stage: 'narrow', variants: ['light-390'] })
			}
			for (const entry of restUpdates) {
				expect(entry).toMatchObject({ stage: 'rest', variants: ['dark-1280'] })
			}
		} finally {
			controller.abort()
			await run.pending.catch(() => undefined)
			scratch.destroy()
		}
	})

	it('refuses a concurrent follow call on the same instance and allows sequential reuse after settling', async () => {
		const scratch = createScratch({ prefix: 'follower-reentrant-' })
		const stdout: string[] = []
		const request = `${CAPTURE_DEFAULTS.requests}/selection-${String(process.pid)}.json`
		const file = `${CAPTURE_DEFAULTS.requests}/runs/run-1/selected.progress.jsonl`
		const controller = new AbortController()
		const run = { first: Promise.resolve(0) }
		try {
			scratch.write(
				request,
				JSON.stringify({
					version: CAPTURE_VERSION,
					id: 'run-1',
					stage: 'selected',
					config: CAPTURE_DEFAULTS.config,
					pid: process.pid,
					command: 'journey',
					selector: 'pages:mail',
					variants: ['light-390'],
					args: [],
				}),
			)
			scratch.write(
				file,
				`${JSON.stringify({ event: 'init', version: 2, wall: 1000, bail: 1, time: 0, pid: process.pid })}\n`,
			)
			const follower = createCaptureFollower({
				root: scratch.path,
				requests: CAPTURE_DEFAULTS.requests,
				stdout: (text) => stdout.push(text),
				interval: 20,
				progress: 'line',
				signal: controller.signal,
			})
			run.first = follower.follow()
			await waitForCondition('first follow emits header', () =>
				stdout.join('').includes(`follow ${file}`),
			)
			await expect(follower.follow()).rejects.toMatchObject({
				code: 'STAGE',
				message: expect.stringContaining('already active'),
			})
			scratch.write(
				file,
				`${scratch.read(file) ?? ''}${JSON.stringify({
					event: 'end',
					reason: 'passed',
					overhead: 1,
					unhandled: [],
					time: 25,
					pid: process.pid,
				})}\n`,
			)
			scratch.remove(request)
			expect(await run.first).toBe(0)
			expect(await follower.follow()).toBe(0)
		} finally {
			controller.abort()
			await run.first.catch(() => undefined)
			scratch.destroy()
		}
	})

	it('clears writerDead when a subsequent init event arrives from a live writer', async () => {
		const scratch = createScratch({ prefix: 'follower-reinit-' })
		const stdout: string[] = []
		const request = `${CAPTURE_DEFAULTS.requests}/selection-${String(process.pid)}.json`
		const file = `${CAPTURE_DEFAULTS.requests}/runs/run-1/selected.progress.jsonl`
		const flags = { probedDead: false, settledEarly: false }
		const controller = new AbortController()
		const run = { pending: Promise.resolve(0) }
		try {
			scratch.write(
				request,
				JSON.stringify({
					version: CAPTURE_VERSION,
					id: 'run-1',
					stage: 'selected',
					config: CAPTURE_DEFAULTS.config,
					pid: process.pid,
					command: 'journey',
					selector: 'pages:mail',
					variants: ['light-390'],
					args: [],
				}),
			)
			scratch.write(
				file,
				`${JSON.stringify({ event: 'init', version: 2, wall: 1000, bail: 1, time: 0, pid: 999999 })}\n`,
			)
			run.pending = createCaptureFollower({
				root: scratch.path,
				requests: CAPTURE_DEFAULTS.requests,
				stdout: (text) => stdout.push(text),
				json: true,
				interval: 20,
				signal: controller.signal,
				alive: (pid) => {
					if (pid === 999999) {
						flags.probedDead = true
						return false
					}
					return true
				},
			}).follow()
			await waitForCondition('follower probes dead initial writer', () => flags.probedDead)
			scratch.write(
				file,
				`${scratch.read(file) ?? ''}${JSON.stringify({ event: 'init', version: 2, wall: 2000, bail: 1, time: 0, pid: process.pid })}\n`,
			)
			await waitForCondition('follower reads live second init', () =>
				stdout.join('').includes(`"pid":${String(process.pid)}`),
			)
			scratch.remove(request)
			const watched = run.pending.then((code) => {
				flags.settledEarly = true
				return code
			})
			// Hold past three 20 ms polls to confirm the reinitialized live writer does not settle early.
			await waitForDelay(60)
			expect(flags.settledEarly).toBe(false)
			scratch.write(
				file,
				`${scratch.read(file) ?? ''}${JSON.stringify({
					event: 'end',
					reason: 'passed',
					overhead: 1,
					unhandled: [],
					time: 25,
					pid: process.pid,
				})}\n`,
			)
			expect(await watched).toBe(0)
			expect(stdout.join('')).not.toContain('"interrupted":true')
		} finally {
			controller.abort()
			await run.pending.catch(() => undefined)
			scratch.destroy()
		}
	})
})
