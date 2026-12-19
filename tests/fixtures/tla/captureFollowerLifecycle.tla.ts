// Traces: src/server/CaptureFollower.ts:127-179
// Traces: src/server/CaptureFollower.ts:210-228
// Traces: src/server/CaptureFollower.ts:230-241
// Traces: src/server/CaptureFollower.ts:243-276
// Traces: src/server/CaptureFollower.ts:354-473
// Traces: src/server/CaptureFollower.ts:519-523
interface CaptureFollowerLifecycleState {
	activeCalls: 0 | 1 | 2
	tailingStage: 'none' | 'narrow' | 'rest'
	labelStage: 'none' | 'narrow' | 'rest'
	narrowPhase: 'streaming' | 'endedOnDisk' | 'drained'
	requestOnDisk: 'narrow' | 'rest' | 'absent'
	initGeneration: 'firstDead' | 'secondLive'
	writerDead: boolean
}

const state: CaptureFollowerLifecycleState = {
	activeCalls: 0,
	tailingStage: 'none',
	labelStage: 'none',
	narrowPhase: 'streaming',
	requestOnDisk: 'narrow',
	initGeneration: 'firstDead',
	writerDead: false,
}

export function enterFollow(): void {
	if (state.activeCalls >= 2) return
	if (state.activeCalls > 0) return
	state.activeCalls = state.activeCalls === 0 ? 1 : 2
	if (state.tailingStage === 'none') {
		state.tailingStage = 'narrow'
		state.labelStage = 'narrow'
	}
}

export function probeFirstWriterDead(): void {
	if (state.activeCalls !== 1 || state.initGeneration !== 'firstDead' || state.writerDead) return
	state.writerDead = true
}

export function applySecondInit(): void {
	if (state.activeCalls !== 1 || state.initGeneration !== 'firstDead') return
	state.initGeneration = 'secondLive'
	state.writerDead = false
}

export function advanceRequestToRest(): void {
	if (state.activeCalls !== 1 || state.requestOnDisk !== 'narrow') return
	state.narrowPhase = 'endedOnDisk'
	state.requestOnDisk = 'rest'
}

export function drainNarrow(): void {
	if (state.activeCalls !== 1 || state.narrowPhase !== 'endedOnDisk') return
	state.narrowPhase = 'drained'
}

export function selectActive(): void {
	if (state.activeCalls !== 1 || state.requestOnDisk !== 'rest' || state.tailingStage !== 'narrow')
		return
	if (state.narrowPhase !== 'drained' && !state.writerDead) return
	state.tailingStage = 'rest'
	state.labelStage = 'rest'
}

export function refreshRequestLabel(): void {
	if (state.activeCalls !== 1 || state.requestOnDisk !== 'rest') return
	if (state.tailingStage !== 'rest') return
	state.labelStage = 'rest'
}

export function releaseHolderAndFinish(): void {
	if (state.activeCalls !== 1 || state.tailingStage !== 'rest') return
	state.requestOnDisk = 'absent'
	state.activeCalls = 0
	state.tailingStage = 'none'
	state.labelStage = 'none'
}

export function singleActiveFollower(): boolean {
	return state.activeCalls <= 1
}

export function requestMatchesTailedFile(): boolean {
	return state.tailingStage === 'none' || state.labelStage === state.tailingStage
}

export function reinitializedWriterNotDead(): boolean {
	return !(state.initGeneration === 'secondLive' && state.writerDead)
}
