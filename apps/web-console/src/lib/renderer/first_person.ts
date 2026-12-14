import { STAGE_METADATA } from '$lib/domain/catalog';
import type { CityWorld, CivicProject, TerrainKind } from '$lib/domain/types';

export interface PlayerPose {
	x: number;
	y: number;
	yaw: number; // radians: 0 = +X east, PI/2 = +Y south
	pitch: number; // small vertical look offset in pixels
}

export interface ViewBob {
	/** Vertical camera bob in pixels (positive = up). */
	y: number;
	/** Horizontal sway in pixels (positive = right). */
	x: number;
	/** Subtle roll in radians. */
	roll: number;
}

interface Vec3 {
	x: number;
	y: number;
	z: number;
}

const NEAR_Z = 0.2;
const EYE_HEIGHT = 0.42;

function toCamera(p: Vec3, pose: PlayerPose): { cx: number; cy: number; cz: number } {
	const dx = p.x - pose.x;
	const dy = p.y - pose.y;
	const cos = Math.cos(pose.yaw);
	const sin = Math.sin(pose.yaw);
	// Forward axis = (cos, sin), Right axis = (-sin, cos)
	const cz = dx * cos + dy * sin;
	const cx = -dx * sin + dy * cos;
	const cy = p.z - EYE_HEIGHT;
	return { cx, cy, cz };
}

function projectPoint(
	cam: { cx: number; cy: number; cz: number },
	w: number,
	horizonY: number
): { sx: number; sy: number } | null {
	if (cam.cz < NEAR_Z) return null;
	const fov = w * 0.78;
	return {
		sx: w / 2 + (cam.cx / cam.cz) * fov,
		sy: horizonY - (cam.cy / cam.cz) * fov
	};
}

function clipAndProjectPoly(
	pts: Vec3[],
	pose: PlayerPose,
	w: number,
	h: number,
	horizonY: number
): Array<{ sx: number; sy: number }> | null {
	const cams = pts.map((pt) => toCamera(pt, pose));
	const clipped: Array<{ cx: number; cy: number; cz: number }> = [];

	for (let i = 0; i < cams.length; i++) {
		const cur = cams[i];
		const nxt = cams[(i + 1) % cams.length];
		const curIn = cur.cz >= NEAR_Z;
		const nxtIn = nxt.cz >= NEAR_Z;

		if (curIn) clipped.push(cur);
		if (curIn !== nxtIn) {
			const t = (NEAR_Z - cur.cz) / (nxt.cz - cur.cz);
			clipped.push({
				cx: cur.cx + (nxt.cx - cur.cx) * t,
				cy: cur.cy + (nxt.cy - cur.cy) * t,
				cz: NEAR_Z
			});
		}
	}

	if (clipped.length < 3) return null;
	const out: Array<{ sx: number; sy: number }> = [];
	for (const c of clipped) {
		const p = projectPoint(c, w, horizonY);
		if (!p) return null;
		out.push(p);
	}
	return out;
}

function fillQuad(
	ctx: CanvasRenderingContext2D,
	pts: Array<{ sx: number; sy: number }> | null,
	fill: string,
	stroke?: string
) {
	if (!pts || pts.length < 3) return;
	ctx.beginPath();
	ctx.moveTo(pts[0].sx, pts[0].sy);
	for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
	ctx.closePath();
	ctx.fillStyle = fill;
	ctx.fill();
	if (stroke) {
		ctx.strokeStyle = stroke;
		ctx.lineWidth = 1;
		ctx.stroke();
	}
}

function terrainColor(t: TerrainKind, gx: number, gy: number, timeSec: number): string {
	if (t === 'road') return '#27303c';
	if (t === 'canal') {
		const wave = Math.sin(timeSec * 2.2 + gx * 0.8) * 10;
		return `rgb(${16 + Math.round(wave)}, ${88 + Math.round(wave)}, 125)`;
	}
	if (t === 'park') return '#234a35';
	return (gx + gy) % 2 === 0 ? '#1b3126' : '#1e372b';
}

const BP_COLORS: Record<string, { front: string; side: string; roof: string; h: number }> = {
	water: { front: '#0891b2', side: '#0e7490', roof: '#22d3ee', h: 0.95 },
	clinic: { front: '#e2e8f0', side: '#cbd5e1', roof: '#f8fafc', h: 0.78 },
	school: { front: '#ea580c', side: '#c2410c', roof: '#fb923c', h: 0.8 },
	sanitation: { front: '#059669', side: '#047857', roof: '#34d399', h: 0.65 },
	drainage: { front: '#2563eb', side: '#1d4ed8', roof: '#60a5fa', h: 0.55 },
	lighting: { front: '#475569', side: '#334155', roof: '#f59e0b', h: 0.45 },
	bridge: { front: '#94a3b8', side: '#64748b', roof: '#cbd5e1', h: 0.25 },
	road: { front: '#475569', side: '#334155', roof: '#64748b', h: 0.35 }
};

function draw3dBox(
	ctx: CanvasRenderingContext2D,
	x0: number,
	y0: number,
	x1: number,
	y1: number,
	z0: number,
	z1: number,
	pose: PlayerPose,
	w: number,
	h: number,
	horizonY: number,
	colors: { front: string; side: string; roof: string },
	stroke = 'rgba(8,12,18,0.6)'
) {
	const faces: Array<{ verts: Vec3[]; fill: string; center: Vec3 }> = [
		{
			// North (-Y)
			verts: [
				{ x: x0, y: y0, z: z0 },
				{ x: x1, y: y0, z: z0 },
				{ x: x1, y: y0, z: z1 },
				{ x: x0, y: y0, z: z1 }
			],
			fill: colors.front,
			center: { x: (x0 + x1) / 2, y: y0, z: (z0 + z1) / 2 }
		},
		{
			// South (+Y)
			verts: [
				{ x: x1, y: y1, z: z0 },
				{ x: x0, y: y1, z: z0 },
				{ x: x0, y: y1, z: z1 },
				{ x: x1, y: y1, z: z1 }
			],
			fill: colors.front,
			center: { x: (x0 + x1) / 2, y: y1, z: (z0 + z1) / 2 }
		},
		{
			// West (-X)
			verts: [
				{ x: x0, y: y1, z: z0 },
				{ x: x0, y: y0, z: z0 },
				{ x: x0, y: y0, z: z1 },
				{ x: x0, y: y1, z: z1 }
			],
			fill: colors.side,
			center: { x: x0, y: (y0 + y1) / 2, z: (z0 + z1) / 2 }
		},
		{
			// East (+X)
			verts: [
				{ x: x1, y: y0, z: z0 },
				{ x: x1, y: y1, z: z0 },
				{ x: x1, y: y1, z: z1 },
				{ x: x1, y: y0, z: z1 }
			],
			fill: colors.side,
			center: { x: x1, y: (y0 + y1) / 2, z: (z0 + z1) / 2 }
		},
		{
			// Roof
			verts: [
				{ x: x0, y: y0, z: z1 },
				{ x: x1, y: y0, z: z1 },
				{ x: x1, y: y1, z: z1 },
				{ x: x0, y: y1, z: z1 }
			],
			fill: colors.roof,
			center: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: z1 }
		}
	];

	faces.sort((a, b) => {
		const da = Math.hypot(a.center.x - pose.x, a.center.y - pose.y);
		const db = Math.hypot(b.center.x - pose.x, b.center.y - pose.y);
		return db - da;
	});

	for (const f of faces) {
		const proj = clipAndProjectPoly(f.verts, pose, w, h, horizonY);
		fillQuad(ctx, proj, f.fill, stroke);
	}
}

export function findTargetedParcel(
	world: CityWorld,
	pose: PlayerPose
): { gx: number; gy: number; project?: CivicProject } | null {
	const cos = Math.cos(pose.yaw);
	const sin = Math.sin(pose.yaw);
	for (let dist = 0.6; dist <= 2.6; dist += 0.25) {
		const gx = Math.floor(pose.x + cos * dist);
		const gy = Math.floor(pose.y + sin * dist);
		if (gx < 0 || gy < 0 || gx >= world.mapSize || gy >= world.mapSize) return null;
		const project = world.projects.find((p) => p.gridX === gx && p.gridY === gy);
		if (project) return { gx, gy, project };
	}
	const fx = Math.floor(pose.x + cos * 1.4);
	const fy = Math.floor(pose.y + sin * 1.4);
	if (fx >= 0 && fy >= 0 && fx < world.mapSize && fy < world.mapSize) {
		return { gx: fx, gy: fy };
	}
	return null;
}

export function renderFirstPersonStreet(
	ctx: CanvasRenderingContext2D,
	world: CityWorld,
	pose: PlayerPose,
	w: number,
	h: number,
	timeSec: number,
	bob: ViewBob = { x: 0, y: 0, roll: 0 }
) {
	const horizonY = h * 0.46 + pose.pitch;
	// World horizon carries the head-bob offset; the sky/ground base plates are painted in
	// screen space first so the rotated bob transform can never expose blank canvas corners.
	const worldHorizonY = horizonY + bob.y;

	// Sky gradient covers the whole canvas (no rotating fill → no corner gaps)
	const sky = ctx.createLinearGradient(0, 0, 0, Math.max(80, horizonY));
	sky.addColorStop(0, '#070c14');
	sky.addColorStop(0.65, '#101d2f');
	sky.addColorStop(1, '#1c3048');
	ctx.fillStyle = sky;
	ctx.fillRect(0, 0, w, h);

	// Ground horizon base, drawn well past the bottom edge to stay covered under roll
	ctx.fillStyle = '#121f19';
	ctx.fillRect(0, Math.max(0, horizonY), w, h + 8);

	ctx.save();
	if (bob.x !== 0 || bob.y !== 0 || bob.roll !== 0) {
		ctx.translate(w / 2 + bob.x, h / 2 + bob.y);
		ctx.rotate(bob.roll);
		ctx.translate(-(w / 2), -(h / 2));
	}

	// Sort all tiles far-to-near for clean painter visibility
	const tiles: Array<{ gx: number; gy: number; dist: number }> = [];
	for (let gy = 0; gy < world.mapSize; gy++) {
		for (let gx = 0; gx < world.mapSize; gx++) {
			const dx = gx + 0.5 - pose.x;
			const dy = gy + 0.5 - pose.y;
			tiles.push({ gx, gy, dist: dx * dx + dy * dy });
		}
	}
	tiles.sort((a, b) => b.dist - a.dist);

	const prjMap = new Map<string, CivicProject>();
	for (const p of world.projects) prjMap.set(`${p.gridX},${p.gridY}`, p);

	// 1. Ground tiles + road dashes
	for (const { gx, gy } of tiles) {
		const t = world.terrain[gy][gx];
		const quad = clipAndProjectPoly(
			[
				{ x: gx, y: gy, z: 0 },
				{ x: gx + 1, y: gy, z: 0 },
				{ x: gx + 1, y: gy + 1, z: 0 },
				{ x: gx, y: gy + 1, z: 0 }
			],
			pose,
			w,
			h,
			worldHorizonY
		);
		fillQuad(ctx, quad, terrainColor(t, gx, gy, timeSec), 'rgba(255,255,255,0.04)');

		if (t === 'road') {
			const dash = clipAndProjectPoly(
				[
					{ x: gx + 0.44, y: gy + 0.44, z: 0.01 },
					{ x: gx + 0.56, y: gy + 0.44, z: 0.01 },
					{ x: gx + 0.56, y: gy + 0.56, z: 0.01 },
					{ x: gx + 0.44, y: gy + 0.56, z: 0.01 }
				],
				pose,
				w,
				h,
				worldHorizonY
			);
			fillQuad(ctx, dash, 'rgba(245, 196, 81, 0.5)');
		}
	}

	// 2. 3D Buildings, Walkers & Floating Beacons (far-to-near)
	for (const { gx, gy } of tiles) {
		const p = prjMap.get(`${gx},${gy}`);
		if (!p) continue;

		const palette = BP_COLORS[p.blueprint] ?? BP_COLORS.road;
		if (p.state === 'Proposed' || p.state === 'UnderReview') {
			draw3dBox(ctx, gx + 0.16, gy + 0.16, gx + 0.84, gy + 0.84, 0, 0.08, pose, w, h, worldHorizonY, {
				front: 'rgba(56,189,248,0.35)',
				side: 'rgba(14,165,233,0.3)',
				roof: 'rgba(56,189,248,0.22)'
			});
			continue;
		}

		const isHold = p.state === 'OnHold' || !!p.dilemma;
		const frac = p.state === 'Completed' ? 1 : STAGE_METADATA[p.state].fraction;
		const bh = Math.max(0.18, palette.h * frac);
		const colors = isHold
			? {
					front: Math.sin(timeSec * 5) > 0 ? '#d97706' : '#b45309',
					side: '#92400e',
					roof: '#fbbf24'
				}
			: p.state === 'Completed'
				? palette
				: { front: '#64748b', side: '#475569', roof: '#94a3b8' };

		const pad = p.blueprint === 'bridge' ? 0.05 : 0.16;
		draw3dBox(ctx, gx + pad, gy + pad, gx + 1 - pad, gy + 1 - pad, 0, bh, pose, w, h, worldHorizonY, colors);

		// Label hovering cleanly above structure in 3D space
		const topCam = toCamera({ x: gx + 0.5, y: gy + 0.5, z: bh + 0.28 }, pose);
		const lblPos = projectPoint(topCam, w, worldHorizonY);
		if (lblPos && topCam.cz < 6.5) {
			const tag = isHold ? `HOLD! ${p.title}` : p.title;
			ctx.font = '700 11px sans-serif';
			const tw = ctx.measureText(tag).width + 14;
			ctx.fillStyle = isHold ? 'rgba(69, 26, 3, 0.92)' : 'rgba(9, 14, 22, 0.85)';
			ctx.fillRect(lblPos.sx - tw / 2, lblPos.sy - 10, tw, 20);
			ctx.strokeStyle = isHold ? '#fbbf24' : 'rgba(148,163,184,0.35)';
			ctx.strokeRect(lblPos.sx - tw / 2, lblPos.sy - 10, tw, 20);
			ctx.fillStyle = isHold ? '#fde047' : '#f8fafc';
			ctx.textAlign = 'center';
			ctx.fillText(tag, lblPos.sx, lblPos.sy + 4);
		}
	}

	// 3. Road walkers in 3D
	for (const wk of world.walkers) {
		const col =
			wk.kind === 'truck'
				? { front: '#f59e0b', side: '#d97706', roof: '#fbbf24' }
				: wk.kind === 'inspector'
					? { front: '#fde047', side: '#eab308', roof: '#fef08a' }
					: { front: '#e2e8f0', side: '#94a3b8', roof: '#f8fafc' };
		const sz = wk.kind === 'truck' ? 0.12 : 0.05;
		const ht = wk.kind === 'truck' ? 0.22 : 0.28;
		draw3dBox(ctx, wk.x - sz, wk.y - sz, wk.x + sz, wk.y + sz, 0, ht, pose, w, h, worldHorizonY, col);
	}

	ctx.restore();
	// Crisp center reticle (screen-fixed, not affected by head bob)
	ctx.strokeStyle = 'rgba(248, 250, 252, 0.65)';
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.arc(w / 2, h / 2, 4, 0, Math.PI * 2);
	ctx.stroke();
}
