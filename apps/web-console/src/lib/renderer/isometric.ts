import { STAGE_METADATA } from '$lib/domain/catalog';
import { formatIdrCompact } from '$lib/domain/ledger';
import type {
	BlueprintKind,
	CityWorld,
	CivicProject,
	MapLens,
	PublicNeedPin,
	TerrainKind
} from '$lib/domain/types';

export interface Camera {
	offsetX: number;
	offsetY: number;
	scale: number;
}

export const TILE_W = 88;
export const TILE_H = 44;

export function gridToIso(gx: number, gy: number): { x: number; y: number } {
	return {
		x: (gx - gy) * (TILE_W / 2),
		y: (gx + gy) * (TILE_H / 2)
	};
}

export function clampCamera(cam: Camera): Camera {
	const scale = Math.max(0.55, Math.min(2.2, cam.scale));
	const maxX = Math.round(420 * scale);
	const maxY = Math.round(300 * scale);
	return {
		scale,
		offsetX: Math.max(-maxX, Math.min(maxX, cam.offsetX)),
		offsetY: Math.max(-maxY, Math.min(maxY, cam.offsetY))
	};
}

export function buildParcelIndex(world: CityWorld): Map<string, CivicProject> {
	const map = new Map<string, CivicProject>();
	for (const p of world.projects) map.set(`${p.gridX},${p.gridY}`, p);
	return map;
}

export function screenToGrid(
	sx: number,
	sy: number,
	cam: Camera,
	canvasWidth: number,
	canvasHeight: number,
	world: CityWorld,
	prjMap: Map<string, CivicProject>
): { gx: number; gy: number } | null {
	const wx = (sx - canvasWidth / 2 - cam.offsetX) / cam.scale;
	const wy = (sy - canvasHeight / 3 - cam.offsetY) / cam.scale;

	// Height-aware front-to-back diagonal scan using O(1) parcel map (zero allocations)
	for (let sum = (world.mapSize - 1) * 2; sum >= 0; sum--) {
		for (let gy = 0; gy < world.mapSize; gy++) {
			const gx = sum - gy;
			if (gx < 0 || gx >= world.mapSize) continue;
			const p = prjMap.get(`${gx},${gy}`);
			if (!p) continue;
			const { x: cx, y: cy } = gridToIso(gx, gy);
			const bpHeight = BLUEPRINT_COLORS[p.blueprint].h;
			const halfW = p.blueprint === 'bridge' ? 33 : 24;
			const h =
				p.state === 'Completed'
					? bpHeight
					: Math.max(8, Math.round(bpHeight * STAGE_METADATA[p.state].fraction));
			if (wx >= cx - halfW && wx <= cx + halfW && wy >= cy + 16 - h && wy <= cy + TILE_H * 0.88) {
				return { gx, gy };
			}
		}
	}

	const fx = (wx / (TILE_W / 2) + wy / (TILE_H / 2)) / 2;
	const fy = (wy / (TILE_H / 2) - wx / (TILE_W / 2)) / 2;
	const gx = Math.floor(fx);
	const gy = Math.floor(fy);
	if (gx < 0 || gy < 0 || gx >= world.mapSize || gy >= world.mapSize) return null;
	return { gx, gy };
}

function drawDiamond(
	ctx: CanvasRenderingContext2D,
	cx: number,
	cy: number,
	w: number,
	h: number,
	fill: string,
	stroke?: string,
	lineWidth = 1
) {
	ctx.beginPath();
	ctx.moveTo(cx, cy);
	ctx.lineTo(cx + w / 2, cy + h / 2);
	ctx.lineTo(cx, cy + h);
	ctx.lineTo(cx - w / 2, cy + h / 2);
	ctx.closePath();
	ctx.fillStyle = fill;
	ctx.fill();
	if (stroke) {
		ctx.strokeStyle = stroke;
		ctx.lineWidth = lineWidth;
		ctx.stroke();
	}
}

function drawIsoPrism(
	ctx: CanvasRenderingContext2D,
	cx: number,
	cy: number,
	bw: number,
	bh: number,
	height: number,
	topColor: string,
	leftColor: string,
	rightColor: string,
	stroke = 'rgba(10,16,24,0.6)'
) {
	const baseBottomY = cy + TILE_H / 2 + bh / 2;
	ctx.beginPath();
	ctx.moveTo(cx - bw / 2, baseBottomY - bh / 2);
	ctx.lineTo(cx, baseBottomY);
	ctx.lineTo(cx, baseBottomY - height);
	ctx.lineTo(cx - bw / 2, baseBottomY - bh / 2 - height);
	ctx.closePath();
	ctx.fillStyle = leftColor;
	ctx.fill();
	ctx.strokeStyle = stroke;
	ctx.lineWidth = 1;
	ctx.stroke();

	ctx.beginPath();
	ctx.moveTo(cx, baseBottomY);
	ctx.lineTo(cx + bw / 2, baseBottomY - bh / 2);
	ctx.lineTo(cx + bw / 2, baseBottomY - bh / 2 - height);
	ctx.lineTo(cx, baseBottomY - height);
	ctx.closePath();
	ctx.fillStyle = rightColor;
	ctx.fill();
	ctx.stroke();

	drawDiamond(ctx, cx, baseBottomY - bh - height, bw, bh, topColor, stroke, 1);
}

function drawTerrainTile(
	ctx: CanvasRenderingContext2D,
	terrain: TerrainKind,
	gx: number,
	gy: number,
	world: CityWorld,
	cx: number,
	cy: number,
	lens: MapLens,
	timeSec: number,
	isHovered: boolean,
	isSelected: boolean
) {
	if (lens === 'audit') {
		const fill = terrain === 'canal' ? '#0b2236' : terrain === 'road' ? '#121923' : '#0b1017';
		drawDiamond(ctx, cx, cy, TILE_W, TILE_H, fill, 'rgba(56,189,248,0.14)', 1);
	} else {
		let fill = (gx + gy) % 2 === 0 ? '#1d352a' : '#203a2e';
		let stroke = 'rgba(255,255,255,0.05)';
		if (terrain === 'road') {
			fill = '#2a323d';
			stroke = 'rgba(148,163,184,0.14)';
		} else if (terrain === 'canal') {
			const wave = Math.sin(timeSec * 2 + gx * 0.7) * 8;
			fill = `rgb(${15 + Math.round(wave)}, ${82 + Math.round(wave)}, 114)`;
			stroke = 'rgba(56,189,248,0.28)';
		} else if (terrain === 'park') {
			fill = '#254a36';
		}

		drawDiamond(ctx, cx, cy, TILE_W, TILE_H, fill, stroke, 1);

		if (terrain === 'road') {
			// Continuous lane dashes along connected N-S and E-W roads
			const hasEast = world.terrain[gy]?.[gx + 1] === 'road';
			const hasSouth = world.terrain[gy + 1]?.[gx] === 'road';
			ctx.strokeStyle = 'rgba(245, 196, 81, 0.42)';
			ctx.lineWidth = 1.5;
			ctx.setLineDash([4, 5]);
			if (hasEast || world.terrain[gy]?.[gx - 1] === 'road') {
				ctx.beginPath();
				ctx.moveTo(cx - TILE_W * 0.25, cy + TILE_H * 0.37);
				ctx.lineTo(cx + TILE_W * 0.25, cy + TILE_H * 0.63);
				ctx.stroke();
			}
			if (hasSouth || world.terrain[gy - 1]?.[gx] === 'road') {
				ctx.beginPath();
				ctx.moveTo(cx + TILE_W * 0.25, cy + TILE_H * 0.37);
				ctx.lineTo(cx - TILE_W * 0.25, cy + TILE_H * 0.63);
				ctx.stroke();
			}
			ctx.setLineDash([]);
		}

		if (terrain === 'park') {
			for (const [ox, oy] of [
				[-12, 16],
				[11, 22],
				[0, 10]
			]) {
				ctx.fillStyle = '#47362b';
				ctx.fillRect(cx + ox - 1.5, cy + oy, 3, 6);
				ctx.beginPath();
				ctx.arc(cx + ox, cy + oy - 2, 7.5, 0, Math.PI * 2);
				ctx.fillStyle = '#2f7a55';
				ctx.fill();
			}
		}
	}

	if (isHovered || isSelected) {
		drawDiamond(
			ctx,
			cx,
			cy,
			TILE_W - 2,
			TILE_H - 1,
			isSelected ? 'rgba(245, 158, 11, 0.24)' : 'rgba(255, 255, 255, 0.11)',
			isSelected ? '#f59e0b' : '#f8fafc',
			isSelected ? 2 : 1.25
		);
	}
}

const BLUEPRINT_COLORS: Record<BlueprintKind, { top: string; left: string; right: string; h: number }> = {
	drainage: { top: '#3b82f6', left: '#1d4ed8', right: '#2563eb', h: 16 },
	road: { top: '#64748b', left: '#334155', right: '#475569', h: 10 },
	sanitation: { top: '#10b981', left: '#047857', right: '#059669', h: 18 },
	water: { top: '#06b6d4', left: '#0e7490', right: '#0891b2', h: 28 },
	lighting: { top: '#f59e0b', left: '#b45309', right: '#d97706', h: 12 },
	bridge: { top: '#cbd5e1', left: '#64748b', right: '#94a3b8', h: 10 },
	school: { top: '#fb923c', left: '#c2410c', right: '#ea580c', h: 22 },
	clinic: { top: '#f8fafc', left: '#cbd5e1', right: '#e2e8f0', h: 22 }
};

function drawCivicStructure(
	ctx: CanvasRenderingContext2D,
	prj: CivicProject,
	cx: number,
	cy: number,
	lens: MapLens,
	timeSec: number
) {
	const spec = BLUEPRINT_COLORS[prj.blueprint];

	if (lens === 'audit') {
		const barH = Math.max(16, Math.min(72, Math.round(prj.estimatedBudgetIdr / 7_500_000)));
		const isHold = prj.state === 'OnHold' || !!prj.dilemma;
		const isDone = prj.state === 'Completed';
		const top = isHold ? '#f59e0b' : isDone ? '#22c55e' : '#38bdf8';
		const left = isHold ? '#b45309' : isDone ? '#15803d' : '#0369a1';
		const right = isHold ? '#d97706' : isDone ? '#16a34a' : '#0284c7';
		drawIsoPrism(ctx, cx, cy, 34, 17, barH, top, left, right, '#09111d');
		return;
	}

	if (prj.state === 'Proposed' || prj.state === 'UnderReview') {
		drawDiamond(ctx, cx, cy + 8, TILE_W * 0.62, TILE_H * 0.62, 'rgba(56, 189, 248, 0.2)', '#38bdf8', 1.6);
		// Corner survey stakes
		for (const [sx, sy] of [
			[-18, 22],
			[18, 22],
			[0, 12]
		]) {
			ctx.fillStyle = '#38bdf8';
			ctx.fillRect(cx + sx - 1, cy + sy - 8, 2, 8);
		}
		return;
	}

	if (prj.state === 'OnHold' || prj.dilemma) {
		const pulse = Math.sin(timeSec * 5) > 0;
		drawIsoPrism(ctx, cx, cy, 46, 23, spec.h, pulse ? '#fbbf24' : '#d97706', '#92400e', '#b45309');
		ctx.fillStyle = '#1a1103';
		ctx.fillRect(cx - 26, cy - spec.h - 12, 52, 16);
		ctx.strokeStyle = '#fbbf24';
		ctx.lineWidth = 1.5;
		ctx.strokeRect(cx - 26, cy - spec.h - 12, 52, 16);
		ctx.fillStyle = '#fde047';
		ctx.font = '700 10px monospace';
		ctx.textAlign = 'center';
		ctx.fillText(prj.state === 'OnHold' ? 'HOLD!' : 'ALERT', cx, cy - spec.h);
		return;
	}

	if (prj.state !== 'Completed') {
		const frac = STAGE_METADATA[prj.state].fraction;
		const h = Math.max(10, Math.round(spec.h * frac));
		drawIsoPrism(ctx, cx, cy, 44, 22, h, '#94a3b8', '#475569', '#64748b');

		const angle = timeSec * 1.4;
		ctx.strokeStyle = '#f59e0b';
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.moveTo(cx, cy + 14 - h);
		ctx.lineTo(cx, cy - h - 12);
		ctx.lineTo(cx + Math.cos(angle) * 20, cy - h - 12 + Math.sin(angle) * 6);
		ctx.stroke();

		if (prj.state === 'InvoiceMatched') {
			ctx.fillStyle = '#052e16';
			ctx.fillRect(cx - 24, cy - h - 24, 48, 15);
			ctx.strokeStyle = '#22c55e';
			ctx.strokeRect(cx - 24, cy - h - 24, 48, 15);
			ctx.fillStyle = '#86efac';
			ctx.font = '700 9px monospace';
			ctx.textAlign = 'center';
			ctx.fillText('PAY OK', cx, cy - h - 13);
		}
		return;
	}

	// Per-blueprint silhouettes
	switch (prj.blueprint) {
		case 'bridge':
			drawIsoPrism(ctx, cx, cy, 66, 33, 9, '#cbd5e1', '#64748b', '#94a3b8');
			break;
		case 'lighting':
			drawIsoPrism(ctx, cx, cy, 24, 12, 7, '#334155', '#1e293b', '#475569');
			for (const dx of [-11, 11]) {
				ctx.strokeStyle = '#cbd5e1';
				ctx.lineWidth = 2;
				ctx.beginPath();
				ctx.moveTo(cx + dx, cy + 16);
				ctx.lineTo(cx + dx, cy - 10);
				ctx.stroke();
				const glow = 0.65 + Math.sin(timeSec * 3 + dx) * 0.25;
				ctx.beginPath();
				ctx.arc(cx + dx, cy - 12, 5.5, 0, Math.PI * 2);
				ctx.fillStyle = `rgba(253, 224, 71, ${glow})`;
				ctx.fill();
			}
			break;
		case 'water':
			drawIsoPrism(ctx, cx - 10, cy + 2, 24, 12, 28, '#22d3ee', '#0e7490', '#0891b2');
			drawIsoPrism(ctx, cx + 11, cy + 6, 22, 11, 22, '#38bdf8', '#0369a1', '#0284c7');
			break;
		case 'school':
			drawIsoPrism(ctx, cx, cy, 48, 24, 16, '#fed7aa', '#c2410c', '#ea580c');
			drawIsoPrism(ctx, cx, cy - 16, 36, 18, 9, '#fb923c', '#9a3412', '#c2410c');
			break;
		case 'clinic':
			drawIsoPrism(ctx, cx, cy, 48, 24, 20, '#f8fafc', '#cbd5e1', '#e2e8f0');
			ctx.fillStyle = '#e11d48';
			ctx.fillRect(cx - 6, cy - 10, 12, 3.5);
			ctx.fillRect(cx - 1.75, cy - 14.25, 3.5, 12);
			break;
		case 'sanitation':
			drawIsoPrism(ctx, cx - 8, cy + 4, 24, 12, 18, '#34d399', '#047857', '#059669');
			drawIsoPrism(ctx, cx + 10, cy + 2, 22, 11, 14, '#10b981', '#065f46', '#047857');
			break;
		default:
			drawIsoPrism(ctx, cx, cy, 46, 23, spec.h, spec.top, spec.left, spec.right);
	}
}

export function renderCityCanvas(
	ctx: CanvasRenderingContext2D,
	world: CityWorld,
	prjMap: Map<string, CivicProject>,
	cam: Camera,
	width: number,
	height: number,
	lens: MapLens,
	timeSec: number,
	hovered: { gx: number; gy: number } | null,
	selected: { gx: number; gy: number } | null
) {
	ctx.clearRect(0, 0, width, height);
	ctx.fillStyle = lens === 'audit' ? '#05090f' : '#0b121c';
	ctx.fillRect(0, 0, width, height);

	const pinMap = new Map<string, PublicNeedPin>();
	for (const pin of world.publicPins) {
		const k = `${pin.gridX},${pin.gridY}`;
		if (!pinMap.has(k)) pinMap.set(k, pin);
	}

	ctx.save();
	ctx.translate(width / 2 + cam.offsetX, height / 3 + cam.offsetY);
	ctx.scale(cam.scale, cam.scale);

	for (let sum = 0; sum <= (world.mapSize - 1) * 2; sum++) {
		for (let gy = 0; gy < world.mapSize; gy++) {
			const gx = sum - gy;
			if (gx < 0 || gx >= world.mapSize) continue;
			const key = `${gx},${gy}`;
			const { x: cx, y: cy } = gridToIso(gx, gy);

			drawTerrainTile(
				ctx,
				world.terrain[gy][gx],
				gx,
				gy,
				world,
				cx,
				cy,
				lens,
				timeSec,
				hovered?.gx === gx && hovered?.gy === gy,
				selected?.gx === gx && selected?.gy === gy
			);

			const prj = prjMap.get(key);
			if (prj) drawCivicStructure(ctx, prj, cx, cy, lens, timeSec);

			const pin = pinMap.get(key);
			if (pin && (lens === 'public' || lens === 'city')) {
				ctx.strokeStyle = '#38bdf8';
				ctx.lineWidth = 2;
				ctx.beginPath();
				ctx.moveTo(cx, cy + 16);
				ctx.lineTo(cx, cy - 6);
				ctx.stroke();
				ctx.beginPath();
				ctx.arc(cx, cy - 8, 5, 0, Math.PI * 2);
				ctx.fillStyle = '#38bdf8';
				ctx.fill();
			}
		}
	}

	// Render road walkers (trucks, citizens, inspector)
	for (const w of world.walkers) {
		const { x: wx, y: wy } = gridToIso(w.x, w.y);
		if (w.kind === 'truck') {
			ctx.fillStyle = '#f59e0b';
			ctx.fillRect(wx - 5, wy + 10, 11, 6);
			ctx.fillStyle = '#fef08a';
			ctx.fillRect(wx + 3, wy + 11, 2, 2);
		} else {
			ctx.beginPath();
			ctx.arc(wx, wy + 12, 3, 0, Math.PI * 2);
			ctx.fillStyle = w.kind === 'inspector' ? '#fbbf24' : '#e2e8f0';
			ctx.fill();
		}
	}

	// Render floating signals above tiles
	for (const sig of world.signals) {
		const age = world.tick - sig.createdAtTick;
		if (age > 12) continue;
		const { x: sx, y: sy } = gridToIso(sig.gridX, sig.gridY);
		const lift = age * 2;
		const alpha = Math.max(0.2, 1 - age / 12);
		ctx.save();
		ctx.globalAlpha = alpha;
		ctx.font = '600 11px sans-serif';
		const tw = ctx.measureText(sig.text).width + 14;
		ctx.fillStyle = sig.tone === 'ok' ? '#052e16' : sig.tone === 'warn' ? '#422006' : '#450a0a';
		ctx.fillRect(sx - tw / 2, sy - 36 - lift, tw, 20);
		ctx.strokeStyle = sig.tone === 'ok' ? '#22c55e' : sig.tone === 'warn' ? '#f59e0b' : '#ef4444';
		ctx.lineWidth = 1.2;
		ctx.strokeRect(sx - tw / 2, sy - 36 - lift, tw, 20);
		ctx.fillStyle = '#f8fafc';
		ctx.textAlign = 'center';
		ctx.fillText(sig.text, sx, sy - 22 - lift);
		ctx.restore();
	}

	// Hover tooltip
	if (hovered) {
		const prj = prjMap.get(`${hovered.gx},${hovered.gy}`);
		if (prj) {
			const { x: tx, y: ty } = gridToIso(hovered.gx, hovered.gy);
			const label = `${prj.title} · ${formatIdrCompact(prj.estimatedBudgetIdr)}`;
			ctx.font = '600 11px sans-serif';
			const w = ctx.measureText(label).width + 14;
			ctx.fillStyle = 'rgba(9, 14, 22, 0.92)';
			ctx.fillRect(tx - w / 2, ty - 28, w, 19);
			ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
			ctx.strokeRect(tx - w / 2, ty - 28, w, 19);
			ctx.fillStyle = '#f8fafc';
			ctx.textAlign = 'center';
			ctx.fillText(label, tx, ty - 15);
		}
	}

	ctx.restore();
}
