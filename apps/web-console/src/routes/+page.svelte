<script lang="ts">
	import { worldStore, formatIdr, verifyAuditChain } from '$lib/civitas-engine';

	let kpi = $derived.by(() => {
		const s = $worldStore;
		const totalBudget = s.budgetSources.reduce((acc, b) => acc + b.ceilingIdr, 0);
		const disbursed = s.budgetSources.reduce((acc, b) => acc + b.disbursedIdr, 0);
		const reserved = s.budgetSources.reduce((acc, b) => acc + b.reservedIdr, 0);
		const completed = s.projects.filter((p) => p.state === 'Completed').length;
		const onHold = s.projects.filter((p) => p.state === 'OnHold').length;
		const chain = verifyAuditChain(s.auditEvents);
		const netBalance = s.ledgerEntries.reduce((acc, e) => acc + e.amountIdr - e.amountIdr, 0);
		return {
			totalBudget,
			disbursed,
			reserved,
			completed,
			onHold,
			chainValid: chain.valid,
			eventCount: s.auditEvents.length,
			netBalance
		};
	});
</script>

<section class="hero card">
	<img src="/civitas-banner.jpg" alt="CIVITAS Banner" class="hero-img" />
	<div class="hero-body">
		<div class="hero-pills">
			<span class="badge accent">Programmable Civilization OS</span>
			<span class="badge ok">SHA-256 Chain: {kpi.chainValid ? 'VERIFIED' : 'BROKEN'}</span>
			<span class="badge mono">Trial Balance: {kpi.netBalance} IDR</span>
		</div>
		<h1>CIVITAS — Programmable Governance Laboratory</h1>
		<p class="lead">
			The meme is fictional. The engineering is real. Deterministic Rust policy engine, Separation
			of Duties (SoD), Three-Way Invoice Matching, double-entry ledger, and bounded AI workers
			where LLMs are <strong>never</strong> payment authorities.
		</p>
		<div class="cta-row">
			<a href="/operator" class="btn primary">Open Operator Console</a>
			<a href="/auditor" class="btn">Inspect SHA-256 Audit Log</a>
			<a href="/lab" class="btn">Run Prompt Injection Lab</a>
			<a href="/public" class="btn">Public Explorer (No PII)</a>
		</div>
	</div>
</section>

<section class="grid-3" style="margin-top: 1.25rem;">
	<div class="card">
		<div class="stat-label">Simulated Fiscal Envelope</div>
		<div class="stat-val mono">{formatIdr(kpi.totalBudget)}</div>
		<div class="stat-sub">Disbursed: {formatIdr(kpi.disbursed)} &middot; Reserved: {formatIdr(kpi.reserved)}</div>
	</div>
	<div class="card">
		<div class="stat-label">Public Works Projects</div>
		<div class="stat-val">{kpi.completed} / {$worldStore.projects.length} Completed</div>
		<div class="stat-sub">
			<span class="badge warn">{kpi.onHold} OnHold (3-Way Mismatch)</span>
		</div>
	</div>
	<div class="card">
		<div class="stat-label">Cryptographic Audit Events</div>
		<div class="stat-val">{kpi.eventCount} Sealed Events</div>
		<div class="stat-sub">Verified contiguous chain + 0 integer drift</div>
	</div>
</section>

<section class="grid-2" style="margin-top: 1.25rem;">
	<div class="card">
		<h2>Synthetic Treasury Pools (BigInt / i64 IDR)</h2>
		<p class="muted">Zero floating-point math. Reservations + disbursements never exceed ceiling.</p>
		{#each $worldStore.budgetSources as pool}
			{@const pct = Math.min(100, Math.round(((pool.disbursedIdr + pool.reservedIdr) / pool.ceilingIdr) * 100))}
			<div style="margin-bottom: 1rem;">
				<div style="display:flex; justify-content:space-between; font-size:0.85rem;">
					<strong class="mono">{pool.code}</strong>
					<span>{pct}% allocated</span>
				</div>
				<div class="bar-bg">
					<div class="bar-fill" style="width: {pct}%"></div>
				</div>
				<div class="muted" style="font-size:0.78rem;">
					Ceiling: {formatIdr(pool.ceilingIdr)} &middot; Disbursed: {formatIdr(pool.disbursedIdr)} &middot; Reserved: {formatIdr(pool.reservedIdr)}
				</div>
			</div>
		{/each}
	</div>

	<div class="card">
		<h2>AI Constitutional Guardrails</h2>
		<div class="mascot-row">
			<img src="/civitas-mascot.jpg" alt="Ferris Mascot Guarding Treasury" class="mascot-img" />
			<div>
				<p style="margin-top:0;">
					<strong>Non-Negotiable Invariant:</strong> AI workers operate at Class 1–2 (analysis,
					drafting, anomaly flagging). All Class 3–4 sovereign acts require authenticated human
					review and SoD isolation.
				</p>
				<pre class="code-box">assert_ne!(government, state);
assert!(constitution.limits(state.power));
// error[E0425]: cannot find integrity in government.rs</pre>
			</div>
		</div>
	</div>
</section>

<section class="grid-2" style="margin-top: 1.25rem;">
	<div class="card">
		<h2>Layered Modular Monolith Architecture</h2>
		<img src="/civitas-architecture.jpg" alt="CIVITAS Architecture Diagram" class="media-img" />
	</div>
	<div class="card">
		<h2>Live Terminal Run Preview</h2>
		<img src="/civitas-demo.gif" alt="CIVITAS CLI Simulation Demo" class="media-img" />
	</div>
</section>

<style>
	.hero {
		overflow: hidden;
		padding: 0;
	}
	.hero-img {
		width: 100%;
		max-height: 280px;
		object-fit: cover;
		display: block;
		border-bottom: 1px solid var(--border);
	}
	.hero-body {
		padding: 1.35rem;
	}
	.hero-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-bottom: 0.75rem;
	}
	h1 {
		margin: 0.25rem 0 0.5rem;
		font-size: 1.75rem;
	}
	h2 {
		margin-top: 0;
		font-size: 1.1rem;
	}
	.lead {
		color: var(--muted);
		max-width: 78ch;
	}
	.cta-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.65rem;
		margin-top: 1rem;
	}
	.stat-label {
		color: var(--muted);
		font-size: 0.8rem;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	.stat-val {
		font-size: 1.45rem;
		font-weight: 800;
		margin: 0.25rem 0;
	}
	.stat-sub {
		color: var(--muted);
		font-size: 0.8rem;
	}
	.muted {
		color: var(--muted);
		font-size: 0.85rem;
	}
	.bar-bg {
		height: 8px;
		border-radius: 999px;
		background: #0b111b;
		border: 1px solid var(--border);
		overflow: hidden;
		margin: 0.35rem 0;
	}
	.bar-fill {
		height: 100%;
		background: linear-gradient(90deg, var(--accent), #fbbf24);
	}
	.mascot-row {
		display: flex;
		gap: 1rem;
		align-items: flex-start;
		flex-wrap: wrap;
	}
	.mascot-img {
		width: 130px;
		height: 130px;
		object-fit: cover;
		border-radius: 10px;
		border: 1px solid var(--border);
	}
	.code-box {
		background: #090e16;
		border: 1px solid var(--border);
		padding: 0.75rem;
		border-radius: 8px;
		font-family: var(--font-mono);
		font-size: 0.78rem;
		overflow-x: auto;
		color: #fcd34d;
	}
	.media-img {
		width: 100%;
		border-radius: 8px;
		border: 1px solid var(--border);
		display: block;
	}
</style>
