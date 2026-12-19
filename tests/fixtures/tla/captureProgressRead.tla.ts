// Traces: src/server/helpers.ts:3237-3287
interface CaptureProgressReadState {
	writerPhase: 'live' | 'ended' | 'exited' | 'endedAndExited'
	progressSnapshot: 'unseen' | 'live' | 'ended'
	progressReading: 'none' | 'live' | 'passed' | 'interrupted'
}

const state: CaptureProgressReadState = {
	writerPhase: 'live',
	progressSnapshot: 'unseen',
	progressReading: 'none',
}

export function writerAppendEnd(): void {
	if (state.writerPhase === 'live') {
		state.writerPhase = 'ended'
	}
}

export function writerExit(): void {
	if (state.writerPhase === 'live') {
		state.writerPhase = 'exited'
		return
	}
	if (state.writerPhase === 'ended') {
		state.writerPhase = 'endedAndExited'
	}
}

export function snapshotProgress(): void {
	if (state.progressSnapshot !== 'unseen') return
	if (state.writerPhase === 'live' || state.writerPhase === 'exited') {
		state.progressSnapshot = 'live'
		return
	}
	state.progressSnapshot = 'ended'
}

export function probeProgressWriter(): void {
	if (state.progressReading !== 'none') return
	if (state.progressSnapshot === 'ended') {
		state.progressReading = 'passed'
		return
	}
	if (state.progressSnapshot !== 'live') return
	if (state.writerPhase === 'live' || state.writerPhase === 'ended') {
		state.progressReading = 'live'
		return
	}
	if (state.writerPhase === 'endedAndExited') {
		state.progressReading = 'passed'
		return
	}
	state.progressReading = 'interrupted'
}

export function finishedWriterNeverInterrupted(): boolean {
	return !(state.writerPhase === 'endedAndExited' && state.progressReading === 'interrupted')
}
