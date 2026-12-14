<script lang="ts">
	import { worldStore, toPublicViews, formatIdr, submitCommunityReport } from '$lib/civitas-engine';

	let showOcds = $state(false);
	let category = $state('Drainage');
	let locationLabel = $state('Sector 2 RW 05');
	let summary = $state('');

	let publicViews = $derived(toPublicViews($worldStore.projects));

	let ocdsPackage = $derived({
		version: '1.1',
		license: 'https://opensource.org/licenses/Apache-2.0',
		publisher: { name: 'CIVITAS Public Works Simulator' },
		releases: publicViews.map((v) => ({
			ocid: `ocds-civitas-${v.project_id}`,
			id: `rel-${v.project_id}`,
			date: v.updated_at,
			tag: [v.state.toLowerCase()],
			planning: {
				budget: { amount: { amount: v.estimated_budget_idr, currency: 'IDR' } },
				rationale: v.category
			},
			tender: { id: v.project_id, title: v.title, status: v.state },
			contracts: v.contracted_amount_idr
				? [{ id: `ctr-${v.project_id}`, value: { amount: v.contracted_amount_idr, currency: 'IDR' } }]
				: [],
			implementation: {
				transactions: v.settled_amount_idr
					? [{ id: `stl-${v.project_id}`, value: { amount: v.settled_amount_idr, currency: 'IDR' } }]
					: []
			}
		}))
	});

	function onReportSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (!summary.trim()) return;
		submitCommunityReport(category, locationLabel, summary.trim());
		summary = '';
	}
</script>

<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem;">
	<div>
		<h1 style="margin:0;">Public Transparency Explorer</h1>
		<p style="margin:0.25rem 0 0; color:var(--muted);">
			Allowlist <span class="mono">PublicProjectView</span> projection only. Zero internal
			<span class="mono">ActorId</span>, <span class="mono">StageActors</span>, review remarks,
			or vendor COI flags leave the internal boundary.
		</p>
	</div>
	<button onclick={() => (showOcds = !showOcds)}>
		{showOcds ? 'Hide OCDS 1.1 JSON' : 'Inspect OCDS 1.1 Export'}
	</button>
</div>

{#if showOcds}
	<div class="card" style="margin-top: 1rem;">
		<h3 style="margin-top:0;">Open Contracting Data Standard (OCDS 1.1) Sanitized Feed</h3>
		<pre class="json-box">{JSON.stringify(ocdsPackage, null, 2)}</pre>
	</div>
{/if}

<div class="card" style="margin-top: 1rem; overflow-x:auto;">
	<table>
		<thead>
			<tr>
				<th>ID</th>
				<th>Project</th>
				<th>Category</th>
				<th>State</th>
				<th>Estimated Budget</th>
				<th>Contracted</th>
				<th>Settled</th>
			</tr>
		</thead>
		<tbody>
			{#each publicViews as p}
				<tr>
					<td class="mono">{p.project_id}</td>
					<td><strong>{p.title}</strong></td>
					<td>{p.category}</td>
					<td>
						<span
							class="badge {p.state === 'Completed'
								? 'ok'
								: p.state === 'OnHold'
									? 'warn'
									: 'accent'}"
						>
							{p.state}
						</span>
					</td>
					<td class="mono">{formatIdr(p.estimated_budget_idr)}</td>
					<td class="mono">{formatIdr(p.contracted_amount_idr)}</td>
					<td class="mono">{formatIdr(p.settled_amount_idr)}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<section class="grid-2" style="margin-top: 1.25rem;">
	<div class="card">
		<h2 style="margin-top:0;">Submit Anonymous Community Field Report</h2>
		<p style="color:var(--muted); font-size:0.85rem;">
			Public field observations never require identity PII or national ID numbers.
		</p>
		<form onsubmit={onReportSubmit} style="display:flex; flex-direction:column; gap:0.75rem;">
			<div>
				<label for="rep-cat" style="font-size:0.8rem; color:var(--muted);">Category</label>
				<select id="rep-cat" bind:value={category}>
					<option value="Drainage">Drainage</option>
					<option value="Roads">Roads</option>
					<option value="Sanitation">Sanitation</option>
					<option value="Water">Water</option>
					<option value="Environment">Environment</option>
				</select>
			</div>
			<div>
				<label for="rep-loc" style="font-size:0.8rem; color:var(--muted);">Neighborhood / Corridor</label>
				<input id="rep-loc" bind:value={locationLabel} required />
			</div>
			<div>
				<label for="rep-sum" style="font-size:0.8rem; color:var(--muted);">Observed Condition</label>
				<textarea
					id="rep-sum"
					rows="3"
					placeholder="Describe pothole, broken street lamp, or stormwater blockage..."
					bind:value={summary}
					required
				></textarea>
			</div>
			<button type="submit" class="primary">Submit Public Need Report</button>
		</form>
	</div>

	<div class="card">
		<h2 style="margin-top:0;">Recent Community Observations ({$worldStore.communityReports.length})</h2>
		{#each $worldStore.communityReports as r}
			<div style="border-bottom:1px solid var(--border); padding:0.65rem 0;">
				<div style="display:flex; justify-content:space-between; font-size:0.8rem;">
					<span class="badge accent">{r.category}</span>
					<span class="mono" style="color:var(--muted);">{r.locationLabel}</span>
				</div>
				<p style="margin:0.35rem 0 0; font-size:0.9rem;">{r.summary}</p>
			</div>
		{/each}
	</div>
</section>

<style>
	.json-box {
		background: #080d14;
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 0.85rem;
		max-height: 320px;
		overflow: auto;
		font-family: var(--font-mono);
		font-size: 0.78rem;
		color: #bae6fd;
	}
</style>
