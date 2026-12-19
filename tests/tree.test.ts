import { resolve } from 'node:path'
import * as core from '@src/core'
import * as server from '@src/server'
import * as tla from 'tla'
import {
	appendMatrixConflict,
	buildMatrixSubjects,
	dropMatrixRow,
	executeScenarios,
	filterMatrixRows,
	renderTLAFindings,
	replaceMatrixOutcome,
	replaceMatrixRow,
	replaceMatrixWhy,
	scanMatrix,
	scanMatrixCases,
	scanMatrixIdle,
	scanMatrixSilent,
	scanMatrixSpoken,
	scanMatrixTransitions,
	scanMatrixUnlisted,
} from '@orkestrel/test'
import {
	listTLASpecs,
	readMatrix,
	readTLASpec,
	scanTLA,
	scanTLACitations,
} from '@orkestrel/test/server'
import { describe, expect, it } from 'vitest'
import {
	FIXTURE_TIMEOUT,
	FRESHNESS_SUBJECTS,
	INVOCATION_EVENTS,
	INVOCATION_GUARDS,
	INVOCATION_STATES,
	InvocationFixture,
	PACKAGE_ROOT,
	TLA_CASES,
	TLA_DIRECTORY,
	buildFreshnessCases,
	buildInvocationScenarios,
} from './setupServer.js'

const MATRICES_DIRECTORY = resolve(import.meta.dirname, 'fixtures/matrices')
const FRESHNESS_MATRIX = readMatrix(MATRICES_DIRECTORY, 'freshness')
const INVOCATION_MATRIX = readMatrix(MATRICES_DIRECTORY, 'invocation')
const INVOCATION_SUBJECTS = buildMatrixSubjects({
	from: INVOCATION_STATES,
	event: INVOCATION_EVENTS,
	unconfirmed: [false, true],
})

describe('freshness decision matrix', () => {
	it('passes structural soundness and has zero row conflicts', () => {
		expect(FRESHNESS_MATRIX.findings).toEqual([])
		expect(scanMatrix(FRESHNESS_MATRIX)).toEqual([])
	})

	it('covers every declared boolean value across all six condition columns', () => {
		const columns = ['duplicate', 'orphan', 'missing', 'unstamped', 'drifted', 'stale']
		const findings = columns.flatMap((column) =>
			scanMatrixUnlisted(FRESHNESS_MATRIX, column, [false, true]),
		)
		expect(findings).toEqual([])
	})

	it('matches resolveCaptureStatus and CAPTURE_STATUS_RECOVERIES across all 64 subjects', () => {
		const cases = buildFreshnessCases(core.resolveCaptureStatus, server.CAPTURE_STATUS_RECOVERIES)
		expect(cases).toHaveLength(64)
		expect(scanMatrixCases(FRESHNESS_MATRIX, cases, 'ruled')).toEqual([])
		expect(scanMatrixSilent(FRESHNESS_MATRIX, FRESHNESS_SUBJECTS, 'status', 'ruled')).toEqual([])
		expect(scanMatrixSilent(FRESHNESS_MATRIX, FRESHNESS_SUBJECTS, 'recovery', 'ruled')).toEqual([])
		expect(scanMatrixIdle(FRESHNESS_MATRIX, FRESHNESS_SUBJECTS, 'ruled')).toEqual([])
	})

	it('grounds every prose rationale in its checked finding column', () => {
		const findings = scanMatrixSpoken(FRESHNESS_MATRIX, [
			[/\bduplicate\b/i, ['duplicate']],
			[/\borphan\b/i, ['orphan']],
			[/\bmissing\b/i, ['missing']],
			[/\bunstamped\b/i, ['unstamped']],
			[/\bdrifted\b/i, ['drifted']],
			[/\bstale\b/i, ['stale']],
		])
		expect(findings).toEqual([])
	})

	it('rejects planted gaps, conflicts, idle rows, and ungrounded rationales', () => {
		const cases = buildFreshnessCases(core.resolveCaptureStatus, server.CAPTURE_STATUS_RECOVERIES)
		expect(
			scanMatrixCases(dropMatrixRow(FRESHNESS_MATRIX, 'freshness-7'), cases, 'ruled').length,
		).toBeGreaterThan(0)
		expect(
			scanMatrixCases(
				replaceMatrixOutcome(FRESHNESS_MATRIX, 'freshness-3', 'recovery', 'absent'),
				cases,
				'ruled',
			).length,
		).toBeGreaterThan(0)
		expect(
			scanMatrix(appendMatrixConflict(FRESHNESS_MATRIX, 'freshness-1', 'status', 'orphan')).length,
		).toBeGreaterThan(0)
		expect(
			scanMatrixIdle(
				replaceMatrixRow(FRESHNESS_MATRIX, 'freshness-2', (row) => ({
					...row,
					checks: [...row.checks, { field: 'duplicate', comparison: 'equals', value: true }],
				})),
				FRESHNESS_SUBJECTS,
				'ruled',
			).length,
		).toBeGreaterThan(0)
		expect(
			scanMatrixSpoken(
				replaceMatrixWhy(
					FRESHNESS_MATRIX,
					'freshness-1',
					'Orphan output takes highest precedence.',
				),
				[[/\borphan\b/i, ['orphan']]],
			).length,
		).toBeGreaterThan(0)
		const subset = filterMatrixRows(FRESHNESS_MATRIX, (row) => row.id === 'freshness-1')
		expect(scanMatrixSilent(subset, FRESHNESS_SUBJECTS, 'status', 'ruled').length).toBeGreaterThan(
			0,
		)
	})
})

describe('invocation state-transition matrix', { timeout: FIXTURE_TIMEOUT }, () => {
	it('passes structural soundness and formal transition checks across all states and guards', () => {
		expect(INVOCATION_MATRIX.findings).toEqual([])
		expect(scanMatrix(INVOCATION_MATRIX)).toEqual([])
		expect(scanMatrixUnlisted(INVOCATION_MATRIX, 'from', INVOCATION_STATES)).toEqual([])
		expect(scanMatrixUnlisted(INVOCATION_MATRIX, 'event', INVOCATION_EVENTS)).toEqual([])
		expect(
			scanMatrixTransitions(INVOCATION_MATRIX, {
				states: INVOCATION_STATES,
				events: INVOCATION_EVENTS,
				initial: ['idle'],
				terminal: ['released'],
				guards: INVOCATION_GUARDS,
				time: 'ruled',
			}),
		).toEqual([])
		expect(scanMatrixSilent(INVOCATION_MATRIX, INVOCATION_SUBJECTS, 'to', 'ruled')).toEqual([])
		expect(scanMatrixIdle(INVOCATION_MATRIX, INVOCATION_SUBJECTS, 'ruled')).toEqual([])
	})

	it('executes real CaptureInvocation transition scenarios without failure', async () => {
		const scenarios = buildInvocationScenarios({ core, server })
		const fixtures: InvocationFixture[] = []
		try {
			await executeScenarios(scenarios, () => {
				const fixture = new InvocationFixture({ core, server })
				fixtures.push(fixture)
				return {
					fixture,
					invocation: fixture.next(),
					confirmed: new AbortController(),
				}
			})
			expect(fixtures).toHaveLength(scenarios.length)
		} finally {
			for (const fixture of fixtures) fixture.destroy()
		}
	})

	it('rejects planted missing transitions, terminal leaks, and conflicting outcomes', () => {
		const options = {
			states: INVOCATION_STATES,
			events: INVOCATION_EVENTS,
			initial: ['idle'],
			terminal: ['released'],
			guards: INVOCATION_GUARDS,
			time: 'ruled',
		} as const
		expect(
			scanMatrixTransitions(dropMatrixRow(INVOCATION_MATRIX, 'invocation-18'), options).length,
		).toBeGreaterThan(0)
		expect(
			scanMatrixTransitions(
				replaceMatrixOutcome(INVOCATION_MATRIX, 'invocation-36', 'to', 'claimed'),
				options,
			).length,
		).toBeGreaterThan(0)
		expect(
			scanMatrix(appendMatrixConflict(INVOCATION_MATRIX, 'invocation-1', 'to', 'released')).length,
		).toBeGreaterThan(0)
	})
})

describe('TLA-ts concurrency models', () => {
	it('covers every fixture file under tests/fixtures/tla', () => {
		expect(listTLASpecs(TLA_DIRECTORY)).toStrictEqual(
			TLA_CASES.map((entry) => entry.name).toSorted((left, right) =>
				left.localeCompare(right, 'en'),
			),
		)
	})

	it.for(TLA_CASES)(
		'model-checks $name and fails every planted control',
		{ timeout: 60_000 },
		async (entry) => {
			const source = readTLASpec(TLA_DIRECTORY, entry.name)
			expect(renderTLAFindings(scanTLACitations(PACKAGE_ROOT, entry, source))).toBe('')
			const result = await scanTLA(tla, entry, source)
			expect(renderTLAFindings(result.findings)).toBe('')
			expect(result.distinct).toBeGreaterThan(0)
		},
	)
})
