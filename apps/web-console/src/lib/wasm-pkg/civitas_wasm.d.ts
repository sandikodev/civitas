/* tslint:disable */
/* eslint-disable */

export class CivitasWasmEngine {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Advances a project by one lifecycle stage through real Rust `WorkflowService`.
     * Passing `override_role` (e.g., `"AgentBudget"`, `"Proposer"`) tests real SoD & Class-3 gates!
     */
    advance_stage(project_id_str: string, override_role: string | null | undefined, use_coi_vendor: boolean): string;
    /**
     * Casts a council deliberation vote (`cast_governance_vote`) enforcing SoD in Rust.
     */
    cast_vote(project_id_str: string, role_name: string): string;
    constructor();
    /**
     * Creates a new project proposal through the real Rust `PolicyEngine` + `WorkflowService`.
     */
    propose_project(title: string, category: string, budget_idr: bigint, by_agent: boolean): string;
    /**
     * Resolves an `OnHold` 3-Way Match case and re-submits an adjusted invoice through Rust!
     */
    resolve_hold(project_id_str: string, adjusted_qty: bigint, adjusted_amount_idr: bigint): string;
    snapshot_json(): string;
    submit_community_pin(category: string, location: string, summary: string): string;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_civitaswasmengine_free: (a: number, b: number) => void;
    readonly civitaswasmengine_advance_stage: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly civitaswasmengine_cast_vote: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly civitaswasmengine_new: () => number;
    readonly civitaswasmengine_propose_project: (a: number, b: number, c: number, d: number, e: number, f: bigint, g: number) => [number, number];
    readonly civitaswasmengine_resolve_hold: (a: number, b: number, c: number, d: bigint, e: bigint) => [number, number];
    readonly civitaswasmengine_snapshot_json: (a: number) => [number, number];
    readonly civitaswasmengine_submit_community_pin: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
