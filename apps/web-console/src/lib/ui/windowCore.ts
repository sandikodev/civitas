/**
 * Pure, framework-free window + modal state logic (UI_SPATIAL_AND_3D_SPEC.md §1-3).
 * Every function is a deterministic reducer `(state, ...args) => state`, so it is unit-testable
 * under `bun test` without Svelte's rune compiler. `windowManager.svelte.ts` wraps it in `$state`.
 */

export type WindowId = 'parcel' | 'cases' | 'audit' | 'treasury' | 'policy' | 'catalog' | 'ocds' | 'pin';

export const WINDOW_IDS: readonly WindowId[] = [
	'parcel',
	'cases',
	'audit',
	'treasury',
	'policy',
	'catalog',
	'ocds',
	'pin'
];

export type Breakpoint = 'desktop' | 'tablet' | 'mobile';
export type Dock = 'left' | 'right' | 'bottom';
export type SheetStop = 'peek' | 'half' | 'full';
export type LensName = 'city' | 'audit' | 'public' | 'street';

export interface Rect {
	x: number;
	y: number;
	w: number;
	h: number;
}

export interface WinState extends Rect {
	id: WindowId;
	open: boolean;
	collapsed: boolean;
	pinned: boolean;
	dock: Dock;
	sheet: SheetStop;
}

export type ModalKind =
	| 'dispute_court'
	| 'dilemma_sod'
	| 'policy_denial'
	| 'tamper_alert'
	| 'confirm_destructive'
	| 'street_pause'
	| 'webgl_fallback';

export const MODAL_KINDS: readonly ModalKind[] = [
	'dispute_court',
	'dilemma_sod',
	'policy_denial',
	'tamper_alert',
	'confirm_destructive',
	'street_pause',
	'webgl_fallback'
];

export type ModalRequest =
	| { kind: 'dispute_court'; projectId: string }
	| { kind: 'dilemma_sod'; projectId: string }
	| { kind: 'policy_denial'; reasonCode: string; detail: string }
	| { kind: 'tamper_alert'; error?: string }
	| { kind: 'confirm_destructive'; action: 'tamper' | 'reset' }
	| { kind: 'street_pause' }
	| { kind: 'webgl_fallback'; reason: string };

export interface ManagerState {
	vw: number;
	vh: number;
	wins: Record<WindowId, WinState>;
	/** Focus order, bottom -> top. Always contains all 8 ids. */
	stack: WindowId[];
	modals: ModalRequest[];
}

// ---------------------------------------------------------------- constants

export const TITLEBAR_H = 32;
export const MIN_VISIBLE_TITLEBAR = 64;
export const MIN_Y = 54;
export const SNAP_PX = 14;
export const CASCADE_STEP = 28;
export const CASCADE_MAX = 6;
export const Z_WINDOW_BASE = 200;
export const Z_WINDOW_MAX = 299;
export const Z_PINNED_BASE = 300;
export const Z_PINNED_MAX = 349;
export const Z_MODAL = 900;
export const TABLET_MAX_OPEN = 2;
export const DESKTOP_MIN = 1280;
export const TABLET_MIN = 768;
export const SHEET_FRACTION: Record<SheetStop, number> = { peek: 0.28, half: 0.5, full: 0.88 };
export const SHEET_ORDER: readonly SheetStop[] = ['peek', 'half', 'full'];
export const MOBILE_COLLAPSED_H = 44;
export const STORAGE_PREFIX = 'civitas.win.v1.';

export const WINDOW_SIZES: Record<WindowId, { w: number; h: number; minW: number; minH: number }> = {
	parcel: { w: 380, h: 500, minW: 300, minH: 320 },
	cases: { w: 420, h: 460, minW: 340, minH: 300 },
	audit: { w: 580, h: 320, minW: 360, minH: 220 },
	treasury: { w: 520, h: 320, minW: 320, minH: 240 },
	policy: { w: 360, h: 440, minW: 280, minH: 280 },
	catalog: { w: 380, h: 380, minW: 300, minH: 280 },
	ocds: { w: 500, h: 380, minW: 340, minH: 260 },
	pin: { w: 320, h: 240, minW: 280, minH: 200 }
};

export const WINDOW_TITLES: Record<WindowId, string> = {
	parcel: 'Parcel Inspector',
	cases: 'Review Cases & 3-Way Match',
	audit: 'Audit Chain Inspector',
	treasury: 'Municipal Treasury & Ledger',
	policy: 'District & Policy Overview',
	catalog: 'Blueprint & Rule Catalog',
	ocds: 'OCDS 1.1 Public Exporter',
	pin: 'Community Pin Composer'
};

const DEFAULT_DOCK: Record<WindowId, Dock> = {
	parcel: 'right',
	cases: 'right',
	audit: 'bottom',
	treasury: 'bottom',
	policy: 'left',
	catalog: 'left',
	ocds: 'left',
	pin: 'bottom'
};

// ------------------------------------------------------------------ helpers

export function breakpointOf(vw: number): Breakpoint {
	if (vw >= DESKTOP_MIN) return 'desktop';
	if (vw >= TABLET_MIN) return 'tablet';
	return 'mobile';
}

export function storageKey(bp: Breakpoint): string {
	return `${STORAGE_PREFIX}${bp}`;
}

function clampNum(v: number, lo: number, hi: number): number {
	return Math.min(Math.max(v, lo), Math.max(lo, hi));
}

/** Exact desktop anchors from spec §3 (W1-W8). */
export function initialAnchor(id: WindowId, vw: number, vh: number): { x: number; y: number } {
	switch (id) {
		case 'parcel':
			return { x: vw - 396, y: 64 };
		case 'cases':
			return { x: vw - 436, y: 96 };
		case 'audit':
			return { x: 16, y: vh - 396 };
		case 'treasury':
			return { x: 48, y: vh - 428 };
		case 'policy':
			return { x: 16, y: 112 };
		case 'catalog':
			return { x: 16, y: vh - 460 };
		case 'ocds':
			return { x: 80, y: 96 };
		case 'pin':
			return { x: Math.round(vw / 2 - 160), y: Math.round(vh / 2 - 120) };
	}
}

/** Keeps >= 64px of the titlebar reachable horizontally and the titlebar below the 54px HUD. */
export function clampPosition(
	x: number,
	y: number,
	w: number,
	vw: number,
	vh: number
): { x: number; y: number } {
	return {
		x: Math.round(clampNum(x, MIN_VISIBLE_TITLEBAR - w, vw - MIN_VISIBLE_TITLEBAR)),
		y: Math.round(clampNum(y, MIN_Y, vh - TITLEBAR_H))
	};
}

function rangesNear(a0: number, a1: number, b0: number, b1: number, slack: number): boolean {
	return a0 <= b1 + slack && b0 <= a1 + slack;
}

function bestDelta(edges: number[], targets: number[], threshold: number): number | null {
	let best: number | null = null;
	for (const e of edges) {
		for (const t of targets) {
			const d = t - e;
			if (Math.abs(d) <= threshold && (best === null || Math.abs(d) < Math.abs(best))) best = d;
		}
	}
	return best;
}

/** Snaps a dragged rect to viewport safe-area edges and adjacent window edges within `threshold`. */
export function snapPosition(
	r: Rect,
	others: Rect[],
	vw: number,
	vh: number,
	threshold = SNAP_PX
): { x: number; y: number } {
	const xTargets = [0, vw];
	const yTargets = [MIN_Y, vh];
	for (const o of others) {
		if (rangesNear(r.y, r.y + r.h, o.y, o.y + o.h, threshold)) xTargets.push(o.x, o.x + o.w);
		if (rangesNear(r.x, r.x + r.w, o.x, o.x + o.w, threshold)) yTargets.push(o.y, o.y + o.h);
	}
	const dx = bestDelta([r.x, r.x + r.w], xTargets, threshold);
	const dy = bestDelta([r.y, r.y + r.h], yTargets, threshold);
	return { x: r.x + (dx ?? 0), y: r.y + (dy ?? 0) };
}

/** First free cascade slot (+28px, +28px, max 6 steps) when `base` collides with an occupied origin. */
export function cascadePosition(
	base: { x: number; y: number },
	occupied: Array<{ x: number; y: number }>
): { x: number; y: number } {
	for (let step = 0; step <= CASCADE_MAX; step++) {
		const p = { x: base.x + step * CASCADE_STEP, y: base.y + step * CASCADE_STEP };
		if (!occupied.some((o) => o.x === p.x && o.y === p.y)) return p;
	}
	return {
		x: base.x + CASCADE_MAX * CASCADE_STEP,
		y: base.y + CASCADE_MAX * CASCADE_STEP
	};
}

export function dockRect(dock: Dock, vw: number, vh: number): Rect {
	const top = MIN_Y + 8;
	if (dock === 'bottom') {
		const h = Math.min(320, Math.floor(vh * 0.4));
		return { x: 8, y: vh - 8 - h, w: vw - 16, h };
	}
	const w = Math.min(380, Math.floor(vw * 0.45));
	return { x: dock === 'left' ? 8 : vw - 8 - w, y: top, w, h: vh - top - 8 };
}

export function sheetHeight(stop: SheetStop, vh: number): number {
	return Math.round(vh * SHEET_FRACTION[stop]);
}

export function nextSheetStop(stop: SheetStop, dir: 1 | -1): SheetStop {
	const i = SHEET_ORDER.indexOf(stop) + dir;
	return SHEET_ORDER[clampNum(i, 0, SHEET_ORDER.length - 1)];
}

export interface WindowLayout extends Rect {
	mode: 'float' | 'dock' | 'sheet';
}

/** Effective on-screen rectangle for a window under the current breakpoint. */
export function layoutOf(s: ManagerState, id: WindowId): WindowLayout {
	const win = s.wins[id];
	const bp = breakpointOf(s.vw);
	if (bp === 'mobile') {
		const h = win.collapsed ? MOBILE_COLLAPSED_H : sheetHeight(win.sheet, s.vh);
		return { x: 0, y: s.vh - h, w: s.vw, h, mode: 'sheet' };
	}
	if (bp === 'tablet') {
		const d = dockRect(win.dock, s.vw, s.vh);
		if (!win.collapsed) return { ...d, mode: 'dock' };
		return { ...d, y: win.dock === 'bottom' ? d.y + d.h - TITLEBAR_H : d.y, h: TITLEBAR_H, mode: 'dock' };
	}
	return { x: win.x, y: win.y, w: win.w, h: win.collapsed ? TITLEBAR_H : win.h, mode: 'float' };
}

// --------------------------------------------------------------- z-ordering

export function zIndexOf(s: ManagerState, id: WindowId): number {
	const win = s.wins[id];
	const band = s.stack.filter((i) => s.wins[i].pinned === win.pinned);
	const rank = band.indexOf(id);
	return win.pinned
		? Math.min(Z_PINNED_BASE + rank, Z_PINNED_MAX)
		: Math.min(Z_WINDOW_BASE + rank, Z_WINDOW_MAX);
}

export function openIds(s: ManagerState): WindowId[] {
	return s.stack.filter((id) => s.wins[id].open);
}

// ----------------------------------------------------------------- creation

export function createManagerState(vw: number, vh: number): ManagerState {
	const wins = {} as Record<WindowId, WinState>;
	for (const id of WINDOW_IDS) {
		const size = WINDOW_SIZES[id];
		const a = clampPosition(initialAnchor(id, vw, vh).x, initialAnchor(id, vw, vh).y, size.w, vw, vh);
		wins[id] = {
			id,
			...a,
			w: size.w,
			h: size.h,
			open: false,
			collapsed: false,
			pinned: false,
			dock: DEFAULT_DOCK[id],
			sheet: 'half'
		};
	}
	return { vw, vh, wins, stack: [...WINDOW_IDS], modals: [] };
}

function patch(s: ManagerState, id: WindowId, p: Partial<WinState>): ManagerState {
	return { ...s, wins: { ...s.wins, [id]: { ...s.wins[id], ...p } } };
}

function toTop(stack: WindowId[], id: WindowId): WindowId[] {
	return [...stack.filter((i) => i !== id), id];
}

// ------------------------------------------------------------ window actions

export function focusWindow(s: ManagerState, id: WindowId): ManagerState {
	if (s.stack[s.stack.length - 1] === id) return s;
	return { ...s, stack: toTop(s.stack, id) };
}

function enforceBreakpointLimits(s: ManagerState, keep: WindowId): ManagerState {
	const bp = breakpointOf(s.vw);
	if (bp === 'desktop') return s;
	const limit = bp === 'mobile' ? 1 : TABLET_MAX_OPEN;
	let next = s;
	while (openIds(next).length > limit) {
		const open = openIds(next).filter((i) => i !== keep);
		// Sacrifice the oldest unpinned window first; pinned only when nothing else is left.
		const victim = open.find((i) => !next.wins[i].pinned) ?? open[0];
		next = patch(next, victim, { open: false, pinned: false });
	}
	return next;
}

export function openWindow(
	s: ManagerState,
	id: WindowId,
	anchor?: { x: number; y: number }
): ManagerState {
	const bp = breakpointOf(s.vw);
	let next = s;
	if (!s.wins[id].open && bp === 'desktop') {
		const win = s.wins[id];
		const base = anchor ?? { x: win.x, y: win.y };
		const occupied = openIds(s).map((i) => ({ x: s.wins[i].x, y: s.wins[i].y }));
		const placed = cascadePosition(base, occupied);
		const c = clampPosition(placed.x, placed.y, win.w, s.vw, s.vh);
		next = patch(next, id, { ...c });
	} else if (anchor && bp === 'desktop') {
		const c = clampPosition(anchor.x, anchor.y, s.wins[id].w, s.vw, s.vh);
		next = patch(next, id, { ...c });
	}
	next = patch(next, id, { open: true, collapsed: false });
	next = focusWindow(next, id);
	return enforceBreakpointLimits(next, id);
}

export function closeWindow(s: ManagerState, id: WindowId): ManagerState {
	return patch(s, id, { open: false, pinned: false, collapsed: false });
}

export function toggleCollapse(s: ManagerState, id: WindowId): ManagerState {
	return patch(s, id, { collapsed: !s.wins[id].collapsed });
}

export function togglePin(s: ManagerState, id: WindowId): ManagerState {
	return focusWindow(patch(s, id, { pinned: !s.wins[id].pinned }), id);
}

export function moveWindow(s: ManagerState, id: WindowId, x: number, y: number): ManagerState {
	const c = clampPosition(x, y, s.wins[id].w, s.vw, s.vh);
	return patch(s, id, c);
}

/** Pointer-drag move: snap to edges/neighbours (14px), then clamp. Desktop only. */
export function dragWindow(s: ManagerState, id: WindowId, rawX: number, rawY: number): ManagerState {
	if (breakpointOf(s.vw) !== 'desktop') return s;
	const win = s.wins[id];
	const self = layoutOf(s, id);
	const others = openIds(s)
		.filter((i) => i !== id)
		.map((i) => layoutOf(s, i));
	const snapped = snapPosition({ ...self, x: rawX, y: rawY }, others, s.vw, s.vh);
	const c = clampPosition(snapped.x, snapped.y, win.w, s.vw, s.vh);
	return patch(s, id, c);
}

export function resizeWindow(s: ManagerState, id: WindowId, w: number, h: number): ManagerState {
	if (breakpointOf(s.vw) !== 'desktop') return s;
	const size = WINDOW_SIZES[id];
	const win = s.wins[id];
	const nw = Math.round(clampNum(w, size.minW, s.vw - win.x));
	const nh = Math.round(clampNum(h, size.minH, s.vh - win.y));
	return patch(s, id, { w: nw, h: nh });
}

export function setSheetStop(s: ManagerState, id: WindowId, stop: SheetStop): ManagerState {
	return patch(s, id, { sheet: stop, collapsed: false });
}

export function clampAll(s: ManagerState): ManagerState {
	let next = s;
	for (const id of WINDOW_IDS) {
		const w = next.wins[id];
		const size = WINDOW_SIZES[id];
		const nw = Math.round(clampNum(w.w, size.minW, Math.max(size.minW, next.vw)));
		const nh = Math.round(clampNum(w.h, size.minH, Math.max(size.minH, next.vh - MIN_Y)));
		const c = clampPosition(w.x, w.y, nw, next.vw, next.vh);
		next = patch(next, id, { ...c, w: nw, h: nh });
	}
	return next;
}

/** Spec: Audit Chain Inspector auto-closes (even if pinned) in the Public lens. */
export function applyLens(s: ManagerState, lens: LensName): ManagerState {
	return lens === 'public' && s.wins.audit.open ? closeWindow(s, 'audit') : s;
}

// -------------------------------------------------------------------- modals

export function modalKey(m: ModalRequest): string {
	return JSON.stringify(m);
}

/** FIFO queue; an identical pending request is not duplicated. */
export function enqueueModal(s: ManagerState, m: ModalRequest): ManagerState {
	const key = modalKey(m);
	if (s.modals.some((q) => modalKey(q) === key)) return s;
	return { ...s, modals: [...s.modals, m] };
}

export function dismissModal(s: ManagerState): ManagerState {
	return s.modals.length === 0 ? s : { ...s, modals: s.modals.slice(1) };
}

export function activeModal(s: ManagerState): ModalRequest | null {
	return s.modals[0] ?? null;
}

/** Simulation pauses only while a blocking modal is open - never because of windows. */
export function isSimPaused(s: ManagerState): boolean {
	return s.modals.length > 0;
}

// ---------------------------------------------------------------- Esc order

export type EscapeTarget = { kind: 'modal' } | { kind: 'window'; id: WindowId } | { kind: 'none' };

/** Modal first; else the topmost open unpinned window; pinned windows ignore Esc. */
export function resolveEscape(s: ManagerState): EscapeTarget {
	if (s.modals.length > 0) return { kind: 'modal' };
	for (let i = s.stack.length - 1; i >= 0; i--) {
		const w = s.wins[s.stack[i]];
		if (w.open && !w.pinned) return { kind: 'window', id: w.id };
	}
	return { kind: 'none' };
}

export function applyEscape(s: ManagerState): { state: ManagerState; target: EscapeTarget } {
	const target = resolveEscape(s);
	if (target.kind === 'modal') return { state: dismissModal(s), target };
	if (target.kind === 'window') return { state: closeWindow(s, target.id), target };
	return { state: s, target };
}

// --------------------------------------------------------------- persistence

export interface StorageLike {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
}

interface PersistedWin {
	x: number;
	y: number;
	w: number;
	h: number;
	open: boolean;
	collapsed: boolean;
	pinned: boolean;
	sheet: SheetStop;
}

export function serializeLayout(s: ManagerState): string {
	const wins: Record<string, PersistedWin> = {};
	for (const id of WINDOW_IDS) {
		const { x, y, w, h, open, collapsed, pinned, sheet } = s.wins[id];
		wins[id] = { x, y, w, h, open, collapsed, pinned, sheet };
	}
	return JSON.stringify({ v: 1, wins, stack: s.stack });
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Overlays a persisted payload onto `s`, ignoring anything malformed. */
export function hydrateLayout(s: ManagerState, raw: string | null): ManagerState {
	if (!raw) return s;
	let data: unknown;
	try {
		data = JSON.parse(raw);
	} catch {
		return s;
	}
	if (typeof data !== 'object' || data === null) return s;
	const d = data as { v?: unknown; wins?: Record<string, Partial<PersistedWin>>; stack?: unknown };
	if (d.v !== 1 || typeof d.wins !== 'object' || d.wins === null) return s;
	let next = s;
	for (const id of WINDOW_IDS) {
		const p = d.wins[id];
		if (!p || typeof p !== 'object') continue;
		const stop = SHEET_ORDER.includes(p.sheet as SheetStop) ? (p.sheet as SheetStop) : 'half';
		next = patch(next, id, {
			x: finite(p.x) ? p.x : next.wins[id].x,
			y: finite(p.y) ? p.y : next.wins[id].y,
			w: finite(p.w) ? p.w : next.wins[id].w,
			h: finite(p.h) ? p.h : next.wins[id].h,
			open: p.open === true,
			collapsed: p.collapsed === true,
			pinned: p.pinned === true,
			sheet: stop
		});
	}
	if (Array.isArray(d.stack)) {
		const valid = d.stack.filter((i): i is WindowId => WINDOW_IDS.includes(i as WindowId));
		const uniq = [...new Set(valid)];
		if (uniq.length === WINDOW_IDS.length) next = { ...next, stack: uniq };
	}
	return clampAll(next);
}

export function saveLayout(s: ManagerState, storage: StorageLike | null): void {
	if (!storage) return;
	try {
		storage.setItem(storageKey(breakpointOf(s.vw)), serializeLayout(s));
	} catch {
		// Quota / private mode: layout persistence is best-effort.
	}
}

export function loadLayout(s: ManagerState, storage: StorageLike | null): ManagerState {
	if (!storage) return s;
	try {
		return hydrateLayout(s, storage.getItem(storageKey(breakpointOf(s.vw))));
	} catch {
		return s;
	}
}

/** Re-flows state for a new viewport; on a breakpoint change loads that breakpoint's saved layout. */
export function resizeViewport(
	s: ManagerState,
	vw: number,
	vh: number,
	storage: StorageLike | null
): ManagerState {
	const bpChanged = breakpointOf(vw) !== breakpointOf(s.vw);
	if (!bpChanged) return clampAll({ ...s, vw, vh });
	const carried = openIds(s);
	let next = loadLayout(createManagerState(vw, vh), storage);
	next = { ...next, modals: s.modals };
	for (const id of carried) next = openWindow(next, id);
	return next;
}
