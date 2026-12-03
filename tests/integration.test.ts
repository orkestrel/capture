import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { isRecord, parseJSON } from '@orkestrel/contract'
import { readProgress } from '@orkestrel/test/server'
import { buildCaptureArguments } from '@src/server'
import { describe, expect, it } from 'vitest'
import { CONSUMER_CASE, CONSUMER_FINAL } from './fixtures/capture/consumer/constants.js'
import {
	CAPTURE_CONTROL_CONFIG,
	CAPTURE_WORKSPACE_ROOT,
	CaptureConsumer,
	CONSUMER_TIMEOUT,
	readCaptureInvocationId,
	readConsumerReport,
} from './setupServer.js'

describe(
	'built executable through a real Vitest and Chromium consumer',
	{ timeout: CONSUMER_TIMEOUT },
	() => {
		it('drives built capture through a real Vitest Chromium consumer and judges its evidence', async ({
			signal,
		}) => {
			const consumer = new CaptureConsumer(signal)
			try {
				const registryResult = await consumer.execute(['registry'])
				expect(registryResult).toMatchObject({
					code: 0,
					signal: null,
					expired: false,
				})
				const registry = await consumer.registry()
				expect(readConsumerReport(registryResult.stdout, 'REGISTRY')).toMatchObject({
					digest: registry.digest,
					refreshed: ['wide', 'narrow'],
					entries: 6,
				})
				expect(registry.entries.map((entry) => [entry.case, entry.variant])).toEqual(
					expect.arrayContaining([
						[CONSUMER_CASE, 'narrow'],
						[CONSUMER_CASE, 'wide'],
						['opens board', 'wide'],
					]),
				)
				for (const receipt of registry.receipts) {
					expect(receipt.complete).toBe(true)
					expect(
						createHash('sha256')
							.update(readFileSync(resolve(consumer.root, receipt.report.file)))
							.digest('hex'),
					).toBe(receipt.report.digest)
					for (const entry of receipt.registry)
						expect(existsSync(resolve(consumer.root, entry.file))).toBe(false)
				}

				const journey = await consumer.execute(['journey', 'pages:mail', '--case', CONSUMER_CASE])
				expect(journey).toMatchObject({ code: 0, signal: null })
				expect(readConsumerReport(journey.stdout, 'STAGES')).toMatchObject({
					selector: 'pages:mail',
					run: ['selected'],
					passed: ['selected'],
					failed: [],
					notrun: [],
				})
				expect(readConsumerReport(journey.stdout, 'INTEGRITY')).toMatchObject({
					command: 'journey',
					stage: 'selected',
					stamps: 0,
					lookups: 2,
				})
				expect(existsSync(resolve(consumer.root, 'tmp/captures/states/manifest.json'))).toBe(false)
				const progress = `tmp/capture/runs/${readCaptureInvocationId(journey.stdout)}/selected.progress.jsonl`
				const lines = readFileSync(resolve(consumer.root, progress), 'utf8')
					.split(/\r\n|\n/u)
					.filter(Boolean)
					.map((line) => parseJSON(line))
				expect(lines.filter((line) => isRecord(line) && line.event === 'init')).toHaveLength(1)
				expect(lines.at(0)).toMatchObject({ event: 'init', bail: 1 })
				// The runner appends the stage span line after Vitest's end line.
				expect(lines.at(-2)).toMatchObject({ event: 'end', reason: 'passed' })
				const span = lines.at(-1)
				expect(span).toMatchObject({
					event: 'span',
					category: 'stage',
					label: 'journey:selected',
					phase: 'end',
				})
				const duration =
					isRecord(span) && typeof span.duration === 'number' ? span.duration : Number.NaN
				expect(Number.isSafeInteger(duration)).toBe(true)
				expect(duration).toBeGreaterThanOrEqual(0)
				const runs = readProgress(resolve(consumer.root, progress))
				expect(runs).toHaveLength(1)
				expect(runs[0]?.spans).toContainEqual(
					expect.objectContaining({
						scope: 'stage',
						name: expect.stringMatching(/^journey:selected \(/u),
						duration,
					}),
				)
				const reading = await consumer.drive([
					resolve(CAPTURE_WORKSPACE_ROOT, 'dist/bin/main.js'),
					'progress',
				])
				expect(reading).toMatchObject({ code: 0 })
				expect(reading.stdout).toContain(`progress ${progress}\n`)
				expect(reading.stdout).toMatch(/^run \d+ passed bail=1: (\d+)\/\1 cases, elapsed /mu)
				const journal = consumer.read('tmp/captures/states/lookups.json')
				expect(journal).toMatchObject({
					lookups: expect.arrayContaining([
						expect.objectContaining({ case: CONSUMER_CASE, variant: 'narrow' }),
						expect.objectContaining({ case: CONSUMER_CASE, variant: 'wide' }),
					]),
				})

				const frames = await consumer.execute(['frames', 'pages:mail', '--case', CONSUMER_CASE])
				expect(frames).toMatchObject({ code: 0, signal: null })
				expect(frames.stdout.indexOf('capture narrow:')).toBeLessThan(
					frames.stdout.indexOf('capture rest:'),
				)
				expect(readConsumerReport(frames.stdout, 'STAGES')).toMatchObject({
					run: ['narrow', 'rest'],
					passed: ['narrow', 'rest'],
					failed: [],
					notrun: [],
				})
				expect(
					frames.stdout
						.split(/\r\n|\n/u)
						.filter((line) => line.startsWith('INTEGRITY '))
						.map((line) => readConsumerReport(line, 'INTEGRITY')),
				).toMatchObject([
					{ command: 'capture', stage: 'narrow', variants: ['narrow'], stamps: 1, lookups: 1 },
					{ command: 'capture', stage: 'rest', variants: ['wide'], stamps: 1, lookups: 1 },
				])
				const manifest = await consumer.manifest()
				expect(
					Object.values(manifest.entries)
						.map((entry) => [entry.case, entry.variant])
						.toSorted(),
				).toEqual([
					[CONSUMER_CASE, 'narrow'],
					[CONSUMER_CASE, 'wide'],
				])
				for (const stamp of Object.values(manifest.entries)) {
					expect(stamp.registry).toBe(registry.digest)
					expect(stamp.image.size).toBeGreaterThan(4000)
					const image = readFileSync(resolve(consumer.root, stamp.file))
					expect([...image.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
					expect(createHash('sha256').update(image).digest('hex')).toBe(stamp.image.digest)
					const record = await consumer.run(
						`tmp/captures/states/runs/${stamp.identity.id}/${stamp.identity.stage}/${stamp.variant}.json`,
					)
					expect(record.identity).toEqual(stamp.identity)
					expect(record).toMatchObject({
						complete: false,
						passed: [CONSUMER_CASE],
						observed: ['inbox'],
						request: { command: 'capture', selector: 'pages:mail', case: CONSUMER_CASE },
						entries: [{ duration: stamp.duration }],
					})
					expect(record.declarations.map((entry) => entry.case)).toEqual([
						CONSUMER_CASE,
						'mail [workspace] opens (inbox) extra',
						'opens board',
					])
					if (record.artifact === undefined) throw new Error('Missing actual journey artifact')
					expect(
						createHash('sha256')
							.update(readFileSync(resolve(consumer.root, record.artifact.file)))
							.digest('hex'),
					).toBe(record.artifact.digest)
				}

				const stale = await consumer.execute(['stale', 'pages:mail', '--case', CONSUMER_CASE])
				expect(stale).toMatchObject({ code: 0 })
				expect(readConsumerReport(stale.stdout, 'INTEGRITY')).toMatchObject({
					command: 'stale',
					entries: [
						expect.objectContaining({ status: 'current' }),
						expect.objectContaining({ status: 'current' }),
					],
					warnings: [],
				})
				const missing = await consumer.execute(['stale', 'pages:board'])
				expect(missing).toMatchObject({ code: 1 })
				expect(readConsumerReport(missing.stdout, 'INTEGRITY')).toMatchObject({
					entries: [
						expect.objectContaining({ status: 'missing' }),
						expect.objectContaining({ status: 'missing' }),
					],
				})

				const preflight = await consumer.execute([
					'preflight',
					'pages:mail',
					'--case',
					CONSUMER_CASE,
					'--checks',
					'checks.ts',
				])
				expect(preflight).toMatchObject({ code: 0 })
				expect(readConsumerReport(preflight.stdout, 'READER')).toMatchObject({
					issues: [],
					mixed: [],
					acceptance: false,
					sizes: expect.arrayContaining([
						expect.objectContaining({ width: 320, height: 320 }),
						expect.objectContaining({ width: 480, height: 320 }),
					]),
				})
				expect(
					readFileSync(resolve(consumer.root, 'tmp/checks.jsonl'), 'utf8')
						.split(/\r\n|\n/u)
						.filter(Boolean),
				).toHaveLength(2)

				const sheets = await consumer.execute([
					'sheets',
					'pages:mail',
					'--case',
					CONSUMER_CASE,
					'--checks',
					'checks.ts',
					'--output',
					'tmp/sheets',
				])
				expect(sheets).toMatchObject({ code: 0 })
				expect(readConsumerReport(sheets.stdout, 'SHEETS')).toEqual(
					consumer.read('tmp/sheets/index.json'),
				)
				expect(consumer.read('tmp/sheets/index.json')).toMatchObject({
					issues: [],
					acceptance: false,
					sheets: [expect.objectContaining({ file: 'sheet-001.png' })],
				})
				expect(
					readFileSync(resolve(consumer.root, 'tmp/sheets/sheet-001.png')).byteLength,
				).toBeGreaterThan(4000)
				expect(readFileSync(resolve(consumer.root, 'tmp/sheets/index.md'), 'utf8')).toContain(
					'inbox',
				)
				expect(
					readFileSync(resolve(consumer.root, 'tmp/checks.jsonl'), 'utf8')
						.split(/\r\n|\n/u)
						.filter(Boolean),
				).toHaveLength(4)

				writeFileSync(
					resolve(consumer.root, 'src/mail.ts'),
					"export const label = 'mail changed'\n",
				)
				const refresh = await consumer.execute(['journey', 'pages:mail', '--case', CONSUMER_CASE])
				expect(refresh).toMatchObject({ code: 0 })
				expect(readConsumerReport(refresh.stdout, 'INTEGRITY')).toMatchObject({
					command: 'journey',
					stage: 'selected',
					stamps: 0,
					lookups: 2,
				})
				const changed = await consumer.execute(['stale', 'pages:mail', '--case', CONSUMER_CASE])
				expect(changed).toMatchObject({ code: 1 })
				expect(readConsumerReport(changed.stdout, 'INTEGRITY')).toMatchObject({
					entries: [
						expect.objectContaining({ status: 'stale' }),
						expect.objectContaining({ status: 'stale' }),
					],
				})
			} finally {
				consumer.destroy()
			}
		})

		it('exits 0 on the recommended pass, and sheets refuses an input edited after registry', async ({
			signal,
		}) => {
			const consumer = new CaptureConsumer(signal)
			try {
				const output = ['--checks', 'checks.ts', '--output']
				for (const argv of [
					['registry'],
					['frames', 'all'],
					['stale', 'all'],
					['sheets', 'all', ...output, 'tmp/pass-sheets'],
				])
					expect(await consumer.execute(argv)).toMatchObject({ code: 0 })
				const pass = readConsumerReport(
					(await consumer.execute(['stale', 'all'])).stdout,
					'INTEGRITY',
				)
				expect(pass).toMatchObject({ warnings: [] })
				writeFileSync(
					resolve(consumer.root, 'src/mail.ts'),
					"export const label = 'mail edited after registry'\n",
				)
				const refused = await consumer.execute(['sheets', 'all', ...output, 'tmp/refused-sheets'])
				expect(refused.code).not.toBe(0)
				expect(`${refused.stdout}${refused.stderr}`).toContain(
					'No current full-collection evidence for producing variant',
				)
				expect(existsSync(resolve(consumer.root, 'tmp/refused-sheets'))).toBe(false)
			} finally {
				consumer.destroy()
			}
		})

		it('keeps the wrapper progress reporter under capture reporter flags with Chromium projects, and a wrapper without the plugin writes none', async ({
			signal,
		}) => {
			const consumer = new CaptureConsumer(signal)
			try {
				writeFileSync(resolve(consumer.root, 'control.config.ts'), CAPTURE_CONTROL_CONFIG)
				mkdirSync(resolve(consumer.root, 'tmp/pin'), { recursive: true })
				const runs: Array<{
					readonly result: Awaited<ReturnType<CaptureConsumer['drive']>>
					readonly report: string
					readonly progress: string
				}> = []
				for (const config of ['journey.config.ts', 'control.config.ts']) {
					const report = resolve(consumer.root, 'tmp/pin', `${config}.json`)
					const progress = resolve(consumer.root, 'tmp/pin', `${config}.progress.jsonl`)
					const result = await consumer.drive(
						buildCaptureArguments({
							entry: resolve(consumer.root, 'node_modules/vitest/vitest.mjs'),
							config: resolve(consumer.root, config),
							report,
							progress,
							projects: ['journey:wide', 'journey:narrow'],
							filter: 'owner:pages',
							final: CONSUMER_FINAL,
						}),
					)
					runs.push({ result, report, progress })
				}
				const [plugin, control] = runs
				for (const run of runs) {
					expect(run?.result).toMatchObject({ code: 0, signal: null })
					expect(parseJSON(readFileSync(run?.report ?? '', 'utf8'))).toMatchObject({
						success: true,
						numFailedTests: 0,
						numPassedTests: 8,
					})
				}
				const events = readFileSync(plugin?.progress ?? '', 'utf8')
					.split(/\r\n|\n/u)
					.filter(Boolean)
					.map((line) => parseJSON(line))
					.map((line) => (isRecord(line) ? line.event : undefined))
				expect(events.filter((event) => event === 'init')).toHaveLength(1)
				expect(events.at(0)).toBe('init')
				expect(events.at(-1)).toBe('end')
				expect(events.filter((event) => event === 'module')).toHaveLength(2)
				expect(existsSync(control?.progress ?? '')).toBe(false)
			} finally {
				consumer.destroy()
			}
		})
	},
)
