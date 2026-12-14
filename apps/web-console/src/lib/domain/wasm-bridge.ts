import type { CityWorld, CivicProject, ProjectState } from './types';

export interface WasmWorldResponse {
	ok: boolean;
	engine: string;
	message: string;
	reason_codes: string[];
	audit_valid: boolean;
	audit_count: number;
	trial_balance_net_idr: number;
	pools: Array<{
		id: string;
		code: string;
		name: string;
		ceiling_idr: number;
		reserved_idr: number;
		disbursed_idr: number;
		available_idr: number;
	}>;
	projects: Array<{
		id: string;
		title: string;
		category: string;
		state: ProjectState;
		estimated_budget_idr: number;
		contract_amount_idr: number | null;
		settled_amount_idr: number | null;
		ordered_qty: number;
		verified_qty: number | null;
		review_case_id: string | null;
		votes_count: number;
	}>;
	recent_audits: Array<{
		seq_no: number;
		event_type: string;
		resource_id: string;
		outcome: string;
		reason_codes: string[];
		event_hash: string;
	}>;
}

export interface WasmRuntimeHandle {
	snapshot(): WasmWorldResponse;
	propose(title: string, category: string, budgetIdr: number, byAgent: boolean): WasmWorldResponse;
	castVote(projectUuid: string, roleName: string): WasmWorldResponse;
	advance(projectUuid: string, overrideRole: string | null, useCoiVendor: boolean): WasmWorldResponse;
	resolveHold(projectUuid: string, qty: number, amtIdr: number): WasmWorldResponse;
	submitPin(category: string, location: string, summary: string): WasmWorldResponse;
}

export async function bootRustWasmEngine(): Promise<WasmRuntimeHandle | null> {
	if (typeof window === 'undefined') return null;
	try {
		const mod = await import('../wasm-pkg/civitas_wasm.js');
		await mod.default('/civitas_wasm_bg.wasm');
		const engine = new mod.CivitasWasmEngine();
		return {
			snapshot: () => JSON.parse(engine.snapshot_json()) as WasmWorldResponse,
			propose: (t, c, amt, byAgent) =>
				JSON.parse(engine.propose_project(t, c, BigInt(amt), byAgent)) as WasmWorldResponse,
			castVote: (id, role) => JSON.parse(engine.cast_vote(id, role)) as WasmWorldResponse,
			advance: (id, role, coi) =>
				JSON.parse(engine.advance_stage(id, role, coi)) as WasmWorldResponse,
			resolveHold: (id, qty, amt) =>
				JSON.parse(engine.resolve_hold(id, BigInt(qty), BigInt(amt))) as WasmWorldResponse,
			submitPin: (cat, loc, sum) =>
				JSON.parse(engine.submit_community_pin(cat, loc, sum)) as WasmWorldResponse
		};
	} catch (err) {
		console.warn('Rust WASM failed to boot; running deterministic TS fallback:', err);
		return null;
	}
}

/** Reconciles authoritative Rust WASM state onto the visual isometric city world. */
export function syncWasmResponseIntoWorld(
	world: CityWorld,
	resp: WasmWorldResponse,
	wasmIds: Map<string, string>
): CityWorld {
	// Link initial matching titles (Stormwater Culvert, Clean Water Plant, District School Wing)
	for (const wp of resp.projects) {
		if (![...wasmIds.values()].includes(wp.id)) {
			const match = world.projects.find((p) => p.title === wp.title);
			if (match) wasmIds.set(match.id, wp.id);
		}
	}

	const byUuid = new Map(resp.projects.map((p) => [p.id, p]));
	const updatedProjects: CivicProject[] = world.projects.map((p) => {
		const uuid = wasmIds.get(p.id);
		const wp = uuid ? byUuid.get(uuid) : undefined;
		if (!wp) return p;
		return {
			...p,
			state: wp.state,
			contractAmountIdr: wp.contract_amount_idr,
			settledAmountIdr: wp.settled_amount_idr,
			verifiedQty: wp.verified_qty,
			dilemma:
				wp.state === 'OnHold'
					? p.dilemma ?? {
							kind: 'inflated_invoice',
							headline: '3-Way Match Discrepancy (Rust Engine)',
							detail: `Verified ${wp.verified_qty ?? 0} of ${wp.ordered_qty} ordered units.`,
							verifiedQty: wp.verified_qty ?? 0,
							billedQty: wp.ordered_qty
						}
					: p.dilemma
		};
	});

	return {
		...world,
		projects: updatedProjects
	};
}
