import {
	activeModal,
	applyEscape,
	applyLens,
	breakpointOf,
	clampAll,
	closeWindow,
	createManagerState,
	dismissModal,
	dragWindow,
	enqueueModal,
	focusWindow,
	isSimPaused,
	layoutOf,
	loadLayout,
	moveWindow,
	nextSheetStop,
	openWindow,
	resizeViewport,
	resizeWindow,
	saveLayout,
	setSheetStop,
	toggleCollapse,
	togglePin,
	zIndexOf,
	type Breakpoint,
	type EscapeTarget,
	type LensName,
	type ManagerState,
	type ModalRequest,
	type SheetStop,
	type StorageLike,
	type WindowId,
	type WindowLayout,
	type WinState
} from './windowCore';

export * from './windowCore';

const DEFAULT_VW = 1440;
const DEFAULT_VH = 900;

function browserStorage(): StorageLike | null {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}

/** Reactive facade over the pure reducers in `windowCore.ts`. */
export class WindowManager {
	#s = $state.raw<ManagerState>(createManagerState(DEFAULT_VW, DEFAULT_VH));
	#ready = false;
	#storage: StorageLike | null;

	constructor(storage: StorageLike | null = browserStorage()) {
		this.#storage = storage;
	}

	get state(): ManagerState {
		return this.#s;
	}
	get bp(): Breakpoint {
		return breakpointOf(this.#s.vw);
	}
	get vw(): number {
		return this.#s.vw;
	}
	get vh(): number {
		return this.#s.vh;
	}
	get modalQueue(): ModalRequest[] {
		return this.#s.modals;
	}
	get activeModal(): ModalRequest | null {
		return activeModal(this.#s);
	}
	get isSimPaused(): boolean {
		return isSimPaused(this.#s);
	}
	win(id: WindowId): WinState {
		return this.#s.wins[id];
	}
	isOpen(id: WindowId): boolean {
		return this.#s.wins[id].open;
	}
	zIndex(id: WindowId): number {
		return zIndexOf(this.#s, id);
	}
	layout(id: WindowId): WindowLayout {
		return layoutOf(this.#s, id);
	}

	#commit(next: ManagerState, persist = true): void {
		this.#s = next;
		if (persist) saveLayout(next, this.#storage);
	}

	/** Idempotent; call from any mounted frame on resize. First call hydrates saved layout. */
	setViewport(vw: number, vh: number): void {
		if (vw <= 0 || vh <= 0) return;
		if (!this.#ready) {
			this.#ready = true;
			this.#s = loadLayout(
				{ ...createManagerState(vw, vh), modals: this.#s.modals },
				this.#storage
			);
			return;
		}
		if (vw === this.#s.vw && vh === this.#s.vh) return;
		this.#commit(resizeViewport(this.#s, vw, vh, this.#storage), false);
	}

	open(id: WindowId, anchor?: { x: number; y: number }): void {
		this.#commit(openWindow(this.#s, id, anchor));
	}
	close(id: WindowId): void {
		this.#commit(closeWindow(this.#s, id));
	}
	toggle(id: WindowId): void {
		if (this.#s.wins[id].open) this.close(id);
		else this.open(id);
	}
	focus(id: WindowId): void {
		const next = focusWindow(this.#s, id);
		if (next !== this.#s) this.#commit(next, false);
	}
	toggleCollapse(id: WindowId): void {
		this.#commit(toggleCollapse(this.#s, id));
	}
	togglePin(id: WindowId): void {
		this.#commit(togglePin(this.#s, id));
	}
	/** Live drag step (snap + clamp); persist on `endInteraction`. */
	dragTo(id: WindowId, x: number, y: number): void {
		this.#commit(dragWindow(this.#s, id, x, y), false);
	}
	moveTo(id: WindowId, x: number, y: number): void {
		this.#commit(moveWindow(this.#s, id, x, y));
	}
	resizeTo(id: WindowId, w: number, h: number): void {
		this.#commit(resizeWindow(this.#s, id, w, h), false);
	}
	endInteraction(): void {
		saveLayout(this.#s, this.#storage);
	}
	setSheet(id: WindowId, stop: SheetStop): void {
		this.#commit(setSheetStop(this.#s, id, stop));
	}
	stepSheet(id: WindowId, dir: 1 | -1): void {
		this.setSheet(id, nextSheetStop(this.#s.wins[id].sheet, dir));
	}
	applyLens(lens: LensName): void {
		this.#commit(applyLens(this.#s, lens));
	}
	reclamp(): void {
		this.#commit(clampAll(this.#s), false);
	}

	openModal(m: ModalRequest): void {
		this.#s = enqueueModal(this.#s, m);
	}
	dismissModal(): void {
		this.#s = dismissModal(this.#s);
	}

	/** Esc: modal first, else topmost unpinned window. Returns what was handled. */
	handleEscape(): EscapeTarget {
		const { state, target } = applyEscape(this.#s);
		if (target.kind === 'window') this.#commit(state);
		else this.#s = state;
		return target;
	}
}

export const windowManager = new WindowManager();
