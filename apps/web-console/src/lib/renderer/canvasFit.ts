/**
 * Canvas backing-store sizing shared by the 2D fallback renderers (CityCanvas / FirstPersonCanvas).
 *
 * The CSS box owns layout; the backing store is CSS size x clamped DPR, and the 2D transform is
 * reset to CSS pixels so every draw call works in layout units regardless of screen density.
 */

/** DPR cap: DPR-3 phones would otherwise pay ~2.25x the fill cost for no visible sharpness win. */
export const MAX_CANVAS_DPR = 2;

export interface CanvasFit {
	/** Effective device-pixel ratio applied to the backing store. */
	dpr: number;
	/** CSS-pixel size used for draw calls after `setTransform`. */
	cssWidth: number;
	cssHeight: number;
	/** Backing-store size in device pixels. */
	pixelWidth: number;
	pixelHeight: number;
}

/** Pure fit math: `(css box, device DPR) -> backing-store pixels + effective DPR`. */
export function computeCanvasFit(
	cssWidth: number,
	cssHeight: number,
	devicePixelRatio: number,
	maxDpr: number = MAX_CANVAS_DPR
): CanvasFit {
	const width = Math.max(0, cssWidth);
	const height = Math.max(0, cssHeight);
	const dpr = Math.min(Math.max(devicePixelRatio || 1, 1), Math.max(maxDpr, 1));
	return {
		dpr,
		cssWidth: width,
		cssHeight: height,
		pixelWidth: Math.max(1, Math.round(width * dpr)),
		pixelHeight: Math.max(1, Math.round(height * dpr))
	};
}

/**
 * Re-sizes the backing store only when the rounded size changed (setting canvas.width clears the
 * bitmap), then resets the transform to CSS pixels. Returns the fit so callers pass `cssWidth` /
 * `cssHeight` to their renderer instead of re-measuring.
 */
export function applyCanvasFit(
	canvas: HTMLCanvasElement,
	ctx: CanvasRenderingContext2D,
	devicePixelRatio: number,
	maxDpr: number = MAX_CANVAS_DPR
): CanvasFit {
	const rect = canvas.getBoundingClientRect();
	const fit = computeCanvasFit(rect.width, rect.height, devicePixelRatio, maxDpr);
	if (canvas.width !== fit.pixelWidth || canvas.height !== fit.pixelHeight) {
		canvas.width = fit.pixelWidth;
		canvas.height = fit.pixelHeight;
	}
	ctx.setTransform(fit.dpr, 0, 0, fit.dpr, 0, 0);
	return fit;
}
