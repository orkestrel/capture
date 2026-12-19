import type { RasterLayer } from '@orkestrel/image'
import type {
	CaptureNarratorInterface,
	CapturePicture,
	CapturePreflightResult,
	CaptureSheetCell,
	CaptureSheetGroup,
	CaptureSheetIndex,
	CaptureSheetOptions,
	CaptureSheetsInterface,
	CaptureWriteHandler,
} from './types.js'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { attempt } from '@orkestrel/contract'
import { composeRasters, isImageError } from '@orkestrel/image'
import { CaptureError, describeCaptureError, isCapturePath, resolveCaptureOwner } from '@src/core'
import {
	CAPTURE_EXIT,
	CAPTURE_PNG_LIMITS,
	CAPTURE_REPORT_LINES,
	CAPTURE_SHEET,
	CAPTURE_SHEET_FILES,
	CAPTURE_DEFAULTS,
} from './constants.js'
import { CaptureInvocation } from './CaptureInvocation.js'
import { CaptureNarrator } from './CaptureNarrator.js'
import { CapturePreflight } from './CapturePreflight.js'
import {
	buildCaptureReaderReport,
	computeCaptureComposite,
	encodeCapturePicture,
	normalizeSlashes,
	renderCaptureSheet,
	resolveCapturePhysical,
	resolveCaptureSheetIdentity,
	splitCapturePages,
	splitCaptureSheets,
	resolveCaptureExit,
	requireCaptureArgument,
	requireCaptureContained,
} from './helpers.js'

/**
 * Composes exactly the authenticated sparse state and output pairs for iteration review.
 *
 * @remarks
 * Sheets remain preflight artifacts, never assembled-portfolio acceptance. The class reads the
 * selection through `CapturePreflight`, so it judges the same population the preflight does and
 * keeps its refusals. It writes the sheets, an index of every cell, and a notes document into an
 * output directory that is contained in the workspace, has an existing parent, and lies outside every
 * selected capture directory. A frame whose image cannot be read shows as a red mark with no source
 * size, and its index cell carries the freshness the engine classified, `missing` for an absent file.
 *
 * @example
 * ```ts
 * const sheets = new CaptureSheets({ reader, output: `${process.cwd()}/tmp/sheets` })
 * const exit = await sheets.execute()
 * ```
 */
export class CaptureSheets implements CaptureSheetsInterface {
	readonly #options: CaptureSheetOptions
	readonly #stdout: CaptureWriteHandler
	readonly #stderr: CaptureWriteHandler
	readonly #narrator: CaptureNarratorInterface

	/**
	 * Binds a read selection and an output directory.
	 *
	 * @param options - The explicit host, selection, and sheet destination
	 */
	constructor(options: CaptureSheetOptions) {
		this.#options = options
		this.#stdout = options.reader.stdout ?? process.stdout.write.bind(process.stdout)
		this.#stderr = options.reader.stderr ?? process.stderr.write.bind(process.stderr)
		this.#narrator = new CaptureNarrator({
			...(options.reader.progress === undefined ? {} : { mode: options.reader.progress }),
			...(options.reader.environment === undefined
				? {}
				: { environment: options.reader.environment }),
			...(options.reader.stderr === undefined ? {} : { stream: options.reader.stderr }),
			...(options.reader.tty === undefined ? {} : { tty: options.reader.tty }),
			...(options.reader.columns === undefined ? {} : { columns: options.reader.columns }),
		})
	}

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
	async execute(): Promise<number> {
		const { reader } = this.#options
		const invocation = new CaptureInvocation({
			command: 'stale',
			root: reader.root,
			requests: reader.requests ?? CAPTURE_DEFAULTS.requests,
			stdout: () => undefined,
			stderr: this.#stderr,
		})
		invocation.attach()
		const outcome = { usage: false }
		try {
			invocation.prepare()
			this.#output()
			const result = await new CapturePreflight({ ...reader, invocation }).check()
			// Rows are paged, and a row too large for any page refused, from cell sizes before composing.
			const pages = splitCaptureSheets(
				splitCapturePages(this.#groups(result), CAPTURE_SHEET.pairs).map((pair) => {
					const groups = pair.map((group) => ({
						...group,
						...computeCaptureComposite(
							group.cells.map((cell) => cell.picture),
							false,
						),
					}))
					return {
						groups,
						...computeCaptureComposite(groups, false, CAPTURE_SHEET.gap),
					}
				}),
				CAPTURE_SHEET.rows,
				CAPTURE_SHEET.gap,
			)
			const sheets = pages.map((page, index) => {
				const file = `${CAPTURE_SHEET_FILES.prefix}${String(index + 1).padStart(CAPTURE_SHEET_FILES.digits, '0')}.png`
				this.#narrator.bar(
					renderCaptureSheet(index + 1, pages.length, file),
					index + 1,
					pages.length,
				)
				return {
					file,
					rows: page,
					picture: this.#compose(page),
				}
			})
			if (sheets.length > 0 && this.#narrator.mode === 'tty') {
				this.#narrator.line(renderCaptureSheet(sheets.length, sheets.length))
			}
			const output = this.#output(result)
			const staging = `${output}.${randomUUID()}.tmp`
			mkdirSync(staging)
			try {
				for (const sheet of sheets)
					writeFileSync(resolve(staging, sheet.file), encodeCapturePicture(sheet.picture))
				const index: CaptureSheetIndex = {
					...buildCaptureReaderReport(result),
					sheets: sheets.map((sheet) => ({
						file: sheet.file,
						width: sheet.picture.width,
						height: sheet.picture.height,
						rows: sheet.rows.map((row) =>
							row.groups.map((group) => ({
								identity: group.identity,
								cells: group.cells.map(({ picture, ...cell }) => ({
									...cell,
									displayed: { width: picture.width, height: picture.height },
								})),
							})),
						),
					})),
				}
				writeFileSync(
					resolve(staging, CAPTURE_SHEET_FILES.index),
					`${JSON.stringify(index, undefined, 2)}\n`,
				)
				writeFileSync(
					resolve(staging, CAPTURE_SHEET_FILES.notes),
					`${this.#notes(result, sheets, output).join('\n')}\n`,
				)
				renameSync(staging, output)
				this.#stdout(`${CAPTURE_REPORT_LINES.sheets} ${JSON.stringify(index)}\n`)
			} finally {
				if (
					existsSync(staging) &&
					attempt(() => requireCaptureContained(reader.root, staging)).success
				) {
					rmSync(staging, { recursive: true, force: true })
				}
			}
			return result.issues.length > 0 ||
				result.freshness.entries.some((entry) => entry.status !== 'current')
				? CAPTURE_EXIT.failed
				: CAPTURE_EXIT.passed
		} catch (error) {
			outcome.usage = resolveCaptureExit(error) === CAPTURE_EXIT.usage
			this.#narrator.clear()
			this.#stderr(`${describeCaptureError(error)}\n`)
			return resolveCaptureExit(error)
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

	// Composites every cell of a paged sheet directly onto one gray RGB canvas in a single pass.
	#compose(
		rows: ReadonlyArray<{
			readonly width: number
			readonly height: number
			readonly groups: ReadonlyArray<
				Omit<CaptureSheetGroup, 'picture'> & { readonly width: number; readonly height: number }
			>
		}>,
	): CapturePicture {
		const { width, height } = computeCaptureComposite(rows, true, CAPTURE_SHEET.gap)
		if (width === 0 || height === 0) return { width, height, pixels: new Uint8Array(0) }
		const cellGap = 6
		const layers: RasterLayer[] = []
		let rowY = 0
		for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
			const row = rows[rowIndex]
			if (row === undefined) continue
			let groupX = 0
			for (let groupIndex = 0; groupIndex < row.groups.length; groupIndex += 1) {
				const group = row.groups[groupIndex]
				if (group === undefined) continue
				let cellX = groupX
				for (let cellIndex = 0; cellIndex < group.cells.length; cellIndex += 1) {
					const cell = group.cells[cellIndex]
					if (cell === undefined) continue
					const { width: cellWidth, height: cellHeight, pixels } = cell.picture
					if (cellWidth > 0 && cellHeight > 0) {
						const expected = cellWidth * cellHeight * 3
						const padded = pixels.length < expected ? new Uint8Array(expected) : undefined
						if (padded !== undefined) padded.set(pixels)
						const samples =
							padded ?? (pixels.length > expected ? pixels.subarray(0, expected) : pixels)
						layers.push({
							raster: { width: cellWidth, height: cellHeight, samples },
							x: cellX,
							y: rowY,
						})
					}
					cellX += cellWidth + cellGap
				}
				groupX += group.width + CAPTURE_SHEET.gap
			}
			rowY += row.height + CAPTURE_SHEET.gap
		}
		try {
			const composed = composeRasters({
				width,
				height,
				layers,
				background: [128, 128, 128],
				limits: CAPTURE_PNG_LIMITS,
			})
			return { width: composed.width, height: composed.height, pixels: composed.samples }
		} catch (error) {
			if (isImageError(error))
				throw new CaptureError(error.message, { code: 'EVIDENCE', cause: error })
			throw error
		}
	}

	// Refuses an output directory that exists, resolves outside the workspace, or overlaps a selected capture directory.
	#output(result?: CapturePreflightResult): string {
		const { root } = this.#options.reader
		const output = resolve(this.#options.output)
		if (result === undefined) requireCaptureArgument(root, output, '--output')
		const local = normalizeSlashes(relative(root, output))
		const parent = attempt(() =>
			normalizeSlashes(relative(realpathSync(root), realpathSync(dirname(output)))),
		)
		if (
			!isCapturePath(local) ||
			!parent.success ||
			(parent.value !== '' && !isCapturePath(parent.value)) ||
			result?.selection.entries.some((entry) => {
				const suffix = normalizeSlashes(
					relative(
						resolveCapturePhysical(resolve(root, dirname(entry.file))),
						resolveCapturePhysical(output),
					),
				)
				return suffix === '' || isCapturePath(suffix)
			}) ||
			existsSync(output)
		)
			throw new CaptureError(
				'Contact sheets require a new contained directory outside selected capture directories with an existing parent',
				{ code: 'CONTAINMENT' },
			)
		return output
	}

	// Gathers the selected destinations by portfolio, owner, and state, each as a row of shrunk cells.
	#groups(result: CapturePreflightResult): ReadonlyArray<Omit<CaptureSheetGroup, 'picture'>> {
		const identities = [
			...new Set(result.selection.entries.map((entry) => resolveCaptureSheetIdentity(entry))),
		]
		return identities.map((identity): Omit<CaptureSheetGroup, 'picture'> => {
			const cells = result.selection.entries
				.filter((entry) => resolveCaptureSheetIdentity(entry) === identity)
				.map((entry): CaptureSheetCell => {
					const image = result.images.find((candidate) => candidate.entry.file === entry.file)
					const factor =
						image === undefined
							? 1
							: Math.max(1, Math.ceil(image.picture.width / CAPTURE_SHEET.cell))
					const picture: CapturePicture =
						image === undefined
							? {
									width: CAPTURE_SHEET.mark.width,
									height: CAPTURE_SHEET.mark.height,
									pixels: Uint8Array.from(
										{ length: CAPTURE_SHEET.mark.width * CAPTURE_SHEET.mark.height * 3 },
										(_, index) =>
											index % 3 === 0 ? CAPTURE_SHEET.mark.present : CAPTURE_SHEET.mark.absent,
									),
								}
							: image.thumbnail
					return {
						entry,
						picture,
						source:
							image === undefined
								? undefined
								: { width: image.picture.width, height: image.picture.height, bytes: image.size },
						factor,
						clipped:
							image !== undefined && Math.ceil(image.picture.height / factor) > CAPTURE_SHEET.limit,
						freshness: result.freshness.entries.find((candidate) => candidate.file === entry.file),
					}
				})
			return { identity, cells }
		})
	}

	// Writes the notes document: the mixed observations, then each sheet with its cells described.
	#notes(
		result: CapturePreflightResult,
		sheets: ReadonlyArray<{
			readonly file: string
			readonly rows: ReadonlyArray<{
				readonly groups: ReadonlyArray<Omit<CaptureSheetGroup, 'picture'>>
			}>
		}>,
		output: string,
	): readonly string[] {
		return [
			'# Contact sheets',
			'',
			'Iteration evidence only. Assembled-portfolio acceptance remains withheld.',
			'',
			'## Mixed observations',
			'',
			...(result.mixed.length === 0
				? ['No mixed geometry reported for this selection.']
				: result.mixed.map((observation) => `- ${observation}`)),
			'',
			...sheets.flatMap((sheet) => [
				`## ${sheet.file}`,
				'',
				`![${sheet.file}](${sheet.file})`,
				'',
				...sheet.rows.flatMap((row) =>
					row.groups.flatMap((group) =>
						group.cells.map((cell) => {
							const link = normalizeSlashes(
								relative(output, resolve(this.#options.reader.root, cell.entry.file)),
							)
							const source =
								cell.source === undefined
									? 'unreadable'
									: `${String(cell.source.width)} x ${String(cell.source.height)}`
							return `- ${cell.entry.portfolio} / ${resolveCaptureOwner(cell.entry)} / ${cell.entry.state} / ${cell.entry.variant}: [${cell.entry.file}](${link}); producer ${cell.entry.project}; ${cell.freshness?.status ?? 'missing'}; source ${source}; displayed ${String(cell.picture.width)} x ${String(cell.picture.height)}${cell.clipped ? '; clipped' : ''}`
						}),
					),
				),
				'',
			]),
		]
	}
}
