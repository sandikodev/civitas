import { describe, expect, test } from 'bun:test';
import {
	MIN_Y,
	WINDOW_IDS,
	applyEscape,
	applyLens,
	breakpointOf,
	cascadePosition,
	clampPosition,
	closeWindow,
	createManagerState,
	dismissModal,
	dragWindow,
	enqueueModal,
	focusWindow,
	hydrateLayout,
	isSimPaused,
	layoutOf,
	openWindow,
	resizeViewport,
	resolveEscape,
	saveLayout,
	serializeLayout,
	setSheetStop,
	snapPosition,
	storageKey,
	togglePin,
	zIndexOf,
	type ManagerState,
	type StorageLike
} from './windowCore';

const fresh = (vw = 1440, vh = 900): ManagerState => createManagerState(vw, vh);

describe('anchors & breakpoints', () => {
	test('desktop initial anchors match spec section 3', () => {
		const s = fresh(1440, 900);
		const at = (id: (typeof WINDOW_IDS)[number]) => [s.wins[id].x, s.wins[id].y, s.wins[id].w, s.wins[id].h];
		expect(at('parcel')).toEqual([1044, 64, 380, 500]);
		expect(at('cases')).toEqual([1004, 96, 420, 460]);
		expect(at('audit')).toEqual([16, 504, 580, 320]);
		expect(at('treasury')).toEqual([48, 472, 520, 320]);
		expect(at('policy')).toEqual([16, 112, 360, 440]);
		expect(at('catalog')).toEqual([16, 440, 380, 380]);
		expect(at('ocds')).toEqual([80, 96, 500, 380]);
	});

	test('breakpoint thresholds', () => {
		expect(breakpointOf(1280)).toBe('desktop');
		expect(breakpointOf(1279)).toBe('tablet');
		expect(breakpointOf(768)).toBe('tablet');
		expect(breakpointOf(767)).toBe('mobile');
	});
});

describe('clamping', () => {
	test('keeps 64px of titlebar visible and y >= 54', () => {
		const c = clampPosition(-9999, -50, 400, 1440, 900);
		expect(c.x).toBe(64 - 400);
		expect(c.y).toBe(MIN_Y);
		const d = clampPosition(9999, 9999, 400, 1440, 900);
		expect(d.x).toBe(1440 - 64);
		expect(d.y).toBe(900 - 32);
	});

	test('dragWindow never lets a window escape', () => {
		let s = openWindow(fresh(), 'ocds');
		s = dragWindow(s, 'ocds', -5000, -5000);
		expect(s.wins.ocds.x).toBe(64 - 500);
		expect(s.wins.ocds.y).toBe(MIN_Y);
	});
});

describe('snapping & cascade', () => {
	test('snaps to viewport edge within 14px but not beyond', () => {
		const r = { x: 12, y: 200, w: 300, h: 200 };
		expect(snapPosition(r, [], 1440, 900).x).toBe(0);
		expect(snapPosition({ ...r, x: 15 }, [], 1440, 900).x).toBe(15);
		expect(snapPosition({ ...r, x: 1440 - 300 - 10, y: 56 }, [], 1440, 900)).toEqual({ x: 1140, y: 54 });
	});

	test('snaps to an adjacent window edge', () => {
		const other = { x: 100, y: 100, w: 300, h: 300 };
		const p = snapPosition({ x: 410, y: 120, w: 200, h: 200 }, [other], 1440, 900);
		expect(p.x).toBe(400);
	});

	test('cascade offsets +28px and caps at 6 steps', () => {
		expect(cascadePosition({ x: 80, y: 96 }, [])).toEqual({ x: 80, y: 96 });
		expect(cascadePosition({ x: 80, y: 96 }, [{ x: 80, y: 96 }])).toEqual({ x: 108, y: 124 });
		const full = Array.from({ length: 7 }, (_, i) => ({ x: 80 + i * 28, y: 96 + i * 28 }));
		expect(cascadePosition({ x: 80, y: 96 }, full)).toEqual({ x: 80 + 6 * 28, y: 96 + 6 * 28 });
	});

	test('opening a window onto an occupied origin cascades it', () => {
		let s = fresh();
		s = openWindow(s, 'ocds');
		s.wins.policy.x = s.wins.ocds.x;
		s.wins.policy.y = s.wins.ocds.y;
		s = openWindow(s, 'policy');
		expect(s.wins.policy.x).toBe(s.wins.ocds.x + 28);
	});
});

describe('z-order & pin priority', () => {
	test('click brings to front inside 200..299', () => {
		let s = fresh();
		s = openWindow(openWindow(s, 'audit'), 'treasury');
		expect(zIndexOf(s, 'treasury')).toBeGreaterThan(zIndexOf(s, 'audit'));
		s = focusWindow(s, 'audit');
		expect(zIndexOf(s, 'audit')).toBeGreaterThan(zIndexOf(s, 'treasury'));
		for (const id of WINDOW_IDS) {
			expect(zIndexOf(s, id)).toBeGreaterThanOrEqual(200);
			expect(zIndexOf(s, id)).toBeLessThanOrEqual(299);
		}
	});

	test('pinned windows live in 300..349 and always beat unpinned', () => {
		let s = openWindow(openWindow(fresh(), 'audit'), 'treasury');
		s = togglePin(s, 'audit');
		s = focusWindow(s, 'treasury');
		expect(zIndexOf(s, 'audit')).toBeGreaterThanOrEqual(300);
		expect(zIndexOf(s, 'audit')).toBeLessThanOrEqual(349);
		expect(zIndexOf(s, 'audit')).toBeGreaterThan(zIndexOf(s, 'treasury'));
	});
});

describe('Escape resolution', () => {
	test('closes topmost unpinned window first, skipping pinned', () => {
		let s = fresh();
		s = openWindow(openWindow(openWindow(s, 'audit'), 'treasury'), 'ocds');
		s = togglePin(s, 'ocds');
		s = focusWindow(s, 'ocds');
		expect(resolveEscape(s)).toEqual({ kind: 'window', id: 'treasury' });
		s = applyEscape(s).state;
		expect(s.wins.treasury.open).toBe(false);
		expect(resolveEscape(s)).toEqual({ kind: 'window', id: 'audit' });
		s = applyEscape(s).state;
		expect(resolveEscape(s)).toEqual({ kind: 'none' });
		expect(s.wins.ocds.open).toBe(true);
	});

	test('a modal takes Esc before any window', () => {
		let s = openWindow(fresh(), 'audit');
		s = enqueueModal(s, { kind: 'street_pause' });
		expect(resolveEscape(s)).toEqual({ kind: 'modal' });
		s = applyEscape(s).state;
		expect(s.modals).toHaveLength(0);
		expect(s.wins.audit.open).toBe(true);
	});
});

describe('modal queue & sim pause', () => {
	test('only modals pause the sim; windows never do', () => {
		let s = openWindow(openWindow(fresh(), 'audit'), 'parcel');
		expect(isSimPaused(s)).toBe(false);
		s = enqueueModal(s, { kind: 'tamper_alert', error: 'Tamper at #1' });
		expect(isSimPaused(s)).toBe(true);
		s = enqueueModal(s, { kind: 'confirm_destructive', action: 'reset' });
		s = dismissModal(s);
		expect(isSimPaused(s)).toBe(true);
		s = dismissModal(s);
		expect(isSimPaused(s)).toBe(false);
	});

	test('identical pending modals are deduplicated', () => {
		let s = enqueueModal(fresh(), { kind: 'dispute_court', projectId: 'p1' });
		s = enqueueModal(s, { kind: 'dispute_court', projectId: 'p1' });
		s = enqueueModal(s, { kind: 'dispute_court', projectId: 'p2' });
		expect(s.modals).toHaveLength(2);
	});
});

describe('responsive rules', () => {
	test('tablet allows at most 2 open windows, evicting the oldest unpinned', () => {
		let s = fresh(1000, 800);
		s = openWindow(openWindow(openWindow(s, 'audit'), 'treasury'), 'policy');
		expect(WINDOW_IDS.filter((i) => s.wins[i].open).sort()).toEqual(['policy', 'treasury']);
		expect(layoutOf(s, 'policy').mode).toBe('dock');
	});

	test('mobile keeps a single 3-stop bottom sheet', () => {
		let s = fresh(390, 800);
		s = openWindow(openWindow(s, 'audit'), 'parcel');
		expect(WINDOW_IDS.filter((i) => s.wins[i].open)).toEqual(['parcel']);
		const heights = (['peek', 'half', 'full'] as const).map(
			(st) => layoutOf(setSheetStop(s, 'parcel', st), 'parcel').h
		);
		expect(heights).toEqual([224, 400, 704]);
		const l = layoutOf(s, 'parcel');
		expect(l.mode).toBe('sheet');
		expect(l.y + l.h).toBe(800);
	});

	test('Public lens auto-closes the audit window even when pinned', () => {
		let s = togglePin(openWindow(fresh(), 'audit'), 'audit');
		s = applyLens(s, 'public');
		expect(s.wins.audit.open).toBe(false);
	});
});

describe('persistence', () => {
	const memory = (): StorageLike & { data: Map<string, string> } => {
		const data = new Map<string, string>();
		return {
			data,
			getItem: (k) => data.get(k) ?? null,
			setItem: (k, v) => void data.set(k, v)
		};
	};

	test('round-trips layout under civitas.win.v1.<bp>', () => {
		const store = memory();
		let s = openWindow(fresh(), 'ocds');
		s = dragWindow(s, 'ocds', 300, 300);
		s = togglePin(s, 'ocds');
		saveLayout(s, store);
		expect([...store.data.keys()]).toEqual(['civitas.win.v1.desktop']);
		const back = hydrateLayout(fresh(), store.data.get(storageKey('desktop')) ?? null);
		expect(back.wins.ocds).toMatchObject({ x: s.wins.ocds.x, y: s.wins.ocds.y, open: true, pinned: true });
	});

	test('malformed payloads are ignored and positions re-clamped', () => {
		expect(hydrateLayout(fresh(), '{nope')).toEqual(fresh());
		const evil = JSON.parse(serializeLayout(fresh()));
		evil.wins.audit.x = -99999;
		evil.wins.audit.y = 0;
		const back = hydrateLayout(fresh(), JSON.stringify(evil));
		expect(back.wins.audit.y).toBe(MIN_Y);
		expect(back.wins.audit.x).toBeGreaterThanOrEqual(64 - back.wins.audit.w);
	});

	test('breakpoint change carries open windows into the new breakpoint', () => {
		let s = openWindow(fresh(1440, 900), 'audit');
		s = resizeViewport(s, 390, 800, null);
		expect(s.wins.audit.open).toBe(true);
		expect(layoutOf(s, 'audit').mode).toBe('sheet');
		s = closeWindow(s, 'audit');
		expect(s.wins.audit.open).toBe(false);
	});
});
