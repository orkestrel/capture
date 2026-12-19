// Traces: src/server/CapturePreflight.ts:127-129
// Traces: src/server/CapturePreflight.ts:142-144
// Traces: src/server/CapturePreflight.ts:146-171
// Traces: src/server/CapturePreflight.ts:173-222
// Traces: src/server/CapturePreflight.ts:224-278
// Traces: src/server/CaptureSheets.ts:98-206
// Traces: src/server/CaptureRunner.ts:188-213
// Traces: src/server/CaptureRunner.ts:249-378
interface CaptureReaderLockScopeState {
	lockHolder: 'none' | 'preflight' | 'sheets' | 'changedPlanner' | 'writer'
	preflightMode: 'none' | 'readOnly' | 'check'
	preflightPhase: 'idle' | 'reading' | 'checking' | 'done'
	sheetsPhase: 'idle' | 'preflight' | 'staging' | 'failed' | 'published'
	outputDirectory: 'absent' | 'staging' | 'published'
	planPhase: 'idle' | 'discovery' | 'planning' | 'executingOwners' | 'interrupted'
}

const state: CaptureReaderLockScopeState = {
	lockHolder: 'none',
	preflightMode: 'none',
	preflightPhase: 'idle',
	sheetsPhase: 'idle',
	outputDirectory: 'absent',
	planPhase: 'idle',
}

export function beginWriter(): void {
	if (state.lockHolder !== 'none') return
	state.lockHolder = 'writer'
}

export function finishWriter(): void {
	if (state.lockHolder !== 'writer') return
	state.lockHolder = 'none'
}

export function beginPreflightReadOnly(): void {
	if (state.lockHolder !== 'none' || state.preflightPhase !== 'idle') return
	state.lockHolder = 'preflight'
	state.preflightMode = 'readOnly'
	state.preflightPhase = 'reading'
}

export function beginPreflightCheck(): void {
	if (state.lockHolder !== 'none' || state.preflightPhase !== 'idle') return
	state.lockHolder = 'preflight'
	state.preflightMode = 'check'
	state.preflightPhase = 'reading'
}

export function finishPreflightRead(): void {
	if (state.preflightPhase !== 'reading') return
	state.preflightPhase = state.preflightMode === 'check' ? 'checking' : 'done'
	if (state.preflightMode === 'check') return
	if (state.lockHolder === 'preflight') {
		state.lockHolder = 'none'
	}
}

export function finishPreflightCheck(): void {
	if (state.preflightPhase !== 'checking') return
	state.preflightPhase = 'done'
	if (state.lockHolder === 'preflight') {
		state.lockHolder = 'none'
	}
}

export function beginSheets(): void {
	if (state.lockHolder !== 'none' || state.sheetsPhase !== 'idle') return
	state.lockHolder = 'sheets'
	state.sheetsPhase = 'preflight'
}

export function stageSheets(): void {
	if (state.sheetsPhase !== 'preflight' || state.lockHolder !== 'sheets') return
	state.sheetsPhase = 'staging'
	state.outputDirectory = 'staging'
}

export function failSheetsStaging(): void {
	if (state.sheetsPhase !== 'staging') return
	state.sheetsPhase = 'failed'
	state.outputDirectory = 'absent'
	state.lockHolder = 'none'
}

export function publishSheets(): void {
	if (state.sheetsPhase !== 'staging') return
	state.sheetsPhase = 'published'
	state.outputDirectory = 'published'
	state.lockHolder = 'none'
}

export function beginChangedDiscovery(): void {
	if (state.lockHolder !== 'none' || state.planPhase !== 'idle') return
	state.lockHolder = 'changedPlanner'
	state.planPhase = 'discovery'
}

export function enterChangedPlan(): void {
	if (state.planPhase !== 'discovery') return
	state.planPhase = 'planning'
}

export function finishChangedPlan(): void {
	if (state.planPhase !== 'planning') return
	state.planPhase = 'executingOwners'
}

export function interruptChangedPlan(): void {
	if (state.planPhase !== 'planning') return
	state.planPhase = 'interrupted'
}

export function releaseChangedLock(): void {
	if (state.lockHolder !== 'changedPlanner') return
	if (state.planPhase === 'discovery' || state.planPhase === 'planning') return
	state.lockHolder = 'none'
}

export function lockHeldDuringPreflightAndSheets(): boolean {
	return (
		(state.preflightPhase !== 'checking' || state.lockHolder === 'preflight') &&
		(state.sheetsPhase !== 'preflight' || state.lockHolder === 'sheets')
	)
}

export function noDanglingStagingOnFailure(): boolean {
	return !(state.sheetsPhase === 'failed' && state.outputDirectory === 'staging')
}

export function lockHeldDuringChangedPlan(): boolean {
	return state.planPhase !== 'planning' || state.lockHolder === 'changedPlanner'
}
