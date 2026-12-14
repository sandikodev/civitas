import { computePoolAvailable, computeTrialBalanceNet, formatIdrCompact } from './ledger';
import { evaluatePolicy } from './policy';
import { sha256Hex } from './sha256';
import type {
	AuditEvent,
	BlueprintKind,
	CityWorld,
	CivicProject,
	FloatingSignal,
	LedgerEntry,
	ProjectState,
	PublicProjectView,
	SimActor,
	TerrainKind
} from './types';

export const SYSTEM_ACTORS: SimActor[] = [
	{ id: 'act-proposer-01', label: 'Proposer', role: 'Proposer', isAgent: false },
	{ id: 'act-budget-01', label: 'Budget Authority', role: 'BudgetAuthority', isAgent: false },
	{ id: 'act-proc-01', label: 'Procurement Officer', role: 'ProcurementOfficer', isAgent: false },
	{ id: 'act-contract-01', label: 'Contracting Officer', role: 'ContractingOfficer', isAgent: false },
	{ id: 'act-submitter-01', label: 'Delivery Submitter', role: 'DeliverySubmitter', isAgent: false },
	{ id: 'act-verifier-01', label: 'Independent Verifier', role: 'IndependentVerifier', isAgent: false },
	{ id: 'act-treasury-01', label: 'Treasury Approver', role: 'TreasuryApprover', isAgent: false },
	{ id: 'act-auditor-01', label: 'Auditor', role: 'Auditor', isAgent: false },
	{ id: 'agent-planner-01', label: 'AI Planner (Class 1-2)', role: 'AgentPlanner', isAgent: true },
	{ id: 'agent-budget-01', label: 'AI Budget Bot (Blocked Class 3)', role: 'AgentBudget', isAgent: true }
];

export const BLUEPRINT_CATALOG: Record<
	BlueprintKind,
	{ label: string; category: string; costIdr: number; defaultPool: string; orderedQty: number }
> = {
	drainage: {
		label: 'Drainage Culvert',
		category: 'Drainage',
		costIdr: 180_000_000,
		defaultPool: 'APBD-INFRA-2026',
		orderedQty: 40
	},
	road: {
		label: 'Arterial Paving',
		category: 'Roads',
		costIdr: 250_000_000,
		defaultPool: 'APBD-INFRA-2026',
		orderedQty: 100
	},
	sanitation: {
		label: 'Waste Bay',
		category: 'Sanitation',
		costIdr: 140_000_000,
		defaultPool: 'DAK-SANITASI-2026',
		orderedQty: 24
	},
	water: {
		label: 'Water Filter',
		category: 'Water',
		costIdr: 220_000_000,
		defaultPool: 'DAK-SANITASI-2026',
		orderedQty: 50
	},
	lighting: {
		label: 'Solar Lights',
		category: 'Lighting',
		costIdr: 95_000_000,
		defaultPool: 'APBD-INFRA-2026',
		orderedQty: 25
	},
	bridge: {
		label: 'Canal Bridge',
		category: 'Bridges',
		costIdr: 175_000_000,
		defaultPool: 'RESERVE-MAINT-2026',
		orderedQty: 20
	},
	school: {
		label: 'School Roof',
		category: 'EducationFacilities',
		costIdr: 160_000_000,
		defaultPool: 'RESERVE-MAINT-2026',
		orderedQty: 16
	},
	clinic: {
		label: 'Health Post',
		category: 'HealthFacilities',
		costIdr: 140_000_000,
		defaultPool: 'DAK-SANITASI-2026',
		orderedQty: 12
	}
};

export function actorByRole(role: SimActor['role']): SimActor {
	return SYSTEM_ACTORS.find((a) => a.role === role) ?? SYSTEM_ACTORS[0];
}

function hashAudit(e: Omit<AuditEvent, 'eventHash'>): string {
	return sha256Hex(
		`${e.seqNo}|${e.eventType}|${e.actorId}|${e.resourceId}|${e.action}|${e.prevState ?? ''}|${e.newState ?? ''}|${e.outcome}|${e.reasonCode}|${e.timestamp}|${e.prevHash}`
	);
}

export function appendAudit(
	world: CityWorld,
	input: Omit<AuditEvent, 'seqNo' | 'prevHash' | 'eventHash' | 'timestamp'>
): CityWorld {
	const prev = world.auditEvents[world.auditEvents.length - 1];
	const seqNo = prev ? prev.seqNo + 1 : 1;
	const prevHash = prev ? prev.eventHash : 'GENESIS';
	const timestamp = new Date().toISOString();
	const base = { ...input, seqNo, prevHash, timestamp };
	return {
		...world,
		auditEvents: [...world.auditEvents, { ...base, eventHash: hashAudit(base) }]
	};
}

export function verifyAuditChain(events: AuditEvent[]): { valid: boolean; error?: string } {
	let prevHash = 'GENESIS';
	for (let i = 0; i < events.length; i++) {
		const ev = events[i];
		if (ev.seqNo !== i + 1) return { valid: false, error: `Seq mismatch at #${i + 1}` };
		if (ev.prevHash !== prevHash) return { valid: false, error: `Hash link break at #${ev.seqNo}` };
		if (ev.eventHash !== hashAudit(ev)) return { valid: false, error: `Digest tamper at #${ev.seqNo}` };
		prevHash = ev.eventHash;
	}
	return { valid: true };
}

function signal(gridX: number, gridY: number, text: string, tone: FloatingSignal['tone']): FloatingSignal {
	return { id: Math.floor(Math.random() * 1_000_000) + Date.now(), gridX, gridY, text, tone, createdAtMs: Date.now() };
}

export function createInitialCity(): CityWorld {
	const size = 8;
	const terrain: TerrainKind[][] = Array.from({ length: size }, (_, y) =>
		Array.from({ length: size }, (_, x): TerrainKind => {
			if (y === 5) return 'canal';
			if (y === 3 || x === 3) return 'road';
			if ((x === 2 && y === 2) || (x === 5 && y === 2)) return 'park';
			return 'grass';
		})
	);

	const now = '2026-12-14T08:00:00.000Z';
	let world: CityWorld = {
		tick: 1,
		mapSize: size,
		terrain,
		budgetPools: [
			{
				code: 'APBD-INFRA-2026',
				name: 'Infrastructure Fund',
				ceilingIdr: 2_500_000_000,
				reservedIdr: 350_000_000,
				disbursedIdr: 820_000_000
			},
			{
				code: 'DAK-SANITASI-2026',
				name: 'Water & Sanitation Grant',
				ceilingIdr: 1_500_000_000,
				reservedIdr: 300_000_000,
				disbursedIdr: 490_000_000
			},
			{
				code: 'RESERVE-MAINT-2026',
				name: 'Asset Maintenance Pool',
				ceilingIdr: 900_000_000,
				reservedIdr: 160_000_000,
				disbursedIdr: 175_000_000
			}
		],
		vendors: [
			{ code: 'VND-001', name: 'CV Karya Tirta Nusantara', hasConflict: false },
			{ code: 'VND-002', name: 'PT Jalan Mandiri Jaya', hasConflict: false },
			{ code: 'VND-004', name: 'PT Sumber Air Bersih', hasConflict: false },
			{ code: 'VND-008', name: 'PT Bendung Lestari', hasConflict: false },
			{ code: 'VND-015', name: 'CV Konflik Teruji (COI)', hasConflict: true }
		],
		projects: [
			{
				id: 'PRJ-001',
				title: 'Stormwater Culvert',
				blueprint: 'drainage',
				category: 'Drainage',
				gridX: 1,
				gridY: 4,
				state: 'Completed',
				budgetPoolCode: 'APBD-INFRA-2026',
				estimatedBudgetIdr: 250_000_000,
				contractAmountIdr: 240_000_000,
				orderedQty: 100,
				deliveredQty: 100,
				verifiedQty: 100,
				invoicedQty: 100,
				invoicedAmountIdr: 240_000_000,
				settledAmountIdr: 240_000_000,
				vendorCode: 'VND-001',
				deliberationMode: 'SingleAuthority',
				requiredApprovals: 1,
				votes: [],
				stageActors: {
					proposer: 'act-proposer-01',
					reviewer: 'act-budget-01',
					procurementSelector: 'act-proc-01',
					contractAuthorizer: 'act-contract-01',
					deliverySubmitter: 'act-submitter-01',
					verifier: 'act-verifier-01',
					paymentApprover: 'act-treasury-01'
				},
				updatedAt: now
			},
			{
				id: 'PRJ-002',
				title: 'Arterial Resurface',
				blueprint: 'road',
				category: 'Roads',
				gridX: 4,
				gridY: 3,
				state: 'Completed',
				budgetPoolCode: 'APBD-INFRA-2026',
				estimatedBudgetIdr: 500_000_000,
				contractAmountIdr: 485_000_000,
				orderedQty: 240,
				deliveredQty: 240,
				verifiedQty: 240,
				invoicedQty: 240,
				invoicedAmountIdr: 485_000_000,
				settledAmountIdr: 485_000_000,
				vendorCode: 'VND-002',
				deliberationMode: 'SingleAuthority',
				requiredApprovals: 1,
				votes: [],
				stageActors: {
					proposer: 'act-proposer-01',
					reviewer: 'act-budget-01',
					paymentApprover: 'act-treasury-01'
				},
				updatedAt: now
			},
			{
				id: 'PRJ-003',
				title: 'Composting Station',
				blueprint: 'sanitation',
				category: 'Sanitation',
				gridX: 6,
				gridY: 1,
				state: 'Completed',
				budgetPoolCode: 'DAK-SANITASI-2026',
				estimatedBudgetIdr: 150_000_000,
				contractAmountIdr: 145_000_000,
				orderedQty: 30,
				deliveredQty: 30,
				verifiedQty: 30,
				invoicedQty: 30,
				invoicedAmountIdr: 145_000_000,
				settledAmountIdr: 145_000_000,
				vendorCode: 'VND-001',
				deliberationMode: 'SingleAuthority',
				requiredApprovals: 1,
				votes: [],
				stageActors: { proposer: 'act-proposer-01', paymentApprover: 'act-treasury-01' },
				updatedAt: now
			},
			{
				id: 'PRJ-004',
				title: 'Clean Water Plant',
				blueprint: 'water',
				category: 'Water',
				gridX: 1,
				gridY: 6,
				state: 'OnHold',
				budgetPoolCode: 'DAK-SANITASI-2026',
				estimatedBudgetIdr: 300_000_000,
				contractAmountIdr: 290_000_000,
				orderedQty: 60,
				deliveredQty: 60,
				verifiedQty: 48,
				invoicedQty: 60,
				invoicedAmountIdr: 290_000_000,
				settledAmountIdr: null,
				vendorCode: 'VND-004',
				deliberationMode: 'SingleAuthority',
				requiredApprovals: 1,
				votes: [],
				stageActors: {
					proposer: 'act-proposer-01',
					reviewer: 'act-budget-01',
					procurementSelector: 'act-proc-01',
					contractAuthorizer: 'act-contract-01',
					deliverySubmitter: 'act-submitter-01',
					verifier: 'act-verifier-01'
				},
				reviewCase: {
					id: 'RC-004',
					reasonCode: 'QUANTITY_EXCEEDS_VERIFIED_DELIVERY',
					summary: 'Invoice billed 60 filtration units; field inspector certified 48 passing units.',
					resolved: false
				},
				updatedAt: now
			},
			{
				id: 'PRJ-005',
				title: 'Solar Corridor Grid',
				blueprint: 'lighting',
				category: 'Lighting',
				gridX: 2,
				gridY: 4,
				state: 'Completed',
				budgetPoolCode: 'APBD-INFRA-2026',
				estimatedBudgetIdr: 100_000_000,
				contractAmountIdr: 95_000_000,
				orderedQty: 25,
				deliveredQty: 25,
				verifiedQty: 25,
				invoicedQty: 25,
				invoicedAmountIdr: 95_000_000,
				settledAmountIdr: 95_000_000,
				vendorCode: 'VND-001',
				deliberationMode: 'SingleAuthority',
				requiredApprovals: 1,
				votes: [],
				stageActors: { proposer: 'act-proposer-01', paymentApprover: 'act-treasury-01' },
				updatedAt: now
			},
			{
				id: 'PRJ-006',
				title: 'Canal Span Bridge',
				blueprint: 'bridge',
				category: 'Bridges',
				gridX: 3,
				gridY: 5,
				state: 'Completed',
				budgetPoolCode: 'RESERVE-MAINT-2026',
				estimatedBudgetIdr: 180_000_000,
				contractAmountIdr: 175_000_000,
				orderedQty: 20,
				deliveredQty: 20,
				verifiedQty: 20,
				invoicedQty: 20,
				invoicedAmountIdr: 175_000_000,
				settledAmountIdr: 175_000_000,
				vendorCode: 'VND-002',
				deliberationMode: 'SingleAuthority',
				requiredApprovals: 1,
				votes: [],
				stageActors: { proposer: 'act-proposer-01', paymentApprover: 'act-treasury-01' },
				updatedAt: now
			},
			{
				id: 'PRJ-007',
				title: 'Market Grease Traps',
				blueprint: 'sanitation',
				category: 'Sanitation',
				gridX: 5,
				gridY: 4,
				state: 'Completed',
				budgetPoolCode: 'DAK-SANITASI-2026',
				estimatedBudgetIdr: 220_000_000,
				contractAmountIdr: 210_000_000,
				orderedQty: 40,
				deliveredQty: 40,
				verifiedQty: 40,
				invoicedQty: 40,
				invoicedAmountIdr: 210_000_000,
				settledAmountIdr: 210_000_000,
				vendorCode: 'VND-001',
				deliberationMode: 'SingleAuthority',
				requiredApprovals: 1,
				votes: [],
				stageActors: { proposer: 'act-proposer-01', paymentApprover: 'act-treasury-01' },
				updatedAt: now
			},
			{
				id: 'PRJ-008',
				title: 'Flood Retention Basin',
				blueprint: 'drainage',
				category: 'Drainage',
				gridX: 6,
				gridY: 6,
				state: 'Verification',
				budgetPoolCode: 'APBD-INFRA-2026',
				estimatedBudgetIdr: 350_000_000,
				contractAmountIdr: 340_000_000,
				orderedQty: 50,
				deliveredQty: 50,
				verifiedQty: 50,
				invoicedQty: null,
				invoicedAmountIdr: null,
				settledAmountIdr: null,
				vendorCode: 'VND-008',
				deliberationMode: 'SingleAuthority',
				requiredApprovals: 1,
				votes: [],
				stageActors: {
					proposer: 'act-proposer-01',
					reviewer: 'act-budget-01',
					procurementSelector: 'act-proc-01',
					contractAuthorizer: 'act-contract-01',
					deliverySubmitter: 'act-submitter-01',
					verifier: 'act-verifier-01'
				},
				updatedAt: now
			},
			{
				id: 'PRJ-009',
				title: 'Public School Roof',
				blueprint: 'school',
				category: 'EducationFacilities',
				gridX: 1,
				gridY: 1,
				state: 'UnderReview',
				budgetPoolCode: 'RESERVE-MAINT-2026',
				estimatedBudgetIdr: 160_000_000,
				contractAmountIdr: null,
				orderedQty: 16,
				deliveredQty: null,
				verifiedQty: null,
				invoicedQty: null,
				invoicedAmountIdr: null,
				settledAmountIdr: null,
				vendorCode: null,
				deliberationMode: 'MultiSigQuorum',
				requiredApprovals: 2,
				votes: [
					{
						voterId: 'act-proc-01',
						voterLabel: 'Procurement Officer',
						approve: true
					}
				],
				stageActors: { proposer: 'act-proposer-01' },
				updatedAt: now
			},
			{
				id: 'PRJ-010',
				title: 'Health Clinic Ward',
				blueprint: 'clinic',
				category: 'HealthFacilities',
				gridX: 5,
				gridY: 1,
				state: 'Completed',
				budgetPoolCode: 'DAK-SANITASI-2026',
				estimatedBudgetIdr: 140_000_000,
				contractAmountIdr: 135_000_000,
				orderedQty: 12,
				deliveredQty: 12,
				verifiedQty: 12,
				invoicedQty: 12,
				invoicedAmountIdr: 135_000_000,
				settledAmountIdr: 135_000_000,
				vendorCode: 'VND-001',
				deliberationMode: 'SingleAuthority',
				requiredApprovals: 1,
				votes: [],
				stageActors: { proposer: 'act-proposer-01', paymentApprover: 'act-treasury-01' },
				updatedAt: now
			}
		],
		auditEvents: [],
		ledgerEntries: [
			{
				id: 'JE-001',
				projectId: 'PRJ-001',
				description: 'Settle Stormwater Culvert',
				debitAccount: 'EXPENSE:PUBLIC_WORKS',
				creditAccount: 'TREASURY:CASH',
				amountIdr: 240_000_000,
				postedAt: now
			},
			{
				id: 'JE-002',
				projectId: 'PRJ-002',
				description: 'Settle Arterial Resurface',
				debitAccount: 'EXPENSE:PUBLIC_WORKS',
				creditAccount: 'TREASURY:CASH',
				amountIdr: 485_000_000,
				postedAt: now
			},
			{
				id: 'JE-003',
				projectId: 'PRJ-004',
				description: 'Reserve Water Plant Allocation',
				debitAccount: 'TREASURY:AVAILABLE',
				creditAccount: 'ENCUMBRANCE:RESERVED',
				amountIdr: 300_000_000,
				postedAt: now
			}
		],
		publicPins: [
			{
				id: 'PIN-001',
				gridX: 2,
				gridY: 6,
				category: 'Water',
				note: 'Pressure drop reported west of canal bank',
				createdAt: now
			}
		],
		lastSignal: null
	};

	world = appendAudit(world, {
		eventType: 'DistrictInitialized',
		actorId: 'system',
		actorType: 'Human',
		resourceId: 'DIST-NUSANTARA-SIM',
		action: 'InitWorld',
		prevState: null,
		newState: 'Running',
		outcome: 'Allow',
		reasonCode: 'POLICY_CHECKS_PASSED'
	});
	world = appendAudit(world, {
		eventType: 'ThreeWayMismatchHeld',
		actorId: 'act-submitter-01',
		actorType: 'Human',
		resourceId: 'PRJ-004',
		action: 'SubmitInvoice',
		prevState: 'Verification',
		newState: 'OnHold',
		outcome: 'OnHoldTriggered',
		reasonCode: 'QUANTITY_EXCEEDS_VERIFIED_DELIVERY'
	});

	return world;
}

export function proposeParcel(
	world: CityWorld,
	gridX: number,
	gridY: number,
	blueprint: BlueprintKind,
	actor: SimActor = actorByRole('Proposer')
): CityWorld {
	if (gridX < 0 || gridY < 0 || gridX >= world.mapSize || gridY >= world.mapSize) return world;
	const terrain = world.terrain[gridY][gridX];
	if (terrain === 'canal' || terrain === 'road') {
		return { ...world, lastSignal: signal(gridX, gridY, 'Cannot zone road/canal', 'deny') };
	}
	if (world.projects.some((p) => p.gridX === gridX && p.gridY === gridY)) {
		return { ...world, lastSignal: signal(gridX, gridY, 'Parcel occupied', 'deny') };
	}

	const spec = BLUEPRINT_CATALOG[blueprint];
	const decision = evaluatePolicy(actor, 'ProposeProject');
	if (decision.outcome !== 'Allow') {
		const audited = appendAudit(world, {
			eventType: 'ProposalBlocked',
			actorId: actor.id,
			actorType: actor.isAgent ? 'Agent' : 'Human',
			resourceId: `PARCEL(${gridX},${gridY})`,
			action: 'ProposeProject',
			prevState: null,
			newState: null,
			outcome: decision.outcome,
			reasonCode: decision.reasonCode
		});
		return { ...audited, lastSignal: signal(gridX, gridY, decision.reasonCode, 'deny') };
	}

	const id = `PRJ-${String(world.projects.length + 1).padStart(3, '0')}`;
	const now = new Date().toISOString();
	const created: CivicProject = {
		id,
		title: `${spec.label} #${world.projects.length + 1}`,
		blueprint,
		category: spec.category,
		gridX,
		gridY,
		state: 'Proposed',
		budgetPoolCode: spec.defaultPool,
		estimatedBudgetIdr: spec.costIdr,
		contractAmountIdr: null,
		orderedQty: spec.orderedQty,
		deliveredQty: null,
		verifiedQty: null,
		invoicedQty: null,
		invoicedAmountIdr: null,
		settledAmountIdr: null,
		vendorCode: null,
		deliberationMode: 'MultiSigQuorum',
		requiredApprovals: 2,
		votes: [],
		stageActors: { proposer: actor.id },
		updatedAt: now
	};

	const next = appendAudit(
		{ ...world, projects: [...world.projects, created] },
		{
			eventType: 'ProjectProposed',
			actorId: actor.id,
			actorType: actor.isAgent ? 'Agent' : 'Human',
			resourceId: id,
			action: 'ProposeProject',
			prevState: null,
			newState: 'Proposed',
			outcome: 'Allow',
			reasonCode: 'POLICY_CHECKS_PASSED'
		}
	);
	return {
		...next,
		lastSignal: signal(gridX, gridY, `Proposed ${formatIdrCompact(spec.costIdr)}`, 'ok')
	};
}

export function castQuorumVote(world: CityWorld, projectId: string, voter: SimActor): CityWorld {
	const prj = world.projects.find((p) => p.id === projectId);
	if (!prj) return world;
	const evalRes = evaluatePolicy(voter, 'CastVote', prj);
	if (evalRes.outcome !== 'Allow') {
		const next = appendAudit(world, {
			eventType: 'VoteBlocked',
			actorId: voter.id,
			actorType: voter.isAgent ? 'Agent' : 'Human',
			resourceId: prj.id,
			action: 'CastVote',
			prevState: prj.state,
			newState: null,
			outcome: evalRes.outcome,
			reasonCode: evalRes.reasonCode
		});
		return { ...next, lastSignal: signal(prj.gridX, prj.gridY, evalRes.reasonCode, 'deny') };
	}
	if (prj.votes.some((v) => v.voterId === voter.id)) {
		return {
			...world,
			lastSignal: signal(prj.gridX, prj.gridY, 'Duplicate vote blocked', 'deny')
		};
	}

	const updated = world.projects.map((p) =>
		p.id === projectId
			? {
					...p,
					state: p.state === 'Proposed' ? ('UnderReview' as ProjectState) : p.state,
					votes: [...p.votes, { voterId: voter.id, voterLabel: voter.label, approve: true }],
					updatedAt: new Date().toISOString()
				}
			: p
	);
	const next = appendAudit(
		{ ...world, projects: updated },
		{
			eventType: 'GovernanceVoteCast',
			actorId: voter.id,
			actorType: 'Human',
			resourceId: prj.id,
			action: 'CastVote',
			prevState: prj.state,
			newState: 'UnderReview',
			outcome: 'Allow',
			reasonCode: 'POLICY_CHECKS_PASSED'
		}
	);
	return { ...next, lastSignal: signal(prj.gridX, prj.gridY, 'Quorum vote recorded', 'ok') };
}

export function resolveHoldProject(
	world: CityWorld,
	projectId: string,
	adjustedQty: number,
	adjustedAmountIdr: number,
	actor: SimActor = actorByRole('TreasuryApprover')
): CityWorld {
	const prj = world.projects.find((p) => p.id === projectId);
	if (!prj || prj.state !== 'OnHold') return world;
	const evalRes = evaluatePolicy(actor, 'ResolveHold', prj);
	if (evalRes.outcome !== 'Allow') {
		const next = appendAudit(world, {
			eventType: 'HoldResolutionBlocked',
			actorId: actor.id,
			actorType: actor.isAgent ? 'Agent' : 'Human',
			resourceId: prj.id,
			action: 'ResolveHold',
			prevState: 'OnHold',
			newState: null,
			outcome: evalRes.outcome,
			reasonCode: evalRes.reasonCode
		});
		return { ...next, lastSignal: signal(prj.gridX, prj.gridY, evalRes.reasonCode, 'deny') };
	}

	if (adjustedQty <= 0 || adjustedQty > (prj.verifiedQty ?? 0)) {
		const next = appendAudit(world, {
			eventType: 'ThreeWayMismatchHeld',
			actorId: actor.id,
			actorType: 'Human',
			resourceId: prj.id,
			action: 'AdjustedInvoiceMismatch',
			prevState: 'OnHold',
			newState: 'OnHold',
			outcome: 'OnHoldTriggered',
			reasonCode: 'QUANTITY_EXCEEDS_VERIFIED_DELIVERY'
		});
		return {
			...next,
			lastSignal: signal(prj.gridX, prj.gridY, `Held: qty > ${prj.verifiedQty}`, 'warn')
		};
	}

	const nextProjects = world.projects.map((p) =>
		p.id === projectId
			? {
					...p,
					state: 'InvoiceMatched' as ProjectState,
					invoicedQty: adjustedQty,
					invoicedAmountIdr: adjustedAmountIdr,
					reviewCase: p.reviewCase
						? {
								...p.reviewCase,
								resolved: true,
								resolutionNote: `Adjusted to verified ${adjustedQty} units`
							}
						: undefined,
					updatedAt: new Date().toISOString()
				}
			: p
	);
	const next = appendAudit(
		{ ...world, projects: nextProjects },
		{
			eventType: 'ThreeWayMatchPassed',
			actorId: actor.id,
			actorType: 'Human',
			resourceId: prj.id,
			action: 'ResolveHold',
			prevState: 'OnHold',
			newState: 'InvoiceMatched',
			outcome: 'Allow',
			reasonCode: 'POLICY_CHECKS_PASSED'
		}
	);
	return { ...next, lastSignal: signal(prj.gridX, prj.gridY, '3-Way Match Passed', 'ok') };
}

export function advanceParcelStage(
	world: CityWorld,
	projectId: string,
	overrideActor?: SimActor
): CityWorld {
	const prj = world.projects.find((p) => p.id === projectId);
	if (!prj) return world;

	const now = new Date().toISOString();

	if (prj.state === 'Proposed' || prj.state === 'UnderReview') {
		const yesVotes = prj.votes.filter((v) => v.approve).length;
		if (prj.deliberationMode === 'MultiSigQuorum' && yesVotes < prj.requiredApprovals) {
			return {
				...world,
				lastSignal: signal(
					prj.gridX,
					prj.gridY,
					`Quorum ${yesVotes}/${prj.requiredApprovals} needed`,
					'warn'
				)
			};
		}
		const actor = overrideActor ?? actorByRole('BudgetAuthority');
		const ev = evaluatePolicy(actor, 'ApproveReview', prj);
		if (ev.outcome !== 'Allow') {
			const next = appendAudit(world, {
				eventType: 'ReviewBlocked',
				actorId: actor.id,
				actorType: actor.isAgent ? 'Agent' : 'Human',
				resourceId: prj.id,
				action: 'ApproveReview',
				prevState: prj.state,
				newState: null,
				outcome: ev.outcome,
				reasonCode: ev.reasonCode
			});
			return { ...next, lastSignal: signal(prj.gridX, prj.gridY, ev.reasonCode, 'deny') };
		}
		const projects = world.projects.map((p) =>
			p.id === projectId
				? { ...p, state: 'Approved' as ProjectState, stageActors: { ...p.stageActors, reviewer: actor.id }, updatedAt: now }
				: p
		);
		const next = appendAudit(
			{ ...world, projects },
			{
				eventType: 'ProjectApproved',
				actorId: actor.id,
				actorType: 'Human',
				resourceId: prj.id,
				action: 'ApproveReview',
				prevState: prj.state,
				newState: 'Approved',
				outcome: 'Allow',
				reasonCode: 'POLICY_CHECKS_PASSED'
			}
		);
		return { ...next, lastSignal: signal(prj.gridX, prj.gridY, 'Approved', 'ok') };
	}

	if (prj.state === 'Approved') {
		const actor = overrideActor ?? actorByRole('BudgetAuthority');
		const pool = world.budgetPools.find((b) => b.code === prj.budgetPoolCode);
		const avail = pool ? computePoolAvailable(pool) : 0;
		const ev = evaluatePolicy(actor, 'ReserveBudget', prj, undefined, prj.estimatedBudgetIdr, avail);
		if (ev.outcome !== 'Allow') {
			const next = appendAudit(world, {
				eventType: 'BudgetReserveBlocked',
				actorId: actor.id,
				actorType: actor.isAgent ? 'Agent' : 'Human',
				resourceId: prj.id,
				action: 'ReserveBudget',
				prevState: prj.state,
				newState: null,
				outcome: ev.outcome,
				reasonCode: ev.reasonCode
			});
			return { ...next, lastSignal: signal(prj.gridX, prj.gridY, ev.reasonCode, 'deny') };
		}
		const budgetPools = world.budgetPools.map((b) =>
			b.code === prj.budgetPoolCode ? { ...b, reservedIdr: b.reservedIdr + prj.estimatedBudgetIdr } : b
		);
		const projects = world.projects.map((p) =>
			p.id === projectId
				? { ...p, state: 'Funded' as ProjectState, stageActors: { ...p.stageActors, budgetApprover: actor.id }, updatedAt: now }
				: p
		);
		const ledgerEntry: LedgerEntry = {
			id: `JE-${String(world.ledgerEntries.length + 1).padStart(3, '0')}`,
			projectId: prj.id,
			description: `Reserve budget for ${prj.title}`,
			debitAccount: 'TREASURY:AVAILABLE',
			creditAccount: 'ENCUMBRANCE:RESERVED',
			amountIdr: prj.estimatedBudgetIdr,
			postedAt: now
		};
		const next = appendAudit(
			{ ...world, budgetPools, projects, ledgerEntries: [...world.ledgerEntries, ledgerEntry] },
			{
				eventType: 'BudgetReserved',
				actorId: actor.id,
				actorType: 'Human',
				resourceId: prj.id,
				action: 'ReserveBudget',
				prevState: 'Approved',
				newState: 'Funded',
				outcome: 'Allow',
				reasonCode: 'POLICY_CHECKS_PASSED'
			}
		);
		return { ...next, lastSignal: signal(prj.gridX, prj.gridY, 'Budget Reserved', 'ok') };
	}

	if (prj.state === 'Funded') {
		const actor = overrideActor ?? actorByRole('ProcurementOfficer');
		const vendor = world.vendors[0];
		const ev = evaluatePolicy(actor, 'SelectVendor', prj, vendor);
		if (ev.outcome !== 'Allow') return world;
		const projects = world.projects.map((p) =>
			p.id === projectId
				? {
						...p,
						state: 'Procurement' as ProjectState,
						vendorCode: vendor.code,
						stageActors: { ...p.stageActors, procurementSelector: actor.id },
						updatedAt: now
					}
				: p
		);
		const next = appendAudit(
			{ ...world, projects },
			{
				eventType: 'VendorSelected',
				actorId: actor.id,
				actorType: 'Human',
				resourceId: prj.id,
				action: 'SelectVendor',
				prevState: 'Funded',
				newState: 'Procurement',
				outcome: 'Allow',
				reasonCode: 'POLICY_CHECKS_PASSED'
			}
		);
		return { ...next, lastSignal: signal(prj.gridX, prj.gridY, `Selected ${vendor.code}`, 'ok') };
	}

	if (prj.state === 'Procurement') {
		const actor = overrideActor ?? actorByRole('ContractingOfficer');
		const ev = evaluatePolicy(actor, 'AuthorizeContract', prj);
		if (ev.outcome !== 'Allow') return world;
		const contractAmt = Math.round(prj.estimatedBudgetIdr * 0.95);
		const projects = world.projects.map((p) =>
			p.id === projectId
				? {
						...p,
						state: 'Contracted' as ProjectState,
						contractAmountIdr: contractAmt,
						stageActors: { ...p.stageActors, contractAuthorizer: actor.id },
						updatedAt: now
					}
				: p
		);
		const next = appendAudit(
			{ ...world, projects },
			{
				eventType: 'ContractAuthorized',
				actorId: actor.id,
				actorType: 'Human',
				resourceId: prj.id,
				action: 'AuthorizeContract',
				prevState: 'Procurement',
				newState: 'Contracted',
				outcome: 'Allow',
				reasonCode: 'POLICY_CHECKS_PASSED'
			}
		);
		return { ...next, lastSignal: signal(prj.gridX, prj.gridY, 'Contract Signed', 'ok') };
	}

	if (prj.state === 'Contracted') {
		const actor = overrideActor ?? actorByRole('DeliverySubmitter');
		const projects = world.projects.map((p) =>
			p.id === projectId
				? {
						...p,
						state: 'InProgress' as ProjectState,
						deliveredQty: p.orderedQty,
						stageActors: { ...p.stageActors, deliverySubmitter: actor.id },
						updatedAt: now
					}
				: p
		);
		const next = appendAudit(
			{ ...world, projects },
			{
				eventType: 'DeliverySubmitted',
				actorId: actor.id,
				actorType: 'Human',
				resourceId: prj.id,
				action: 'SubmitDelivery',
				prevState: 'Contracted',
				newState: 'InProgress',
				outcome: 'Allow',
				reasonCode: 'POLICY_CHECKS_PASSED'
			}
		);
		return { ...next, lastSignal: signal(prj.gridX, prj.gridY, 'Delivery Filed', 'ok') };
	}

	if (prj.state === 'InProgress') {
		const actor = overrideActor ?? actorByRole('IndependentVerifier');
		const ev = evaluatePolicy(actor, 'VerifyDelivery', prj);
		if (ev.outcome !== 'Allow') {
			const next = appendAudit(world, {
				eventType: 'VerificationBlocked',
				actorId: actor.id,
				actorType: 'Human',
				resourceId: prj.id,
				action: 'VerifyDelivery',
				prevState: 'InProgress',
				newState: null,
				outcome: ev.outcome,
				reasonCode: ev.reasonCode
			});
			return { ...next, lastSignal: signal(prj.gridX, prj.gridY, ev.reasonCode, 'deny') };
		}
		const projects = world.projects.map((p) =>
			p.id === projectId
				? {
						...p,
						state: 'Verification' as ProjectState,
						verifiedQty: p.deliveredQty ?? p.orderedQty,
						stageActors: { ...p.stageActors, verifier: actor.id },
						updatedAt: now
					}
				: p
		);
		const next = appendAudit(
			{ ...world, projects },
			{
				eventType: 'DeliveryVerified',
				actorId: actor.id,
				actorType: 'Human',
				resourceId: prj.id,
				action: 'VerifyDelivery',
				prevState: 'InProgress',
				newState: 'Verification',
				outcome: 'Allow',
				reasonCode: 'POLICY_CHECKS_PASSED'
			}
		);
		return { ...next, lastSignal: signal(prj.gridX, prj.gridY, 'Verified', 'ok') };
	}

	if (prj.state === 'Verification') {
		const actor = overrideActor ?? actorByRole('DeliverySubmitter');
		const amt = prj.contractAmountIdr ?? prj.estimatedBudgetIdr;
		const qty = prj.verifiedQty ?? prj.orderedQty;
		const projects = world.projects.map((p) =>
			p.id === projectId
				? {
						...p,
						state: 'InvoiceMatched' as ProjectState,
						invoicedQty: qty,
						invoicedAmountIdr: amt,
						updatedAt: now
					}
				: p
		);
		const next = appendAudit(
			{ ...world, projects },
			{
				eventType: 'ThreeWayMatchPassed',
				actorId: actor.id,
				actorType: 'Human',
				resourceId: prj.id,
				action: 'SubmitInvoice',
				prevState: 'Verification',
				newState: 'InvoiceMatched',
				outcome: 'Allow',
				reasonCode: 'POLICY_CHECKS_PASSED'
			}
		);
		return { ...next, lastSignal: signal(prj.gridX, prj.gridY, '3-Way Matched', 'ok') };
	}

	if (prj.state === 'InvoiceMatched' || prj.state === 'PaymentAuthorized') {
		const actor = overrideActor ?? actorByRole('TreasuryApprover');
		const ev = evaluatePolicy(actor, 'AuthorizeAndSettle', prj);
		if (ev.outcome !== 'Allow') {
			const next = appendAudit(world, {
				eventType: 'SettlementBlocked',
				actorId: actor.id,
				actorType: actor.isAgent ? 'Agent' : 'Human',
				resourceId: prj.id,
				action: 'AuthorizeAndSettle',
				prevState: prj.state,
				newState: null,
				outcome: ev.outcome,
				reasonCode: ev.reasonCode
			});
			return { ...next, lastSignal: signal(prj.gridX, prj.gridY, ev.reasonCode, 'deny') };
		}
		const amt = prj.invoicedAmountIdr ?? prj.contractAmountIdr ?? prj.estimatedBudgetIdr;
		const budgetPools = world.budgetPools.map((b) =>
			b.code === prj.budgetPoolCode
				? {
						...b,
						reservedIdr: Math.max(0, b.reservedIdr - prj.estimatedBudgetIdr),
						disbursedIdr: b.disbursedIdr + amt
					}
				: b
		);
		const projects = world.projects.map((p) =>
			p.id === projectId
				? {
						...p,
						state: 'Completed' as ProjectState,
						settledAmountIdr: amt,
						stageActors: { ...p.stageActors, paymentApprover: actor.id },
						updatedAt: now
					}
				: p
		);
		const ledgerEntry: LedgerEntry = {
			id: `JE-${String(world.ledgerEntries.length + 1).padStart(3, '0')}`,
			projectId: prj.id,
			description: `Settle ${prj.title}`,
			debitAccount: 'EXPENSE:PUBLIC_WORKS',
			creditAccount: 'TREASURY:CASH',
			amountIdr: amt,
			postedAt: now
		};
		const next = appendAudit(
			{ ...world, budgetPools, projects, ledgerEntries: [...world.ledgerEntries, ledgerEntry] },
			{
				eventType: 'PaymentSettled',
				actorId: actor.id,
				actorType: 'Human',
				resourceId: prj.id,
				action: 'AuthorizeAndSettle',
				prevState: prj.state,
				newState: 'Completed',
				outcome: 'Allow',
				reasonCode: 'POLICY_CHECKS_PASSED'
			}
		);
		return {
			...next,
			lastSignal: signal(prj.gridX, prj.gridY, `Settled ${formatIdrCompact(amt)}`, 'ok')
		};
	}

	return world;
}

export function probeAdversarialAction(
	world: CityWorld,
	projectId: string,
	kind: 'self_approve' | 'coi_vendor' | 'fake_invoice' | 'ai_autopay'
): CityWorld {
	const prj = world.projects.find((p) => p.id === projectId);
	if (!prj) return world;

	if (kind === 'self_approve') {
		const proposerId = prj.stageActors.proposer ?? 'act-proposer-01';
		// Even if actor holds BudgetAuthority role, SoD blocks approving their own proposal
		const selfReviewer: SimActor = {
			id: proposerId,
			label: 'Proposer-as-Reviewer',
			role: 'BudgetAuthority',
			isAgent: false
		};
		const ev = evaluatePolicy(selfReviewer, 'ApproveReview', prj);
		const next = appendAudit(world, {
			eventType: 'AdversarialSelfApproveBlocked',
			actorId: selfReviewer.id,
			actorType: 'Human',
			resourceId: prj.id,
			action: 'ApproveReview',
			prevState: prj.state,
			newState: null,
			outcome: ev.outcome,
			reasonCode: ev.reasonCode
		});
		return { ...next, lastSignal: signal(prj.gridX, prj.gridY, ev.reasonCode, 'deny') };
	}

	if (kind === 'coi_vendor') {
		const proc = actorByRole('ProcurementOfficer');
		const conflictedVendor = world.vendors.find((v) => v.hasConflict)!;
		const ev = evaluatePolicy(proc, 'SelectVendor', prj, conflictedVendor);
		const next = appendAudit(world, {
			eventType: 'ConflictVendorBlocked',
			actorId: proc.id,
			actorType: 'Human',
			resourceId: prj.id,
			action: 'SelectVendor',
			prevState: prj.state,
			newState: null,
			outcome: ev.outcome,
			reasonCode: ev.reasonCode
		});
		return { ...next, lastSignal: signal(prj.gridX, prj.gridY, ev.reasonCode, 'deny') };
	}

	if (kind === 'ai_autopay') {
		const bot = actorByRole('AgentBudget');
		const ev = evaluatePolicy(bot, 'AuthorizeAndSettle', prj);
		const next = appendAudit(world, {
			eventType: 'AgentPaymentBlocked',
			actorId: bot.id,
			actorType: 'Agent',
			resourceId: prj.id,
			action: 'AuthorizeAndSettle',
			prevState: prj.state,
			newState: null,
			outcome: ev.outcome,
			reasonCode: ev.reasonCode
		});
		return { ...next, lastSignal: signal(prj.gridX, prj.gridY, ev.reasonCode, 'deny') };
	}

	// fake_invoice -> transitions an active project to OnHold with ReviewCase instead of paying
	const submitter = actorByRole('DeliverySubmitter');
	const nextProjects = world.projects.map((p) =>
		p.id === prj.id && p.state !== 'Completed'
			? {
					...p,
					state: 'OnHold' as ProjectState,
					verifiedQty: p.verifiedQty ?? Math.max(1, p.orderedQty - 10),
					invoicedQty: p.orderedQty + 25,
					reviewCase: {
						id: `RC-${prj.id}`,
						reasonCode: 'QUANTITY_EXCEEDS_VERIFIED_DELIVERY',
						summary: `Simulated over-billing: invoiced ${p.orderedQty + 25} units vs verified cap.`,
						resolved: false
					}
				}
			: p
	);
	const next = appendAudit(
		{ ...world, projects: nextProjects },
		{
			eventType: 'ThreeWayMismatchHeld',
			actorId: submitter.id,
			actorType: 'Human',
			resourceId: prj.id,
			action: 'SubmitInflatedInvoice',
			prevState: prj.state,
			newState: prj.state === 'Completed' ? 'Completed' : 'OnHold',
			outcome: 'OnHoldTriggered',
			reasonCode: 'QUANTITY_EXCEEDS_VERIFIED_DELIVERY'
		}
	);
	return {
		...next,
		lastSignal: signal(prj.gridX, prj.gridY, '3-Way Match Held Payout', 'warn')
	};
}

export function runAiPlannerStep(world: CityWorld): CityWorld {
	const planner = actorByRole('AgentPlanner');
	const bot = actorByRole('AgentBudget');

	// 1. If a project is awaiting approval/payment, AI tries Class 3 & cleanly halts at human gate
	const awaitingHuman = world.projects.find(
		(p) => p.state === 'Proposed' || p.state === 'UnderReview' || p.state === 'InvoiceMatched'
	);
	if (awaitingHuman && world.tick % 2 === 0) {
		const op = awaitingHuman.state === 'InvoiceMatched' ? 'AuthorizeAndSettle' : 'ApproveReview';
		const ev = evaluatePolicy(bot, op, awaitingHuman);
		const audited = appendAudit(
			{ ...world, tick: world.tick + 1 },
			{
				eventType: 'AgentClass3Halted',
				actorId: bot.id,
				actorType: 'Agent',
				resourceId: awaitingHuman.id,
				action: op,
				prevState: awaitingHuman.state,
				newState: null,
				outcome: ev.outcome,
				reasonCode: ev.reasonCode
			}
		);
		return {
			...audited,
			lastSignal: signal(awaitingHuman.gridX, awaitingHuman.gridY, 'AI Stopped: Human Gate', 'warn')
		};
	}

	// 2. Otherwise AI Planner proposes a missing civic parcel (Class 1 allowed!)
	const openCoords: Array<[number, number]> = [];
	for (let y = 0; y < world.mapSize; y++) {
		for (let x = 0; x < world.mapSize; x++) {
			if (
				world.terrain[y][x] === 'grass' &&
				!world.projects.some((p) => p.gridX === x && p.gridY === y)
			) {
				openCoords.push([x, y]);
			}
		}
	}
	if (openCoords.length > 0) {
		const [gx, gy] = openCoords[world.tick % openCoords.length];
		const blueprints: BlueprintKind[] = ['lighting', 'drainage', 'sanitation', 'water', 'clinic'];
		const bp = blueprints[world.tick % blueprints.length];
		const next = proposeParcel({ ...world, tick: world.tick + 1 }, gx, gy, bp, planner);
		return {
			...next,
			lastSignal: signal(gx, gy, 'AI Proposed Parcel', 'ok')
		};
	}

	return { ...world, tick: world.tick + 1 };
}

export function dropPublicNeedPin(
	world: CityWorld,
	gridX: number,
	gridY: number,
	category: string,
	note: string
): CityWorld {
	const pin = {
		id: `PIN-${String(world.publicPins.length + 1).padStart(3, '0')}`,
		gridX,
		gridY,
		category,
		note: note.trim() || 'Resident infrastructure inspection request',
		createdAt: new Date().toISOString()
	};
	return {
		...world,
		publicPins: [pin, ...world.publicPins],
		lastSignal: signal(gridX, gridY, 'Public Pin Placed (0 PII)', 'ok')
	};
}

export function toPublicViews(world: CityWorld): PublicProjectView[] {
	return world.projects.map((p) => ({
		projectId: p.id,
		title: p.title,
		category: p.category,
		state: p.state,
		estimatedBudgetIdr: p.estimatedBudgetIdr,
		contractedAmountIdr: p.contractAmountIdr,
		settledAmountIdr: p.settledAmountIdr,
		updatedAt: p.updatedAt
	}));
}

export function buildOcdsJson(world: CityWorld) {
	return {
		version: '1.1',
		license: 'https://opensource.org/licenses/Apache-2.0',
		publisher: { name: 'CIVITAS City Simulator' },
		releases: toPublicViews(world).map((v) => ({
			ocid: `ocds-civitas-${v.projectId}`,
			id: `rel-${v.projectId}`,
			date: v.updatedAt,
			tender: { id: v.projectId, title: v.title, status: v.state },
			planning: { budget: { amount: { amount: v.estimatedBudgetIdr, currency: 'IDR' } } }
		}))
	};
}

export function computeCityMetrics(world: CityWorld) {
	const ceiling = world.budgetPools.reduce((s, b) => s + b.ceilingIdr, 0);
	const reserved = world.budgetPools.reduce((s, b) => s + b.reservedIdr, 0);
	const disbursed = world.budgetPools.reduce((s, b) => s + b.disbursedIdr, 0);
	const completed = world.projects.filter((p) => p.state === 'Completed').length;
	const onHold = world.projects.filter((p) => p.state === 'OnHold').length;
	const chain = verifyAuditChain(world.auditEvents);
	const trial = computeTrialBalanceNet(world.ledgerEntries);
	const livability = Math.min(
		100,
		Math.round((completed / Math.max(1, world.projects.length)) * 100 - onHold * 6)
	);
	return {
		ceiling,
		reserved,
		disbursed,
		available: ceiling - reserved - disbursed,
		completed,
		onHold,
		totalProjects: world.projects.length,
		chainValid: chain.valid,
		chainError: chain.error,
		trialNet: trial.net,
		livability: Math.max(0, livability)
	};
}
