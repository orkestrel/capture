// Traces: src/server/helpers.ts:3014-3130
interface CaptureDiscoveryAnswerState {
	answerState: 'empty' | 'corrupt' | 'first' | 'second'
	distinctWrites: 0 | 1 | 2
	firstPhase: 'idle' | 'checked' | 'written' | 'refused'
	secondPhase: 'idle' | 'checked' | 'written' | 'refused'
}

const state: CaptureDiscoveryAnswerState = {
	answerState: 'empty',
	distinctWrites: 0,
	firstPhase: 'idle',
	secondPhase: 'idle',
}

export function seedCorruptAnswer(): void {
	if (state.answerState !== 'empty' || state.firstPhase !== 'idle' || state.secondPhase !== 'idle')
		return
	state.answerState = 'corrupt'
	state.distinctWrites = 1
}

export function firstCheck(): void {
	if (state.firstPhase !== 'idle') return
	if (state.answerState !== 'empty') {
		state.firstPhase = 'refused'
		return
	}
	state.firstPhase = 'checked'
}

export function secondCheck(): void {
	if (state.secondPhase !== 'idle') return
	if (state.answerState !== 'empty') {
		state.secondPhase = 'refused'
		return
	}
	state.secondPhase = 'checked'
}

export function firstCommit(): void {
	if (state.firstPhase !== 'checked') return
	if (state.answerState !== 'empty') {
		state.firstPhase = 'refused'
		return
	}
	state.answerState = 'first'
	state.distinctWrites = state.distinctWrites === 0 ? 1 : 2
	state.firstPhase = 'written'
}

export function secondCommit(): void {
	if (state.secondPhase !== 'checked') return
	if (state.answerState !== 'empty') {
		state.secondPhase = 'refused'
		return
	}
	state.answerState = 'second'
	state.distinctWrites = state.distinctWrites === 0 ? 1 : 2
	state.secondPhase = 'written'
}

export function atMostOneAnswerWriter(): boolean {
	return state.distinctWrites <= 1
}
