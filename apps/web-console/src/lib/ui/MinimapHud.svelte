<script lang="ts">
	import type { CityWorld, CivicProject, MapLens, TerrainKind } from '$lib/domain/types';
	import type { PlayerPose } from '$lib/renderer/first_person';
	import { windowManager } from './windowManager.svelte';

	interface Props {
		world: CityWorld;
		selectedTile?: { gx: number; gy: number } | null;
		/** Street 3D only: renders the player arrow rotated by `yaw`. */
		playerPose?: PlayerPose | null;
		/** MapLens-style mode; `street` switches tile clicks to waypoint notes. */
		mode?: MapLens;
		/** Explicit street-mode flag (takes precedence over `mode`). */
		street?: boolean;
		onSelectTile: (gx: number, gy: number) => void;
		/** Street mode: record a waypoint note for the clicked tile. */
		onWaypointNote?: (gx: number, gy: number) => void;
	}

	let {
		world,
		selectedTile = null,
		playerPose = null,
		mode,
		street,
		onSelectTile,
		onWaypointNote
	}: Props = $props();

	let isStreet = $derived(street ?? mode === 'street');
	let isMobile = $derived(windowManager.bp === 'mobile');
	let userExpanded = $state<boolean | null>(null);
	let expanded = $derived(userExpanded ?? !isMobile);
	let waypoint = $state<{ gx: number; gy: number } | null>(null);

	let projectByTile = $derived.by(() => {
		const map = new Map<string, CivicProject>();
		for (const p of world.projects) map.set(`${p.gridX},${p.gridY}`, p);
		return map;
	});

	const TERRAIN_LABEL: Record<TerrainKind, string> = {
		grass: 'grass',
		road: 'road',
		canal: 'canal',
		park: 'park'
	};

	function statusClass(p: CivicProject | undefined): string {
		if (!p) return '';
		if (p.state === 'OnHold' || p.dilemma) return 'dot-hold';
		if (p.state === 'Completed') return 'dot-done';
		if (p.state === 'Proposed' || p.state === 'UnderReview') return 'dot-plan';
		return 'dot-progress';
	}

	function onTileClick(gx: number, gy: number) {
		if (isStreet) {
			waypoint = { gx, gy };
			onWaypointNote?.(gx, gy);
			return;
		}
		onSelectTile(gx, gy);
	}

	// ▲ points north (-Y). Yaw 0 = +X east in grid space, so rotate by yaw + 90deg.
	let arrowRotation = $derived(playerPose ? playerPose.yaw * (180 / Math.PI) + 90 : 0);
	let arrowLeft = $derived(
		playerPose ? `${(playerPose.x / world.mapSize) * 100}%` : '50%'
	);
	let arrowTop = $derived(playerPose ? `${(playerPose.y / world.mapSize) * 100}%` : '50%');
</script>

{#if isMobile && !expanded}
	<button
		type="button"
		class="minimap-chip"
		aria-label="Show district minimap"
		onclick={() => (userExpanded = true)}
	>
		Map
	</button>
{:else}
	<div class="minimap" aria-label={`District minimap ${world.mapSize} by ${world.mapSize}`}>
		<div class="minimap-head">
			<span>District {world.mapSize}×{world.mapSize}</span>
			<span class="compass" aria-hidden="true">N ↑</span>
			{#if isMobile}
				<button
					type="button"
					class="collapse-btn"
					aria-label="Hide minimap"
					onclick={() => (userExpanded = false)}
				>
					&times;
				</button>
			{/if}
		</div>

		<div class="minimap-grid">
			{#each world.terrain as row, gy}
				{#each row as terrain, gx}
					{@const project = projectByTile.get(`${gx},${gy}`)}
					<button
						type="button"
						class="tile terrain-{terrain}"
						class:selected={selectedTile?.gx === gx && selectedTile?.gy === gy}
						class:waypoint={waypoint?.gx === gx && waypoint?.gy === gy}
						aria-label={`Tile ${gx}, ${gy}: ${TERRAIN_LABEL[terrain]}${
							project ? `, ${project.title} (${project.state})` : ''
						}`}
						title={`${gx}, ${gy} · ${TERRAIN_LABEL[terrain]}${
							project ? ` · ${project.title} (${project.state})` : ''
						}`}
						onclick={() => onTileClick(gx, gy)}
					>
						{#if project}
							<span class="dot {statusClass(project)}" aria-hidden="true"></span>
						{/if}
					</button>
				{/each}
			{/each}

			{#if isStreet && playerPose}
				<span
					class="player-arrow"
					style="left:{arrowLeft};top:{arrowTop};transform:translate(-50%,-50%) rotate({arrowRotation}deg);"
					aria-hidden="true"
				>
					▲
				</span>
			{/if}
		</div>

		{#if isStreet && waypoint}
			<p class="waypoint-note mono">
				Waypoint ({waypoint.gx}, {waypoint.gy})
			</p>
		{/if}
	</div>
{/if}

<style>
	.minimap {
		position: fixed;
		right: 16px;
		bottom: calc(16px + 64px);
		z-index: 100;
		width: 172px;
		height: 172px;
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 8px;
		background: #0c121b;
		border: 1px solid rgba(148, 163, 184, 0.22);
		border-radius: 10px;
		box-shadow: 0 12px 30px rgba(2, 6, 12, 0.55);
		color: #e2e8f0;
		font-family: var(--sans);
		pointer-events: auto;
	}
	.minimap-chip {
		position: fixed;
		right: 16px;
		bottom: calc(16px + 64px);
		z-index: 100;
		min-width: 44px;
		min-height: 44px;
		padding: 0.45rem 0.8rem;
		background: #0c121b;
		border: 1px solid rgba(148, 163, 184, 0.35);
		border-radius: 999px;
		color: #f1f5f9;
		font-family: var(--sans);
		font-size: 0.75rem;
		font-weight: 700;
		cursor: pointer;
	}
	.minimap-head {
		flex: 0 0 auto;
		display: flex;
		align-items: center;
		gap: 0.4rem;
		font-size: 0.68rem;
		font-weight: 700;
		letter-spacing: 0.03em;
		color: #cbd5e1;
	}
	.compass {
		margin-left: auto;
		color: #94a3b8;
		font-weight: 600;
	}
	.collapse-btn {
		width: 22px;
		height: 22px;
		margin-left: 0.15rem;
		padding: 0;
		background: transparent;
		border: none;
		color: #94a3b8;
		font-size: 0.95rem;
		line-height: 1;
		cursor: pointer;
	}
	.minimap-grid {
		position: relative;
		flex: 1 1 auto;
		min-height: 0;
		display: grid;
		grid-template-columns: repeat(8, 1fr);
		grid-template-rows: repeat(8, 1fr);
		gap: 2px;
	}
	.tile {
		position: relative;
		min-width: 0;
		min-height: 0;
		padding: 0;
		border: 1px solid rgba(2, 6, 12, 0.5);
		border-radius: 2px;
		cursor: pointer;
	}
	.tile:focus-visible {
		outline: 2px solid #38bdf8;
		outline-offset: 1px;
	}
	.terrain-grass {
		background: #22402f;
	}
	.terrain-park {
		background: #2c6e4f;
	}
	.terrain-road {
		background: #475569;
	}
	.terrain-canal {
		background: #0e7490;
	}
	.tile.selected {
		box-shadow: inset 0 0 0 2px #f59e0b;
	}
	.tile.waypoint {
		box-shadow: inset 0 0 0 2px #38bdf8;
	}
	.dot {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 6px;
		height: 6px;
		transform: translate(-50%, -50%);
		border-radius: 50%;
		background: #e2e8f0;
	}
	.dot-done {
		background: #4ade80;
	}
	.dot-hold {
		background: #fbbf24;
		box-shadow: 0 0 0 2px rgba(251, 191, 36, 0.35);
	}
	.dot-plan {
		background: #38bdf8;
	}
	.dot-progress {
		background: #f8fafc;
	}
	.player-arrow {
		position: absolute;
		z-index: 2;
		pointer-events: none;
		font-size: 11px;
		line-height: 1;
		color: #fde047;
		text-shadow:
			0 0 3px #0c121b,
			0 0 3px #0c121b,
			0 1px 0 #0c121b;
		transition: left 120ms linear, top 120ms linear;
		filter: drop-shadow(0 0 4px rgba(253, 224, 71, 0.45));
		will-change: left, top, transform;
	}
	.waypoint-note {
		flex: 0 0 auto;
		margin: 0;
		font-size: 0.66rem;
		color: #7dd3fc;
	}
</style>
