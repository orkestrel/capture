import * as core from '@src/core'
import * as server from '@src/server'
import { existsSync, mkdirSync, renameSync, readdirSync, rmSync, symlinkSync } from 'node:fs'
import { resolve } from 'node:path'
import { isRecord, parseJSON } from '@orkestrel/contract'
import { createScratch, supportsDirectoryLinks } from '@orkestrel/test/server'
import {
	CAPTURE_DEFAULTS,
	CAPTURE_OWNER_FILE,
	CAPTURE_SHEET,
	CaptureSheets,
	composeCapturePictures,
	decodeCapturePicture,
	encodeCapturePicture,
	shrinkCapturePicture,
} from '@src/server'
import { describe, expect, it } from 'vitest'
import {
	buildFixtureVariants,
	createReaderWrapper,
	readCaptureChildModes,
	readConsumerReport,
	readCaptureSheetIndex,
	ReaderFixture,
	FIXTURE_TIMEOUT,
	MAIL,
	MIXED_PICTURES,
	READER_CONFIG,
	READER_JOURNEYS,
	VARIANTS,
} from '../../setupServer.js'
const REFUSAL = 'Contact sheets require a new contained directory'

describe('CaptureSheets over a real wrapper and real frames', { timeout: FIXTURE_TIMEOUT }, () => {
	it.each([
		{ argv: ['--mode', 'vue'], mode: 'vue' },
		{ argv: [], mode: 'test' },
	])('hands mode $mode from $argv to the sheets discovery child', async (row) => {
		const fixture = new ReaderFixture({ core, server })
		try {
			fixture.seed()
			await fixture.capture({
				selector: 'pages:mail',
				case: MAIL,
				picture: true,
			})
			const before = readCaptureChildModes(fixture).length
			const result = await fixture.run('contact-sheets', [
				'pages:mail',
				'--case',
				MAIL,
				'--variant',
				'light-390',
				'--output',
				'tmp/mode-sheets',
				...row.argv,
			])
			expect(result.status === 0 ? 0 : result.stderr).toBe(0)
			expect(readCaptureChildModes(fixture).slice(before)).toEqual([
				{ phase: 'discovery', mode: row.mode },
			])
		} finally {
			fixture.destroy()
		}
	})

	// H1x
	it('flags a partial final thumbnail row at the height limit', async () => {
		const fixture = new ReaderFixture({ core, server })
		try {
			fixture.seed()
			await fixture.capture({
				selector: 'pages:mail',
				case: MAIL,
				picture: {
					'mail-screen': { width: 641, height: 1201 },
				},
			})
			const result = await fixture.run('contact-sheets', [
				'pages:mail',
				'--case',
				MAIL,
				'--variant',
				'light-390',
				'--output',
				'tmp/edge-sheets',
			])
			expect(result.status).toBe(0)
			const text = JSON.stringify(readCaptureSheetIndex(fixture, 'tmp/edge-sheets'))
			expect(text).toContain('"factor":3,"clipped":true')
			expect(fixture.read('tmp/edge-sheets/index.md').toString('utf8')).toContain(
				'source 641 x 1201; displayed 214 x 400; clipped',
			)
		} finally {
			fixture.destroy()
		}
	})
	// H1r
	it.runIf(supportsDirectoryLinks())(
		'revalidates the sheet parent at directory creation',
		async () => {
			const fixture = new ReaderFixture({ core, server })
			const outside = createScratch({ prefix: 'capture-sheet-write-' })
			const reads: string[] = []
			const errors: string[] = []
			try {
				fixture.seed()
				await fixture.capture({ selector: 'pages:mail', picture: true })
				const parent = resolve(fixture.root, 'tmp/sheet-parent')
				mkdirSync(parent)
				const sheets = new CaptureSheets({
					reader: {
						root: fixture.root,
						config: resolve(fixture.root, READER_CONFIG),
						journeys: resolve(fixture.root, READER_JOURNEYS),
						selection: { selector: 'pages:mail', variants: ['light-390'] },
						stdout: () => undefined,
						stderr: (text) => errors.push(text),
					},
					get output() {
						reads.push('output')
						if (reads.length === 2) {
							renameSync(parent, resolve(outside.path, 'moved'))
							symlinkSync(resolve(outside.path, 'moved'), parent, 'junction')
						}
						return resolve(parent, 'sheets')
					},
				})
				expect(await sheets.execute()).toBe(1)
				expect(reads).toHaveLength(2)
				expect(errors.join('')).toContain(REFUSAL)
				expect(readdirSync(resolve(outside.path, 'moved'))).toEqual([])
			} finally {
				fixture.destroy()
				outside.destroy()
			}
		},
	)
	it.runIf(supportsDirectoryLinks())(
		'refuses output inside a capture directory reached through an alias',
		async () => {
			const fixture = new ReaderFixture({ core, server })
			try {
				fixture.seed()
				await fixture.capture({ selector: 'pages:mail', picture: true })
				symlinkSync(
					resolve(fixture.root, 'tmp/captures/states/pages'),
					resolve(fixture.root, 'tmp/alias'),
					'junction',
				)
				const run = await fixture.run('contact-sheets', [
					'pages:mail',
					'--variant',
					'light-390',
					'--output',
					'tmp/alias/sheets',
				])
				expect(run.status).toBe(1)
				expect(run.stderr).toContain(REFUSAL)
				expect(existsSync(resolve(fixture.root, 'tmp/alias/sheets'))).toBe(false)
			} finally {
				fixture.destroy()
			}
		},
	)
	it('writes sparse auxiliary-portfolio sheets and indexes the full source dimensions', async () => {
		const fixture = new ReaderFixture({ core, server })
		try {
			fixture.seed()
			await fixture.capture({ selector: 'examples:files', picture: true })
			const result = await fixture.run('contact-sheets', [
				'examples:files',
				'--portfolio',
				'files-focused',
				'--state',
				'files-reading',
				'--variant',
				'light-320',
				'--output',
				'tmp/sheets',
			])
			expect({
				code: result.status,
				failure: result.status === 0 ? undefined : result.stdout + result.stderr,
			}).toEqual({
				code: 0,
				failure: undefined,
			})
			expect(result.stdout.startsWith('SHEETS ')).toBe(true)
			expect(result.stdout).toContain(
				'"file":"tmp/captures/files-focused/files-reading--light-320.png"',
			)
			expect(result.stdout).toContain('"project":"journey:light-390"')
			expect(result.stdout).not.toContain('dark-320')
			expect(result.stdout).not.toContain('board-screen')
			expect(result.stdout).toContain('"width":128,"height":128')
			expect(result.stdout).toContain('"acceptance":false')
			const sheet = decodeCapturePicture(fixture.read('tmp/sheets/sheet-001.png'))
			expect([sheet.width, sheet.height]).toEqual([128, 128])
			expect(fixture.read('tmp/sheets/index.json').toString('utf8')).toContain('files-focused')
		} finally {
			fixture.destroy()
		}
	})

	it('writes mixed observations and source dimensions into the sheet documents', async () => {
		const fixture = new ReaderFixture({ core, server })
		try {
			fixture.seed()
			await fixture.capture({ selector: 'pages:mail', case: MAIL, picture: MIXED_PICTURES })
			const screen = 'tmp/captures/states/pages/mail-screen--light-390.png'
			const reader = 'tmp/captures/states/pages/mail-reader--light-390.png'
			const observation = 'Mixed framing: states/pages:mail@128: page, viewport'
			const result = await fixture.run('contact-sheets', [
				'pages:mail',
				'--case',
				MAIL,
				'--variant',
				'light-390',
				'--output',
				'tmp/mixed-sheets',
			])
			expect(result.status).toBe(0)
			const json = fixture.read('tmp/mixed-sheets/index.json').toString('utf8')
			const markdown = fixture.read('tmp/mixed-sheets/index.md').toString('utf8')
			expect(json).toContain('"mixed": [')
			expect(json).toContain(observation)
			expect(json).toContain(screen)
			expect(json).toContain(reader)
			expect(markdown).toContain('# Contact sheets')
			expect(markdown).toContain('Iteration evidence only.')
			expect(markdown).toContain('## Mixed observations')
			expect(markdown).toContain(`- ${observation}`)
			expect(markdown).toContain('## sheet-001.png')
			expect(markdown).toContain('![sheet-001.png](sheet-001.png)')
			expect(markdown).toContain(screen)
			expect(markdown).toContain(reader)
			expect(markdown).toContain('source 128 x 256')
			expect(markdown).toContain('source 128 x 128')
			expect(markdown).toContain('producer journey:light-390')
			expect(decodeCapturePicture(fixture.read('tmp/mixed-sheets/sheet-001.png')).height).toBe(256)
		} finally {
			fixture.destroy()
		}
	})

	it('carries every preflight READER member in its SHEETS line for one selection', async () => {
		const fixture = new ReaderFixture({ core, server })
		try {
			fixture.seed()
			await fixture.capture({ selector: 'pages:mail', case: MAIL, picture: true })
			const screen = 'tmp/captures/states/pages/mail-screen--light-390.png'
			const copy = 'tmp/captures/states/pages/mail-reader--light-390.png'
			// The reader frame takes the screen frame's bytes, so the pair is identical and the copy reads stale.
			fixture.write(copy, fixture.read(screen))
			const selection = ['pages:mail', '--case', MAIL, '--variant', 'light-390']
			const preflight = await fixture.run('preflight', selection)
			const sheets = await fixture.run('contact-sheets', [
				...selection,
				'--output',
				'tmp/parity-sheets',
			])
			expect([preflight.status, sheets.status]).toEqual([1, 1])
			const reader = readConsumerReport(preflight.stdout, 'READER')
			const sheet = readConsumerReport(sheets.stdout, 'SHEETS')
			expect(Object.keys(reader)).toEqual([
				'selection',
				'freshness',
				'mixed',
				'issues',
				'identical',
				'sizes',
				'acceptance',
			])
			expect(reader.identical).toEqual([[screen, copy]])
			// Freshness carries a measured duration, so every member but that one is compared.
			const { freshness, ...members } = reader
			expect(
				Object.fromEntries(Object.keys(members).map((member) => [member, sheet[member]])),
			).toEqual(members)
			expect(
				isRecord(sheet.freshness) && isRecord(freshness)
					? { ...sheet.freshness, duration: freshness.duration }
					: sheet.freshness,
			).toEqual(freshness)
		} finally {
			fixture.destroy()
		}
	})

	it('states that a uniform selection reports no mixed geometry', async () => {
		const fixture = new ReaderFixture({ core, server })
		try {
			fixture.seed()
			await fixture.capture({ selector: 'pages:mail', picture: true })
			const result = await fixture.run('contact-sheets', [
				'pages:mail',
				'--variant',
				'light-390',
				'--output',
				'tmp/uniform-sheets',
			])
			expect(result.status).toBe(0)
			expect(fixture.read('tmp/uniform-sheets/index.md').toString('utf8')).toContain(
				'No mixed geometry reported for this selection.',
			)
		} finally {
			fixture.destroy()
		}
	})

	it('shrinks wide frames by a whole factor and clips tall ones at the height limit', async () => {
		const fixture = new ReaderFixture({ core, server })
		try {
			fixture.seed()
			await fixture.capture({
				selector: 'pages:mail',
				case: MAIL,
				picture: {
					'mail-screen': { width: 128, height: 900 },
					'mail-reader': { width: 700, height: 300 },
				},
			})
			const result = await fixture.run('contact-sheets', [
				'pages:mail',
				'--case',
				MAIL,
				'--variant',
				'light-390',
				'--output',
				'tmp/shrunk-sheets',
			])
			expect(result.status).toBe(0)
			const text = JSON.stringify(readCaptureSheetIndex(fixture, 'tmp/shrunk-sheets'))
			expect(text).toContain('"factor":1,"clipped":true')
			expect(text).toContain('"displayed":{"width":128,"height":400}')
			expect(text).toContain('"factor":3,"clipped":false')
			expect(text).toContain('"displayed":{"width":234,"height":100}')
			expect(fixture.read('tmp/shrunk-sheets/index.md').toString('utf8')).toContain('; clipped')
		} finally {
			fixture.destroy()
		}
	})

	it('pairs the groups of one portfolio, owner, and state into rows of two', async () => {
		const fixture = new ReaderFixture({ core, server })
		try {
			fixture.seed()
			await fixture.capture({ variants: [...VARIANTS], picture: true })
			const result = await fixture.run('contact-sheets', ['all', '--output', 'tmp/all-sheets'])
			expect(result.status).toBe(0)
			const index = readCaptureSheetIndex(fixture, 'tmp/all-sheets')
			const sheets = index.sheets
			if (!Array.isArray(sheets)) throw new Error('Missing sheets')
			expect(sheets).toHaveLength(1)
			const rows: unknown = sheets[0]?.rows
			if (!Array.isArray(rows)) throw new Error('Missing rows')
			// Five states: mail-screen, mail-reader, mail-quotes, board-screen, and files-reading.
			expect(rows.map((row: unknown) => (Array.isArray(row) ? row.length : -1))).toEqual([2, 2, 1])
			expect(result.stdout.match(/"displayed":/gu)).toHaveLength(18)
			expect(existsSync(resolve(fixture.root, 'tmp/all-sheets/sheet-002.png'))).toBe(false)
		} finally {
			fixture.destroy()
		}
	})

	// F3
	it('pages a 20-variant selection by the pixel budget and returns the preflight exit', async () => {
		const fixture = new ReaderFixture({ core, server })
		try {
			const variants = buildFixtureVariants(20)
			const cell = { width: server.CAPTURE_SHEET.cell, height: server.CAPTURE_SHEET.limit }
			fixture.write(READER_CONFIG, createReaderWrapper(fixture.root, variants))
			fixture.seed({ variants, population: 'crowded' })
			// Seven states make four rows of 320 × 400 cells, and four such rows pass the pixel budget.
			await fixture.capture({
				variants,
				population: 'crowded',
				picture: Object.fromEntries(
					[
						'mail-screen',
						'mail-reader',
						'mail-draft',
						'mail-sent',
						'mail-quotes',
						'board-screen',
						'files-reading',
					].map((state) => [state, cell]),
				),
			})
			const preflight = await fixture.run('preflight', ['all'])
			const sheets = await fixture.run('contact-sheets', ['all', '--output', 'tmp/wide-sheets'])
			expect([preflight.status, sheets.status]).toEqual([0, 0])
			expect(sheets.stderr).toContain('[sheets 1/2] sheet-001.png')
			expect(sheets.stderr).toContain('[sheets 2/2] sheet-002.png')
			expect(sheets.stderr).not.toContain('\r')
			expect(sheets.stderr).not.toContain('\x1b')
			const index = readCaptureSheetIndex(fixture, 'tmp/wide-sheets')
			if (!Array.isArray(index.sheets)) throw new Error('Missing sheets')
			expect(
				index.sheets.map((sheet: unknown) =>
					isRecord(sheet) && Array.isArray(sheet.rows)
						? [sheet.file, sheet.rows.length, sheet.height]
						: sheet,
				),
			).toEqual([
				['sheet-001.png', 3, 1224],
				['sheet-002.png', 1, 400],
			])
			const first = decodeCapturePicture(fixture.read('tmp/wide-sheets/sheet-001.png'))
			expect([first.width, first.height]).toEqual([13040, 1224])
			expect(first.width * first.height).toBeLessThanOrEqual(server.CAPTURE_PNG_LIMITS.pixels)
			expect(sheets.stdout.match(/"displayed":/gu)).toHaveLength(122)
		} finally {
			fixture.destroy()
		}
	})

	it('refuses a row that alone passes the pixel budget with exit 64 before writing any sheet', async () => {
		const fixture = new ReaderFixture({ core, server })
		try {
			const variants = buildFixtureVariants(81)
			const cell = { width: server.CAPTURE_SHEET.cell, height: server.CAPTURE_SHEET.limit }
			fixture.write(READER_CONFIG, createReaderWrapper(fixture.root, variants))
			fixture.seed({ variants })
			// Two states of 81 cells pair into a row of 81 × 652 = 52812 pixels at 400 tall.
			await fixture.capture({ variants, picture: { 'mail-screen': cell, 'mail-reader': cell } })
			const preflight = await fixture.run('preflight', ['all'])
			const sheets = await fixture.run('contact-sheets', ['all', '--output', 'tmp/wide-sheets'])
			expect([preflight.status, sheets.status]).toEqual([0, 64])
			expect(sheets.stderr).toBe(
				'Contact-sheet row is out of range: composite is 52812 × 400; expected at most 131072 per side and 20971520 pixels; select fewer variants with --variant\n',
			)
			expect(sheets.stdout).toBe('')
			expect(existsSync(resolve(fixture.root, 'tmp/wide-sheets'))).toBe(false)
		} finally {
			fixture.destroy()
		}
	})

	it.each([
		{
			title: 'a directory that exists',
			output: 'tmp/existing-sheets',
			existingFile: 'tmp/existing-sheets/keep.txt',
			prepare: true,
		},
		{
			title: 'a directory outside the workspace',
			output: '../outside-sheets',
			existingFile: undefined,
			prepare: false,
		},
		{
			title: 'a directory inside a selected capture directory',
			output: 'tmp/captures/states/pages/sheets',
			existingFile: undefined,
			prepare: false,
		},
		{
			title: 'a directory whose parent does not exist',
			output: 'tmp/missing-parent/sheets',
			existingFile: undefined,
			prepare: false,
		},
	])('refuses $title before writing anything', async ({ output, existingFile, prepare }) => {
		const fixture = new ReaderFixture({ core, server })
		try {
			fixture.seed()
			await fixture.capture({ selector: 'pages:mail', picture: true })
			for (const target of existingFile === undefined ? [] : [existingFile])
				fixture.write(target, 'present before\n')
			const result = await fixture.run('contact-sheets', [
				'pages:mail',
				'--variant',
				'light-390',
				'--output',
				output,
			])
			expect(result.status).toBe(output === '../outside-sheets' ? 64 : 1)
			expect(result.stderr).toContain(
				output === '../outside-sheets' ? '--output resolves outside' : REFUSAL,
			)
			expect(result.stdout).toBe('')
			expect(existsSync(resolve(fixture.root, output, 'index.json'))).toBe(false)
			// The directory exists only where the case made it first: a refusal creates none of its own.
			expect(existsSync(resolve(fixture.root, output))).toBe(prepare)
			// A fresh directory beside the refusals still writes.
			const accepted = await fixture.run('contact-sheets', [
				'pages:mail',
				'--variant',
				'light-390',
				'--output',
				'tmp/accepted-sheets',
			])
			expect(accepted.status).toBe(0)
			expect(existsSync(resolve(fixture.root, 'tmp/accepted-sheets/sheet-001.png'))).toBe(true)
		} finally {
			fixture.destroy()
		}
	})

	it('writes PNG bytes identical to nested group, row, and sheet composition across mixed and missing cells', async () => {
		const fixture = new ReaderFixture({ core, server })
		try {
			fixture.seed()
			await fixture.capture({
				variants: [...VARIANTS],
				picture: {
					'mail-screen': { width: 641, height: 1201 },
					'mail-reader': { width: 128, height: 900 },
					'mail-quotes': { width: 180, height: 110 },
					'board-screen': { width: 400, height: 220 },
					'files-reading': { width: 90, height: 50 },
				},
			})
			// Remove one image file so the sheet exercises the unreadable red-mark cell alongside shrunk frames.
			rmSync(resolve(fixture.root, 'tmp/captures/files-focused/files-reading--light-320.png'))
			const result = await fixture.run('contact-sheets', ['all', '--output', 'tmp/flat-sheets'])
			expect(result.status).toBe(1)
			const index = readCaptureSheetIndex(fixture, 'tmp/flat-sheets')
			if (!Array.isArray(index.sheets) || !isRecord(index.sheets[0]))
				throw new Error('Missing first sheet index')
			const sheetRows = index.sheets[0].rows
			if (!Array.isArray(sheetRows)) throw new Error('Missing sheet rows')
			const mark = {
				width: CAPTURE_SHEET.mark.width,
				height: CAPTURE_SHEET.mark.height,
				pixels: Uint8Array.from(
					{ length: CAPTURE_SHEET.mark.width * CAPTURE_SHEET.mark.height * 3 },
					(_, offset) =>
						offset % 3 === 0 ? CAPTURE_SHEET.mark.present : CAPTURE_SHEET.mark.absent,
				),
			}
			const referenceRows = sheetRows.map((row) => {
				if (!Array.isArray(row)) throw new Error('Invalid indexed row')
				const groupPictures = row.map((group) => {
					if (!isRecord(group) || !Array.isArray(group.cells))
						throw new Error('Invalid indexed group')
					const cellPictures = group.cells.map((cell) => {
						if (!isRecord(cell) || !isRecord(cell.entry) || typeof cell.entry.file !== 'string')
							throw new Error('Invalid indexed cell')
						const path = resolve(fixture.root, cell.entry.file)
						if (!existsSync(path)) return mark
						const source = decodeCapturePicture(fixture.read(cell.entry.file))
						const factor = Math.max(1, Math.ceil(source.width / CAPTURE_SHEET.cell))
						return shrinkCapturePicture(source, factor, CAPTURE_SHEET.limit)
					})
					return composeCapturePictures(cellPictures, false)
				})
				return composeCapturePictures(groupPictures, false, CAPTURE_SHEET.gap)
			})
			const expectedPicture = composeCapturePictures(referenceRows, true, CAPTURE_SHEET.gap)
			const expectedBytes = encodeCapturePicture(expectedPicture)
			const actualBytes = fixture.read('tmp/flat-sheets/sheet-001.png')
			expect(actualBytes).toEqual(expectedBytes)
			expect(decodeCapturePicture(actualBytes).pixels).toEqual(expectedPicture.pixels)
		} finally {
			fixture.destroy()
		}
	})

	it('holds one ownership lease through preflight and sheet output and releases afterwards', async () => {
		const fixture = new ReaderFixture({ core, server })
		try {
			fixture.seed()
			await fixture.capture({ selector: 'pages:mail', variants: ['light-390'], picture: true })
			const marker = resolve(fixture.root, CAPTURE_DEFAULTS.requests, CAPTURE_OWNER_FILE)
			const observed = resolve(fixture.root, 'tmp/sheets-owner-id.json')
			fixture.write(
				'tmp/sheets-owner-check.mjs',
				`import { readFileSync, writeFileSync } from 'node:fs'\nexport const CAPTURE_CHECKS = [() => { writeFileSync(${JSON.stringify(observed)}, readFileSync(${JSON.stringify(marker)}, 'utf8')); return [] }]\n`,
			)
			const observation = { initialId: '' }
			const sheets = new CaptureSheets({
				reader: {
					root: fixture.root,
					get config() {
						if (observation.initialId === '' && existsSync(marker)) {
							const initial = parseJSON(
								fixture.read(`${CAPTURE_DEFAULTS.requests}/${CAPTURE_OWNER_FILE}`).toString('utf8'),
							)
							observation.initialId =
								isRecord(initial) && typeof initial.id === 'string' ? initial.id : ''
						}
						return resolve(fixture.root, READER_CONFIG)
					},
					journeys: resolve(fixture.root, READER_JOURNEYS),
					checks: resolve(fixture.root, 'tmp/sheets-owner-check.mjs'),
					selection: { selector: 'pages:mail', variants: ['light-390'] },
					stdout: () => undefined,
					stderr: () => undefined,
				},
				output: resolve(fixture.root, 'tmp/locked-sheets'),
			})
			expect(await sheets.execute()).toBe(0)
			expect(observation.initialId).not.toBe('')
			const record = parseJSON(fixture.read('tmp/sheets-owner-id.json').toString('utf8'))
			expect(isRecord(record) ? record.id : undefined).toBe(observation.initialId)
			expect(existsSync(marker)).toBe(false)
			expect(existsSync(resolve(fixture.root, 'tmp/locked-sheets/sheet-001.png'))).toBe(true)
		} finally {
			fixture.destroy()
		}
	})

	it('stages sheet output atomically so a mid-write failure leaves no partial output directory and allows retry', async () => {
		const fixture = new ReaderFixture({ core, server })
		try {
			fixture.seed()
			await fixture.capture({ selector: 'pages:mail', variants: ['light-390'], picture: true })
			const output = resolve(fixture.root, 'tmp/atomic-sheets')
			const parent = resolve(fixture.root, 'tmp')
			const fault = { injected: false }
			const sheets = new CaptureSheets({
				reader: {
					get root() {
						if (
							!fault.injected &&
							(existsSync(resolve(output, 'sheet-001.png')) ||
								readdirSync(parent).some(
									(name) =>
										name.startsWith('atomic-sheets.') &&
										name.endsWith('.tmp') &&
										existsSync(resolve(parent, name, 'sheet-001.png')),
								))
						) {
							fault.injected = true
							throw new Error('simulated notes write fault')
						}
						return fixture.root
					},
					config: resolve(fixture.root, READER_CONFIG),
					journeys: resolve(fixture.root, READER_JOURNEYS),
					selection: { selector: 'pages:mail', variants: ['light-390'] },
					stdout: () => undefined,
					stderr: () => undefined,
				},
				output,
			})
			expect(await sheets.execute()).toBe(1)
			expect(fault.injected).toBe(true)
			expect(existsSync(output)).toBe(false)
			expect(readdirSync(parent).filter((name) => name.startsWith('atomic-sheets.'))).toEqual([])
			const retry = new CaptureSheets({
				reader: {
					root: fixture.root,
					config: resolve(fixture.root, READER_CONFIG),
					journeys: resolve(fixture.root, READER_JOURNEYS),
					selection: { selector: 'pages:mail', variants: ['light-390'] },
					stdout: () => undefined,
					stderr: () => undefined,
				},
				output,
			})
			expect(await retry.execute()).toBe(0)
			expect(existsSync(resolve(output, 'sheet-001.png'))).toBe(true)
		} finally {
			fixture.destroy()
		}
	})
})
