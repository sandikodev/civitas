<script lang="ts">
	import '../app.css';
	import { page } from '$app/stores';
	import { worldStore, SIM_ACTORS, resetWorld } from '$lib/civitas-engine';

	let { children } = $props();
</script>

<div class="shell">
	<header class="topbar">
		<div class="brand">
			<img src="/civitas-emblem.jpg" alt="CIVITAS Crest" class="crest" />
			<div>
				<div class="title-row">
					<span class="brand-name">CIVITAS.RS</span>
					<span class="badge accent mono">v0.1.0-alpha</span>
				</div>
				<div class="tagline">Civilization is a protocol. Humanity is the runtime.</div>
			</div>
		</div>

		<nav class="nav">
			<a href="/" class:active={$page.url.pathname === '/'}>Overview</a>
			<a href="/public" class:active={$page.url.pathname === '/public'}>Public Explorer</a>
			<a href="/operator" class:active={$page.url.pathname === '/operator'}>Operator Console</a>
			<a href="/auditor" class:active={$page.url.pathname === '/auditor'}>Auditor Console</a>
			<a href="/lab" class:active={$page.url.pathname === '/lab'}>Adversarial Lab</a>
		</nav>

		<div class="actor-bar">
			<label for="active-actor" class="actor-label">Active Identity:</label>
			<select
				id="active-actor"
				value={$worldStore.activeActorId}
				onchange={(e) => {
					const val = e.currentTarget.value;
					worldStore.update((s) => ({ ...s, activeActorId: val, lastNotification: null }));
				}}
			>
				{#each SIM_ACTORS as act}
					<option value={act.id}>{act.label}</option>
				{/each}
			</select>
			<button onclick={resetWorld} title="Reset synthetic simulation world">Reset</button>
		</div>
	</header>

	<div class="disclaimer-strip">
		<span class="mono">SIMULATION SANDBOX:</span> Experimental open-source programmable governance
		simulator &middot; No real currency, government credentials, or citizen PII &middot;
		Deterministic PolicyEngine + SoD enforced server-side.
	</div>

	{#if $worldStore.lastNotification}
		<div class="container" style="padding-bottom: 0;">
			<div
				class="toast {$worldStore.lastNotification.kind}"
				role="status"
			>
				<strong>
					{$worldStore.lastNotification.kind === 'ok'
						? 'OK'
						: $worldStore.lastNotification.kind === 'hold'
							? 'ON HOLD'
							: 'POLICY BLOCKED'}:
				</strong>
				{$worldStore.lastNotification.message}
			</div>
		</div>
	{/if}

	<main class="container">
		{@render children()}
	</main>

	<footer class="footer">
		<div class="container footer-inner">
			<span class="mono">error[E0425]: cannot find integrity in government.rs</span>
			<span>
				Apache-2.0 Open Source &middot;
				<a href="https://github.com/sandikodev/civitas" target="_blank" rel="noreferrer">
					github.com/sandikodev/civitas
				</a>
			</span>
		</div>
	</footer>
</div>

<style>
	.shell {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
	}
	.topbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.85rem 1.5rem;
		background: #0c131e;
		border-bottom: 1px solid var(--border);
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.crest {
		width: 42px;
		height: 42px;
		border-radius: 10px;
		object-fit: cover;
		border: 1px solid var(--border);
	}
	.title-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.brand-name {
		font-weight: 800;
		font-size: 1.05rem;
		letter-spacing: 0.04em;
	}
	.tagline {
		font-size: 0.75rem;
		color: var(--muted);
	}
	.nav {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
	}
	.nav a {
		color: var(--muted);
		padding: 0.45rem 0.75rem;
		border-radius: 8px;
		font-size: 0.875rem;
		font-weight: 600;
	}
	.nav a:hover,
	.nav a.active {
		color: var(--text);
		background: var(--bg-elevated);
		text-decoration: none;
	}
	.nav a.active {
		border: 1px solid var(--accent);
		color: var(--accent);
	}
	.actor-bar {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 280px;
	}
	.actor-label {
		font-size: 0.75rem;
		color: var(--muted);
		white-space: nowrap;
	}
	.disclaimer-strip {
		background: #0d1624;
		border-bottom: 1px solid var(--border);
		padding: 0.4rem 1.5rem;
		font-size: 0.75rem;
		color: var(--muted);
		text-align: center;
	}
	.toast {
		padding: 0.75rem 1rem;
		border-radius: 10px;
		font-size: 0.875rem;
		border: 1px solid var(--border);
	}
	.toast.ok {
		background: var(--ok-soft);
		border-color: rgba(34, 197, 94, 0.45);
		color: #bbf7d0;
	}
	.toast.hold {
		background: var(--warn-soft);
		border-color: rgba(234, 179, 8, 0.45);
		color: #fef08a;
	}
	.toast.blocked {
		background: var(--danger-soft);
		border-color: rgba(239, 68, 68, 0.45);
		color: #fecaca;
	}
	main {
		flex: 1;
		width: 100%;
	}
	.footer {
		border-top: 1px solid var(--border);
		background: #0c131e;
		font-size: 0.8rem;
		color: var(--muted);
	}
	.footer-inner {
		display: flex;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.75rem;
	}
</style>
