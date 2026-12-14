<script lang="ts">
	import { BLUEPRINT_CATALOG } from '$lib/domain/catalog';
	import { computePoolAvailable, formatIdr } from '$lib/domain/ledger';
	import { hasRoadAccess } from '$lib/domain/simulation';
	import type { BlueprintKind, CityWorld } from '$lib/domain/types';
	import WindowFrame from '../WindowFrame.svelte';

	interface Props {
		world: CityWorld;
		selectedTile?: { gx: number; gy: number } | null;
		activeBlueprint?: BlueprintKind;
		onSelectBlueprint?: (bp: BlueprintKind) => void;
		onBuild?: (gx: number, gy: number, bp: BlueprintKind) => void;
	}

	let { world, selectedTile = null, activeBlueprint, onSelectBlueprint, onBuild }: Props = $props();

	interface Eligibility {
		eligible: boolean;
		reason: string;
	}

	/**
	 * Up-front policy/terrain eligibility for a blueprint on the selected tile.
	 * Mirrors the simulation's PROPOSE_PARCEL guards so the catalog can explain
	 * a refusal before the player commits an action.
	 */
	function isEligible(bp: BlueprintKind, world: CityWorld, selectedTile: { gx: number; gy: number } | null): Eligibility {
		if (!selectedTile) return { eligible: false, reason: 'Select a parcel first' };
		const { gx, gy } = selectedTile;
		const terrain = world.terrain[gy]?.[gx];
		if (!terrain) return { eligible: false, reason: 'Outside district grid' };
		if (world.projects.some((p) => p.gridX === gx && p.gridY === gy)) {
			return { eligible: false, reason: 'Parcel occupied' };
		}
		if (bp === 'bridge') {
			if (terrain !== 'canal') return { eligible: false, reason: 'Bridge: canal only' };
		} else if (terrain === 'canal') {
			return { eligible: false, reason: 'Canal parcel — bridge only' };
		} else if (terrain === 'road') {
			return { eligible: false, reason: 'Road tile — cannot build' };
		}
		if (!hasRoadAccess(world, gx, gy, bp)) {
			return { eligible: false, reason: 'Needs road access' };
		}
		const spec = BLUEPRINT_CATALOG[bp];
		const pool = world.budgetPools.find((b) => b.code === spec.defaultPool);
		if (pool && computePoolAvailable(pool) < spec.costIdr) {
			return { eligible: false, reason: `Insufficient ${spec.defaultPool} balance` };
		}
		return {
			eligible: true,
			reason: `Ready to build · ${formatIdr(spec.costIdr)} · ${spec.defaultPool}`
		};
	}

	const BLUEPRINT_KEYS = Object.keys(BLUEPRINT_CATALOG) as BlueprintKind[];
</script>

<WindowFrame
	id="catalog"
	title="Blueprint & Rule Catalog"
	subtitle={selectedTile ? `Parcel (${selectedTile.gx}, ${selectedTile.gy})` : 'Select a parcel'}
>
	{#each BLUEPRINT_KEYS as bp (bp)}
		{@const spec = BLUEPRINT_CATALOG[bp]}
		{@const check = isEligible(bp, world, selectedTile)}
		<article class="bp-row" class:active={activeBlueprint === bp}>
			<div class="bp-main">
				<header>
					<strong>{spec.label}</strong>
					<span class="category">{spec.category}</span>
				</header>
				<p class="meta mono">
					{formatIdr(spec.costIdr)} · {spec.defaultPool} · {spec.orderedQty} units · +{spec.popBonus} pop
					· +{spec.trustBonus} trust
				</p>
				<p class="reason" class:ready={check.eligible}>{check.reason}</p>
			</div>
			<div class="bp-actions">
				{#if onSelectBlueprint}
					<button
						type="button"
						class="btn-ghost"
						aria-pressed={activeBlueprint === bp}
						onclick={() => onSelectBlueprint?.(bp)}
					>
						{activeBlueprint === bp ? 'Selected' : 'Select'}
					</button>
				{/if}
				{#if onBuild}
					<button
						type="button"
						class="btn-primary"
						disabled={!check.eligible || !selectedTile}
						onclick={() => selectedTile && onBuild?.(selectedTile.gx, selectedTile.gy, bp)}
					>
						Build
					</button>
				{/if}
			</div>
		</article>
	{/each}
</WindowFrame>

<style>
	.bp-row {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 0.7rem;
		padding: 0.6rem 0;
		border-bottom: 1px solid rgba(148, 163, 184, 0.16);
	}
	.bp-row.active {
		border-bottom-color: rgba(245, 158, 11, 0.55);
	}
	.bp-main {
		min-width: 0;
	}
	.bp-main header {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	.bp-main strong {
		color: #f8fafc;
		font-size: 0.85rem;
	}
	.category {
		font-size: 0.66rem;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: #7dd3fc;
	}
	.meta {
		margin: 0.18rem 0 0;
		font-size: 0.7rem;
		color: #a8b8cc;
	}
	.reason {
		margin: 0.22rem 0 0;
		font-size: 0.74rem;
		color: #fbbf24;
	}
	.reason.ready {
		color: #4ade80;
	}
	.bp-actions {
		flex: 0 0 auto;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}
	button {
		font-family: var(--sans);
		font-weight: 700;
		font-size: 0.74rem;
		border-radius: 7px;
		padding: 0.42rem 0.7rem;
		cursor: pointer;
		white-space: nowrap;
	}
	.btn-primary {
		border: none;
		background: #f59e0b;
		color: #090d14;
	}
	.btn-primary:disabled {
		background: #1e293b;
		color: #64748b;
		cursor: not-allowed;
	}
	.btn-ghost {
		border: 1px solid rgba(148, 163, 184, 0.35);
		background: transparent;
		color: #cbd5e1;
	}
	.btn-ghost[aria-pressed='true'] {
		border-color: rgba(245, 158, 11, 0.6);
		color: #fbbf24;
	}
</style>
