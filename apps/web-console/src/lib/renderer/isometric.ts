import { formatIdrCompact } from '$lib/domain/ledger';
import type {
	BlueprintKind,
	CityWorld,
	CivicProject,
	FloatingSignal,
	MapLens,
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

export function screenToGrid(
	sx: number,
	sy: number,
	cam: Camera,
	canvasWidth: number,
	canvasHeight: number
): { gx: number; gy: number } | null {
	const wx = (sx - canvasWidth / 2 - cam.offsetX) / cam.scale;
	const wy = (sy - canvasHeight / 3 - cam.offsetY) / cam.scale;

	const fx = (wx / (TILE_W / 2) + wy / (TILE_H / 2)) / 2;
	const fy = (wy / (TILE_H / 2) - wx / (TILE_W / 2)) / 2;

	const gx = Math.floor(fx);
	const gy = Math.floor(fy);
	if (gx < 0 || gy < 0 || gx >= 8 || gy >= 8) return null;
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
	stroke = 'rgba(10,16,24,0.65)'
) {
	const baseBottomY = cy + TILE_H / 2 + bh / 2;
	// Left face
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

	// Right face
	ctx.beginPath();
	ctx.moveTo(cx, baseBottomY);
	ctx.lineTo(cx + bw / 2, baseBottomY - bh / 2);
	ctx.lineTo(cx + bw / 2, baseBottomY - bh / 2 - height);
	ctx.lineTo(cx, baseBottomY - height);
	ctx.closePath();
	ctx.fillStyle = rightColor;
	ctx.fill();
	ctx.stroke();

	// Top face
	drawDiamond(ctx, cx, baseBottomY - bh - height, bw, bh, topColor, stroke, 1);
}

function drawTerrainTile(
	ctx: CanvasRenderingContext2D,
	terrain: TerrainKind,
	cx: number,
	cy: number,
	lens: MapLens,
	timeSec: number,
	isHovered: boolean,
	isSelected: boolean
) {
	if (lens === 'audit') {
		const fill =
			terrain === 'canal'
				? '#0b2236'
				: terrain === 'road'
					? '#121923'
					: '#0b1017';
		drawDiamond(ctx, cx, cy, TILE_W, TILE_H, fill, 'rgba(56,189,248,0.16)', 1);
	} else {
		let fill = '#1e3329';
		let stroke = 'rgba(255,255,255,0.06)';
		if (terrain === 'road') {
			fill = '#252b34';
			stroke = 'rgba(255,255,255,0.08)';
		} else if (terrain === 'canal') {
			const pulse = Math.sin(timeSec * 2 + cx * 0.02) * 6;
			fill = `rgb(${16 + Math.round(pulse)}, ${74 + Math.round(pulse)}, 102)`;
			stroke = 'rgba(56,189,248,0.28)';
		} else if (terrain === 'park') {
			fill = '#234532';
		}

		drawDiamond(ctx, cx, cy, TILE_W, TILE_H, fill, stroke, 1);

		// Road center dash
		if (terrain === 'road') {
			ctx.strokeStyle = 'rgba(245, 196, 81, 0.35)';
			ctx.lineWidth = 1.5;
			ctx.setLineDash([4, 5]);
			ctx.beginPath();
			ctx.moveTo(cx - TILE_W * 0.2, cy + TILE_H * 0.3);
			ctx.lineTo(cx + TILE_W * 0.2, cy + TILE_H * 0.7);
			ctx.stroke();
			ctx.setLineDash([]);
		}

		// Park trees
		if (terrain === 'park') {
			for (const [ox, oy] of [
				[-12, 16],
				[10, 22],
				[0, 11]
			]) {
				ctx.fillStyle = '#3b2f2f';
				ctx.fillRect(cx + ox - 1.5, cy + oy, 3, 6);
				ctx.beginPath();
				ctx.arc(cx + ox, cy + oy - 2, 7, 0, Math.PI * 2);
				ctx.fillStyle = '#2d6a4f';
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
			isSelected ? 'rgba(245, 158, 11, 0.22)' : 'rgba(255, 255, 255, 0.1)',
			isSelected ? '#f59e0b' : '#e2e8f0',
			isSelected ? 2 : 1.25
		);
	}
}

const BLUEPRINT_PALETTE: Record<BlueprintKind, { top: string; left: string; right: string; h: number }> = {
	drainage: { top: '#3b82f6', left: '#1d4ed8', right: '#2563eb', h: 16 },
	road: { top: '#64748b', left: '#334155', right: '#475569', h: 8 },
	sanitation: { top: '#10b981', left: '#047857', right: '#059669', h: 20 },
	water: { top: '#06b6d4', left: '#0e7490', right: '#0891b2', h: 26 },
	lighting: { top: '#f59e0b', left: '#b45309', right: '#d97706', h: 14 },
	bridge: { top: '#94a3b8', left: '#475569', right: '#64748b', h: 12 },
	school: { top: '#f97316', left: '#c2410c', right: '#ea580c', h: 24 },
	clinic: { top: '#e11d48', left: '#9f1239', right: '#be123c', h: 22 }
};

function drawCivicStructure(
	ctx: CanvasRenderingContext2D,
	prj: CivicProject,
	cx: number,
	cy: number,
	lens: MapLens,
	timeSec: number
) {
	const spec = BLUEPRINT_PALETTE[prj.blueprint];

	if (lens === 'audit') {
		const barH = Math.max(14, Math.min(72, Math.round(prj.estimatedBudgetIdr / 8_000_000)));
		const isHold = prj.state === 'OnHold';
		const isDone = prj.state === 'Completed';
		const top = isHold ? '#f59e0b' : isDone ? '#22c55e' : '#38bdf8';
		const left = isHold ? '#b45309' : isDone ? '#15803d' : '#0369a1';
		const right = isHold ? '#d97706' : isDone ? '#16a34a' : '#0284c7';
		drawIsoPrism(ctx, cx, cy, 34, 17, barH, top, left, right, '#09111d');
		return;
	}

	// Blueprint / UnderReview: wireframe foundation + corner stakes
	if (prj.state === 'Proposed' || prj.state === 'UnderReview') {
		drawDiamond(
			ctx,
			cx,
			cy + 8,
			TILE_W * 0.62,
			TILE_H * 0.62,
			'rgba(56, 189, 248, 0.18)',
			'#38bdf8',
			1.5
		);
		// Quorum indicator pill right over stake
		if (prj.deliberationMode === 'MultiSigQuorum') {
			const yes = prj.votes.filter((v) => v.approve).length;
			ctx.fillStyle = '#0f172a';
			ctx.fillRect(cx - 16, cy - 8, 32, 14);
			ctx.strokeStyle = '#38bdf8';
			ctx.strokeRect(cx - 16, cy - 8, 32, 14);
			ctx.fillStyle = '#bae6fd';
			ctx.font = '600 9px monospace';
			ctx.textAlign = 'center';
			ctx.fillText(`${yes}/${prj.requiredApprovals}`, cx, cy + 2);
		}
		return;
	}

	// OnHold: Amber pulsing barrier prism
	if (prj.state === 'OnHold') {
		const flash = Math.sin(timeSec * 5) > 0;
		drawIsoPrism(
			ctx,
			cx,
			cy,
			46,
			23,
			spec.h,
			flash ? '#fbbf24' : '#d97706',
			'#92400e',
			'#b45309'
		);
		// Floating HOLD beacon
		ctx.fillStyle = '#181104';
		ctx.fillRect(cx - 22, cy - spec.h - 10, 44, 15);
		ctx.strokeStyle = '#fbbf24';
		ctx.lineWidth = 1.5;
		ctx.strokeRect(cx - 22, cy - spec.h - 10, 44, 15);
		ctx.fillStyle = '#fde047';
		ctx.font = '700 9px monospace';
		ctx.textAlign = 'center';
		ctx.fillText('HOLD!', cx, cy - spec.h + 1);
		return;
	}

	// Intermediate stages (Approved..InvoiceMatched): rising foundation or scaffolding + crane
	if (prj.state !== 'Completed') {
		const stageMap: Record<string, number> = {
			Approved: 0.25,
			Funded: 0.4,
			Procurement: 0.5,
			Contracted: 0.65,
			InProgress: 0.8,
			Verification: 0.9,
			InvoiceMatched: 0.96,
			PaymentAuthorized: 1
		};
		const progress = stageMap[prj.state] ?? 0.5;
		const h = Math.max(8, Math.round(spec.h * progress));
		drawIsoPrism(ctx, cx, cy, 44, 22, h, '#94a3b8', '#475569', '#64748b');

		// Rotating construction crane boom
		const angle = timeSec * 1.4;
		ctx.strokeStyle = '#f59e0b';
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.moveTo(cx, cy + 14 - h);
		ctx.lineTo(cx, cy - h - 10);
		ctx.lineTo(cx + Math.cos(angle) * 20, cy - h - 10 + Math.sin(angle) * 6);
		ctx.stroke();

		if (prj.state === 'InvoiceMatched') {
			ctx.fillStyle = '#052e16';
			ctx.fillRect(cx - 18, cy - h - 22, 36, 13);
			ctx.strokeStyle = '#22c55e';
			ctx.strokeRect(cx - 18, cy - h - 22, 36, 13);
			ctx.fillStyle = '#86efac';
			ctx.font = '700 8px monospace';
			ctx.textAlign = 'center';
			ctx.fillText('PAY OK', cx, cy - h - 13);
		}
		return;
	}

	// Completed Civic Buildings
	if (prj.blueprint === 'bridge') {
		drawIsoPrism(ctx, cx, cy, 62, 31, 9, '#cbd5e1', '#64748b', '#94a3b8');
	} else if (prj.blueprint === 'lighting') {
		drawIsoPrism(ctx, cx, cy, 24, 12, 8, '#334155', '#1e293b', '#475569');
		// Dual glowing street lamps
		for (const dx of [-10, 10]) {
			ctx.strokeStyle = '#cbd5e1';
			ctx.lineWidth = 2;
			ctx.beginPath();
			ctx.moveTo(cx + dx, cy + 16);
			ctx.lineTo(cx + dx, cy - 8);
			ctx.stroke();
			const glow = 0.65 + Math.sin(timeSec * 3 + dx) * 0.25;
			ctx.beginPath();
			ctx.arc(cx + dx, cy - 10, 5, 0, Math.PI * 2);
			ctx.fillStyle = `rgba(253, 224, 71, ${glow})`;
			ctx.fill();
		}
	} else if (prj.blueprint === 'water') {
		drawIsoPrism(ctx, cx - 10, cy + 2, 24, 12, 26, '#22d3ee', '#0e7490', '#0891b2');
		drawIsoPrism(ctx, cx + 11, cy + 6, 20, 10, 20, '#38bdf8', '#0369a1', '#0284c7');
	} else {
		drawIsoPrism(ctx, cx, cy, 48, 24, spec.h, spec.top, spec.left, spec.right);
		// Rooftop detail (clinic cross / solar panel)
		if (prj.blueprint === 'clinic') {
			ctx.fillStyle = '#fff';
			ctx.fillRect(cx - 5, cy + 22 - spec.h - 14, 10, 3);
			ctx.fillRect(cx - 1.5, cy + 22 - spec.h - 17.5, 3, 10);
		}
	}
}

export function renderCityCanvas(
	ctx: CanvasRenderingContext2D,
	world: CityWorld,
	cam: Camera,
	width: number,
	height: number,
	lens: MapLens,
	timeSec: number,
	hovered: { gx: number; gy: number } | null,
	selected: { gx: number; gy: number } | null
) {
	ctx.clearRect(0, 0, width, height);

	// Ambient blueprint grid backdrop
	ctx.fillStyle = lens === 'audit' ? '#05090f' : '#0b121c';
	ctx.fillRect(0, 0, width, height);

	ctx.save();
	ctx.translate(width / 2 + cam.offsetX, height / 3 + cam.offsetY);
	ctx.scale(cam.scale, cam.scale);

	// Painter's algorithm back-to-front by (x + y)
	for (let sum = 0; sum <= (world.mapSize - 1) * 2; sum++) {
		for (let gy = 0; gy < world.mapSize; gy++) {
			const gx = sum - gy;
			if (gx < 0 || gx >= world.mapSize) continue;

			const { x: cx, y: cy } = gridToIso(gx, gy);
			const isHov = hovered?.gx === gx && hovered?.gy === gy;
			const isSel = selected?.gx === gx && selected?.gy === gy;

			drawTerrainTile(ctx, world.terrain[gy][gx], cx, cy, lens, timeSec, isHov, isSel);

			const prj = world.projects.find((p) => p.gridX === gx && p.gridY === gy);
			if (prj) {
				drawCivicStructure(ctx, prj, cx, cy, lens, timeSec);
			}

			// Public need pins in Public or City lens
			const pin = world.publicPins.find((p) => p.gridX === gx && p.gridY === gy);
			if (pin && (lens === 'public' || lens === 'city')) {
				ctx.strokeStyle = '#38bdf8';
				ctx.lineWidth = 2;
				ctx.beginPath();
				ctx.moveTo(cx, cy + 16);
				ctx.lineTo(cx, cy - 6);
				ctx.stroke();
				ctx.beginPath();
				ctx.arc(cx, cy - 8, 4.5, 0, Math.PI * 2);
				ctx.fillStyle = '#38bdf8';
				ctx.fill();
			}
		}
	}

	// Animated tiny civic vehicle driving along y=3 arterial road
	const roadProgress = (timeSec * 0.55) % world.mapSize;
	const { x: vx, y: vy } = gridToIso(roadProgress, 3.35);
	ctx.fillStyle = '#f59e0b';
	ctx.fillRect(vx - 5, vy + 10, 10, 6);
	ctx.fillStyle = '#fef08a';
	ctx.fillRect(vx + 3, vy + 11, 2, 2);

	// Floating spatial signal over target parcel (auto-fades over 4s)
	if (world.lastSignal) {
		const ageMs = Date.now() - world.lastSignal.createdAtMs;
		if (ageMs < 4000) {
			const alpha = Math.max(0, 1 - ageMs / 4000);
			const lift = (ageMs / 4000) * 24;
			const { x: sx, y: sy } = gridToIso(world.lastSignal.gridX, world.lastSignal.gridY);
			ctx.save();
			ctx.globalAlpha = alpha;
			const bg =
				world.lastSignal.tone === 'ok'
					? '#052e16'
					: world.lastSignal.tone === 'warn'
						? '#422006'
						: '#450a0a';
			const bd =
				world.lastSignal.tone === 'ok'
					? '#22c55e'
					: world.lastSignal.tone === 'warn'
						? '#f59e0b'
						: '#ef4444';
			ctx.font = '600 10px monospace';
			const textW = ctx.measureText(world.lastSignal.text).width + 14;
			ctx.fillStyle = bg;
			ctx.fillRect(sx - textW / 2, sy - 38 - lift, textW, 18);
			ctx.strokeStyle = bd;
			ctx.lineWidth = 1.2;
			ctx.strokeRect(sx - textW / 2, sy - 38 - lift, textW, 18);
			ctx.fillStyle = '#f8fafc';
			ctx.textAlign = 'center';
			ctx.fillText(world.lastSignal.text, sx, sy - 26 - lift);
			ctx.restore();
		}
	}

	// Hover tooltip label on canvas (compact)
	if (hovered) {
		const prj = world.projects.find((p) => p.gridX === hovered.gx && p.gridY === hovered.gy);
		if (prj) {
			const { x: tx, y: ty } = gridToIso(hovered.gx, hovered.gy);
			const label = `${prj.title} · ${formatIdrCompact(prj.estimatedBudgetIdr)}`;
			ctx.font = '600 10px sans-serif';
			const w = ctx.measureText(label).width + 12;
			ctx.fillStyle = 'rgba(9, 14, 22, 0.9)';
			ctx.fillRect(tx - w / 2, ty - 28, w, 17);
			ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
			ctx.strokeRect(tx - w / 2, ty - 28, w, 17);
			ctx.fillStyle = '#f1f5f9';
			ctx.textAlign = 'center';
			ctx.fillText(label, tx, ty - 16);
		}
	}

	ctx.restore();
}
