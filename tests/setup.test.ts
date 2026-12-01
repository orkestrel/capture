import { captureError } from '@orkestrel/test'
import {
	isCapturePath,
	isCaptureDeclaration,
	isCaptureDestination,
	isCaptureError,
	isCaptureIdentity,
	isCaptureLookup,
	isCaptureManifest,
	isCaptureReceipt,
	isCaptureRegistry,
	isCaptureRequest,
	isCaptureRun,
	isCaptureSources,
	isCaptureStamp,
	readCaptureReport,
	validateCaptureReceipt,
	validateCaptureRun,
} from '@src/core'
import { describe, expect, it } from 'vitest'
import {
	FIXTURE_CASE,
	FIXTURE_PROJECT,
	REFUSED_PATHS,
	CaptureContextFixture,
	ForeignCaptureError,
	SpecialCaptureError,
	createCaptureCallableContext,
	createCaptureDescriptionFixture,
	createCaptureDigestImageFixture,
	createCaptureDiscoveryRequest,
	createCaptureImageFixture,
	createCaptureSolidPicture,
	createDeclarationFixture,
	createDestinationFixture,
	createIdentityFixture,
	createLookupFixture,
	createManifestFixture,
	createReceiptFixture,
	createRecordCases,
	createRecordReport,
	createRecordRun,
	createRegistryFixture,
	createRequestFixture,
	createRunFixture,
	createSourcesFixture,
	createStampFixture,
	createVitestFixture,
	readCaptureEvidenceFailure,
	readCapturePictureColumn,
	readCaptureRejection,
	readCaptureReportFixture,
	resolveRecordPart,
	resolveRecordSources,
	validateCaptureRunFixture,
} from './setup.js'
describe('capture fixtures', () => {
	it('lists only paths the portable-path guard refuses', () => {
		expect(REFUSED_PATHS.length).toBeGreaterThan(0)
		expect(REFUSED_PATHS.filter((path) => isCapturePath(path))).toEqual([])
		expect(isCapturePath('tmp/valid/image.png')).toBe(true)
	})

	it('returns what a callback throws and undefined when it returns', () => {
		const thrown = new Error('boom')
		expect(
			captureError(() => {
				throw thrown
			}),
		).toBe(thrown)
		expect(captureError(() => 'fine')).toBeUndefined()
	})

	it('builds values the protocol guards accept', () => {
		expect(isCaptureSources(createSourcesFixture())).toBe(true)
		expect(isCaptureDestination(createDestinationFixture())).toBe(true)
		expect(isCaptureDeclaration(createDeclarationFixture())).toBe(true)
		expect(isCaptureIdentity(createIdentityFixture())).toBe(true)
		expect(isCaptureRequest(createRequestFixture())).toBe(true)
		expect(isCaptureRun(createRunFixture())).toBe(true)
		expect(isCaptureReceipt(createReceiptFixture())).toBe(true)
		expect(isCaptureRegistry(createRegistryFixture())).toBe(true)
		expect(isCaptureLookup(createLookupFixture())).toBe(true)
		expect(isCaptureStamp(createStampFixture())).toBe(true)
		expect(isCaptureManifest(createManifestFixture())).toBe(true)
	})

	it('replaces exactly the fields an override names', () => {
		expect(createDestinationFixture({ state: 'sent' })).toEqual({
			...createDestinationFixture(),
			state: 'sent',
		})
		expect(createDeclarationFixture({ eligible: false }).eligible).toBe(false)
		expect(createRequestFixture({ command: 'journey' }).command).toBe('journey')
		expect(createRunFixture({ complete: false }).complete).toBe(false)
	})

	it('builds a reporter, a run, and a receipt that agree with one another', () => {
		const report = readCaptureReport(createVitestFixture())
		expect(report.assertions.map((assertion) => assertion.case)).toEqual([FIXTURE_CASE])
		expect(() => validateCaptureRun(createRunFixture(), report, FIXTURE_PROJECT)).not.toThrow()
		expect(() => validateCaptureReceipt(createReceiptFixture(), report)).not.toThrow()
		expect(readCaptureReportFixture().assertions).toEqual(report.assertions)
		expect(() => validateCaptureRunFixture(createRunFixture())).not.toThrow()
	})

	it('captures synchronous and asynchronous refusals and brands error fixtures', async () => {
		const error = new ForeignCaptureError('foreign')
		expect(isCaptureError(error)).toBe(true)
		expect(error).toMatchObject({ name: 'CaptureError', code: 'HOST', context: undefined })
		const context = new CaptureContextFixture()
		const special = new SpecialCaptureError('special', {
			code: 'EVIDENCE',
			context: { ...context },
		})
		expect(special.context).toEqual({ file: 'frame.png' })
		const callable = createCaptureCallableContext()
		expect(callable()).toBeUndefined()
		expect(callable.file).toBe('frame.png')
		expect(
			readCaptureEvidenceFailure(() => {
				throw special
			}),
		).toBe(special)
		expect(readCaptureEvidenceFailure(() => 'ok')).toBeUndefined()
		await expect(readCaptureRejection(Promise.reject(error))).resolves.toBe(error)
		await expect(readCaptureRejection(Promise.resolve('ok'))).resolves.toBeUndefined()
	})

	it('builds solid pictures, image results, and discovery payloads deterministically', () => {
		const picture = createCaptureSolidPicture(2, 3, 42)
		expect(readCapturePictureColumn(picture, 1)).toEqual([42, 42, 42])
		const image = createCaptureImageFixture('inbox', 4, 5)
		expect(image).toMatchObject({
			entry: { state: 'inbox', file: 'tmp/captures/states/pages/inbox--light-390.png' },
			picture: { width: 4, height: 5 },
			digest: 'inbox',
		})
		expect(createCaptureDigestImageFixture('pages/a.png', 'digest-a')).toMatchObject({
			entry: { file: 'pages/a.png' },
			digest: 'digest-a',
		})
		expect(
			createCaptureDescriptionFixture({ root: '/repo' }, { name: 'p' }, { extra: undefined }),
		).toEqual({
			version: 2,
			root: '/repo',
			projects: [{ name: 'p' }],
		})
		expect(
			createCaptureDiscoveryRequest(123, ['vitest'], 'journey.config.ts', { extra: undefined }),
		).toMatchObject({
			version: 2,
			phase: 'discover',
			pid: 123,
			args: ['vitest'],
			config: 'journey.config.ts',
		})
	})

	it('resolves record fixtures and builds matching run and report snapshots', () => {
		expect(resolveRecordPart('mail-screen')).toBe('pages:mail')
		expect(() => resolveRecordPart('unknown-state')).toThrow('Unknown fixture state')
		expect(resolveRecordSources('pages:mail').own).toEqual(['src/pages/mail/**'])
		const cases = createRecordCases()
		const report = createRecordReport(cases)
		expect(readCaptureReport(report).assertions.length).toBeGreaterThan(0)
		const built = createRecordRun({
			passed: cases.map((entry) => entry.name),
			observed: ['mail-screen'],
			emitted: [],
		})
		expect(built.run.variant).toBe('light-390')
		expect(built.registry.length).toBeGreaterThan(0)
		expect(built.report.assertions.length).toBeGreaterThan(0)
	})
})
