import { strip } from '@orkestrel/console'
import { CaptureNarrator, createCaptureNarrator } from '@src/server'
import { describe, expect, it } from 'vitest'

describe('CaptureNarrator', () => {
	it('constructs through the server factory', () => {
		expect(createCaptureNarrator({ mode: 'silent' })).toBeInstanceOf(CaptureNarrator)
	})

	it('strips ANSI and carriage returns in line mode', () => {
		const chunks: string[] = []
		const narrator = createCaptureNarrator({
			mode: 'line',
			stream: (text) => chunks.push(text),
		})
		expect(narrator.mode).toBe('line')
		expect(narrator.styled).toBe(false)
		narrator.bar('[sheets 1/2] sheet-001.png', 1, 2)
		narrator.line('\x1b[32m[stage selected]\x1b[39m\r started\n\n')
		const text = chunks.join('')
		expect(text).toBe('[sheets 1/2] sheet-001.png\n[stage selected] started\n')
		expect(text).not.toContain('\r')
		expect(text).not.toContain('\x1b')
	})

	it('draws and clears an in-place console bar in tty mode and honors NO_COLOR', () => {
		const unstyled: string[] = []
		const plainTty = createCaptureNarrator({
			mode: 'tty',
			tty: true,
			columns: 80,
			environment: { NO_COLOR: '1' },
			stream: (text) => unstyled.push(text),
		})
		expect(plainTty.mode).toBe('tty')
		expect(plainTty.styled).toBe(false)
		plainTty.bar('[sheets 1/2] sheet-001.png', 1, 2)
		expect(unstyled.join('')).toContain('\r')
		expect(unstyled.join('')).toContain('[sheets 1/2] sheet-001.png')
		expect(unstyled.join('')).toContain('\x1b[K')
		expect(strip(unstyled.join('').replaceAll('\x1b[K', ''))).toBe(
			unstyled.join('').replaceAll('\x1b[K', ''),
		)
		plainTty.line('[sheets 2/2] composed 2 sheets')
		expect(unstyled.join('')).toContain('\r\x1b[K[sheets 2/2] composed 2 sheets\n')

		const styled: string[] = []
		const colorTty = createCaptureNarrator({
			mode: 'tty',
			tty: true,
			columns: 80,
			environment: { FORCE_COLOR: '1' },
			stream: (text) => styled.push(text),
		})
		expect(colorTty.styled).toBe(true)
		colorTty.bar('[sheets 1/2] sheet-001.png', 1, 2)
		colorTty.clear()
		expect(styled.at(-1)).toBe('\r\x1b[K')
	})

	it('writes nothing in silent mode', () => {
		const chunks: string[] = []
		const narrator = createCaptureNarrator({
			mode: 'silent',
			stream: (text) => chunks.push(text),
		})
		narrator.bar('[sheets 1/1] sheet-001.png', 1, 1)
		narrator.line('[stage selected] completed')
		narrator.clear()
		expect(chunks).toEqual([])
	})

	it('resolves auto mode to tty when tty is true and falls back to line when tty is false', () => {
		const ttyChunks: string[] = []
		const ttyNarrator = createCaptureNarrator({
			tty: true,
			columns: 90,
			environment: { NO_COLOR: '1' },
			stream: (text) => ttyChunks.push(text),
		})
		expect(ttyNarrator.mode).toBe('tty')
		ttyNarrator.bar('[sheets 1/2]\r\x07\x1b[31msheet\x1b[39m', 1, 2)
		ttyNarrator.line('done\r\x07\x1b[31msafe\x1b[39m')
		expect(ttyChunks.join('')).toContain('\r')
		expect(ttyChunks.join('')).toContain('[sheets 1/2] sheet')
		expect(ttyChunks.join('')).toContain('\r\x1b[Kdonesafe\n')
		expect(ttyChunks.join('')).not.toContain('\x07')
		expect(ttyChunks.join('')).not.toContain('\x1b[31m')

		const lineChunks: string[] = []
		const lineNarrator = createCaptureNarrator({
			tty: false,
			environment: {},
			stream: (text) => lineChunks.push(text),
		})
		expect(lineNarrator.mode).toBe('line')
		lineNarrator.line('plain\r\x07\x1b[32mtext\x1b[39m')
		expect(lineChunks.join('')).toBe('plaintext\n')
		expect(lineChunks.join('')).not.toContain('\r')
		expect(lineChunks.join('')).not.toContain('\x1b')
	})
})
