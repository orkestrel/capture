// Traces: src/server/CaptureInvocation.ts:137-183
// Traces: src/server/CaptureInvocation.ts:185-197
// Traces: src/server/CaptureInvocation.ts:213-218
// Traces: src/server/CaptureInvocation.ts:238-342
// Traces: src/server/CaptureInvocation.ts:344-351
// Traces: src/server/CaptureInvocation.ts:353-359
// Traces: src/server/CaptureInvocation.ts:361-370
// Traces: src/server/CaptureInvocation.ts:372-383
interface CaptureInvocationStopState {
	ownerState: 'idle' | 'held' | 'retained' | 'released'
	childLive: boolean
	stopping: boolean
	concurrentStopCalls: 0 | 1 | 2
	unconfirmedCount: 0 | 1
}

const state: CaptureInvocationStopState = {
	ownerState: 'idle',
	childLive: false,
	stopping: false,
	concurrentStopCalls: 0,
	unconfirmedCount: 0,
}

export function prepareLease(): void {
	if (state.ownerState !== 'idle') return
	state.ownerState = 'held'
}

export function spawnChild(): void {
	if (state.ownerState !== 'held' || state.childLive) return
	state.childLive = true
}

export function requestStop(): void {
	if (!state.childLive) return
	if (state.stopping) return
	state.stopping = true
	state.unconfirmedCount = 1
	state.concurrentStopCalls = state.concurrentStopCalls === 0 ? 1 : 2
}

export function failStopUnconfirmed(): void {
	if (!state.stopping) return
	state.stopping = false
	state.concurrentStopCalls = 0
	state.ownerState = 'retained'
}

export function confirmStop(): void {
	if (!state.stopping) return
	state.stopping = false
	state.concurrentStopCalls = 0
	state.childLive = false
	state.unconfirmedCount = 0
	state.ownerState = 'released'
}

export function prepareAfterRetain(): void {
	if (state.ownerState !== 'retained') return
	if (state.unconfirmedCount > 0) return
	state.ownerState = 'held'
}

export function stopCalledAtMostOnce(): boolean {
	return state.concurrentStopCalls <= 1
}

export function retainedBlocksReuse(): boolean {
	return !(state.unconfirmedCount > 0 && state.ownerState === 'held' && !state.stopping)
}

export function confirmedStopClearsUnconfirmed(): boolean {
	return !(!state.childLive && state.unconfirmedCount > 0)
}
