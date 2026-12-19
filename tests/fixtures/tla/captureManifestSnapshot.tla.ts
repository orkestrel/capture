// Traces: src/server/CaptureIntegrity.ts:1017-1048
// Traces: src/server/CaptureIntegrity.ts:1146-1199
// Traces: src/server/CaptureIntegrity.ts:1201-1225
// Traces: src/server/CaptureIntegrity.ts:1227-1341
interface CaptureManifestSnapshotState {
	manifestDiskVersion: 'first' | 'second'
	manifestParsedVersion: 'none' | 'first' | 'second'
	preSnapshotVersion: 'none' | 'first' | 'second'
	manifestSnapshotVersion: 'none' | 'first' | 'second'
}

const state: CaptureManifestSnapshotState = {
	manifestDiskVersion: 'first',
	manifestParsedVersion: 'none',
	preSnapshotVersion: 'none',
	manifestSnapshotVersion: 'none',
}

export function parseEvidenceFile(): void {
	if (state.manifestParsedVersion !== 'none') return
	state.manifestParsedVersion = state.manifestDiskVersion
	state.preSnapshotVersion = state.manifestDiskVersion
}

export function replaceEvidenceOnDisk(): void {
	if (state.manifestDiskVersion !== 'first') return
	state.manifestDiskVersion = 'second'
}

export function snapshotEvidenceForStamp(): void {
	if (state.manifestParsedVersion === 'none' || state.manifestSnapshotVersion !== 'none') return
	if (state.preSnapshotVersion !== 'none') {
		state.manifestSnapshotVersion = state.preSnapshotVersion
		return
	}
	state.manifestSnapshotVersion = state.manifestDiskVersion
}

export function manifestSnapshotMatchesParsed(): boolean {
	return (
		state.manifestParsedVersion === 'none' ||
		state.manifestSnapshotVersion === 'none' ||
		state.manifestParsedVersion === state.manifestSnapshotVersion
	)
}
