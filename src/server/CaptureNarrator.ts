import type { StylerInterface } from '@orkestrel/console'
import type { ProgressDisplayMode, ProgressStreamInterface } from '@orkestrel/test/server'
import type {
	CaptureNarratorInterface,
	CaptureNarratorOptions,
	CaptureWriteHandler,
} from './types.js'
import { createStyler, renderBar, strip, stripControls } from '@orkestrel/console'
import { inferColumns, inferStyled } from '@orkestrel/console/server'
import { CAPTURE_PROGRESS_FOLLOW } from './constants.js'
import { resolveCaptureProgressMode } from './helpers.js'

/**
 * Narrates live stage, registry, and contact-sheet progress to an interactive terminal or plain line stream.
 *
 * @remarks
 * Uses `@orkestrel/console` styling and in-place progress bars in `'tty'` mode, plain newline-terminated ASCII
 * lines with zero carriage returns or ANSI escape codes in `'line'` mode, and emits nothing in `'silent'` mode.
 *
 * @example
 * ```ts
 * const lines: string[] = []
 * const narrator = new CaptureNarrator({ mode: 'line', stream: (text) => lines.push(text) })
 * narrator.line('[stage selected] starting projects=journey:light-390; owners=pages:mail')
 * ```
 */
export class CaptureNarrator implements CaptureNarratorInterface {
	readonly mode: Exclude<ProgressDisplayMode, 'auto'>
	readonly styled: boolean
	readonly #stream: ProgressStreamInterface
	readonly #styler: StylerInterface
	readonly #sink: CaptureWriteHandler
	#dirty = false

	/**
	 * Binds the display mode, destination stream, and environment for live progress narration.
	 *
	 * @param options - Optional display mode, output handler, environment, column width, and TTY flag
	 */
	constructor(options: CaptureNarratorOptions = {}) {
		const environment = options.environment ?? process.env
		this.#sink = options.stream ?? process.stderr.write.bind(process.stderr)
		const columns =
			options.columns ?? (options.stream === undefined ? process.stderr.columns : undefined)
		const target: ProgressStreamInterface = {
			isTTY: options.tty ?? (options.stream === undefined && process.stderr.isTTY === true),
			...(columns === undefined ? {} : { columns }),
			write: this.#write.bind(this),
		}
		this.#stream = target
		this.mode = resolveCaptureProgressMode(options.mode, target, environment)
		this.styled =
			this.mode === 'tty' && inferStyled({ write: target.write, isTTY: true }, environment)
		this.#styler = createStyler({ enabled: this.styled })
	}

	line(text: string): void {
		if (this.mode === 'silent') return
		this.clear()
		const cleaned = stripControls(strip(text)).replaceAll('\r', '').replace(/\n+$/u, '')
		this.#stream.write(`${cleaned}\n`)
	}

	bar(label: string, current: number, total: number): void {
		if (this.mode === 'silent') return
		const cleaned = stripControls(strip(label)).replaceAll(/[\r\n]+/gu, ' ')
		if (this.mode === 'line') {
			this.line(cleaned)
			return
		}
		const columns = inferColumns(this.#stream)
		const width = Math.max(10, Math.min(CAPTURE_PROGRESS_FOLLOW.barWidth, Math.floor(columns / 3)))
		const bar = renderBar({
			current: Math.max(0, current),
			total: Math.max(total, 1),
			width,
			styler: this.#styler,
		})
		this.#stream.write(`\r${bar} ${cleaned}\x1b[K`)
		this.#dirty = true
	}

	clear(): void {
		if (this.mode !== 'tty' || !this.#dirty) return
		this.#stream.write('\r\x1b[K')
		this.#dirty = false
	}

	#write(chunk: string): boolean {
		this.#sink(chunk)
		return true
	}
}
