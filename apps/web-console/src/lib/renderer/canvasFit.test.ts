import { describe, expect, test } from 'bun:test';
import { computeCanvasFit, MAX_CANVAS_DPR } from './canvasFit';

describe('canvas backing-store fit', () => {
	test('keeps the CSS box and rounds the device-pixel backing store', () => {
		expect(computeCanvasFit(390.4, 844.6, 2)).toEqual({
			dpr: 2,
			cssWidth: 390.4,
			cssHeight: 844.6,
			pixelWidth: 781,
			pixelHeight: 1689
		});
	});

	test('clamps DPR-3 phones to the shared cap', () => {
		expect(MAX_CANVAS_DPR).toBe(2);
		expect(computeCanvasFit(320, 640, 3).pixelWidth).toBe(640);
		expect(computeCanvasFit(320, 640, 3).dpr).toBe(2);
	});

	test('floors sub-1 DPR and degenerate boxes at one device pixel', () => {
		const fit = computeCanvasFit(0, 0, 0);
		expect(fit.dpr).toBe(1);
		expect(fit.pixelWidth).toBe(1);
		expect(fit.pixelHeight).toBe(1);
	});
});
