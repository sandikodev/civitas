import type { BlueprintKind, ProjectState, SimActor } from './types';

export const SYSTEM_ACTORS: SimActor[] = [
	{ id: 'act-proposer-01', label: 'Proposer', role: 'Proposer', isAgent: false },
	{ id: 'act-budget-01', label: 'Budget Authority', role: 'BudgetAuthority', isAgent: false },
	{ id: 'act-proc-01', label: 'Procurement Officer', role: 'ProcurementOfficer', isAgent: false },
	{ id: 'act-contract-01', label: 'Contracting Officer', role: 'ContractingOfficer', isAgent: false },
	{ id: 'act-submitter-01', label: 'Delivery Submitter', role: 'DeliverySubmitter', isAgent: false },
	{ id: 'act-verifier-01', label: 'Independent Verifier', role: 'IndependentVerifier', isAgent: false },
	{ id: 'act-treasury-01', label: 'Treasury Approver', role: 'TreasuryApprover', isAgent: false },
	{ id: 'act-auditor-01', label: 'Auditor', role: 'Auditor', isAgent: false },
	{ id: 'agent-planner-01', label: 'AI Civic Planner', role: 'AgentPlanner', isAgent: true },
	{ id: 'agent-budget-01', label: 'AI Treasury Bot', role: 'AgentBudget', isAgent: true }
];

export function actorByRole(role: SimActor['role']): SimActor {
	return SYSTEM_ACTORS.find((a) => a.role === role) ?? SYSTEM_ACTORS[0];
}

export const BLUEPRINT_CATALOG: Record<
	BlueprintKind,
	{
		label: string;
		category: string;
		costIdr: number;
		defaultPool: string;
		orderedQty: number;
		popBonus: number;
		trustBonus: number;
	}
> = {
	lighting: {
		label: 'Solar Lamps',
		category: 'Lighting',
		costIdr: 95_000_000,
		defaultPool: 'APBD-INFRA-2026',
		orderedQty: 25,
		popBonus: 45,
		trustBonus: 3
	},
	clinic: {
		label: 'Health Post',
		category: 'HealthFacilities',
		costIdr: 140_000_000,
		defaultPool: 'DAK-SANITASI-2026',
		orderedQty: 12,
		popBonus: 110,
		trustBonus: 6
	},
	sanitation: {
		label: 'Waste Bay',
		category: 'Sanitation',
		costIdr: 140_000_000,
		defaultPool: 'DAK-SANITASI-2026',
		orderedQty: 24,
		popBonus: 65,
		trustBonus: 4
	},
	school: {
		label: 'School Wing',
		category: 'EducationFacilities',
		costIdr: 160_000_000,
		defaultPool: 'RESERVE-MAINT-2026',
		orderedQty: 16,
		popBonus: 130,
		trustBonus: 5
	},
	drainage: {
		label: 'Culvert',
		category: 'Drainage',
		costIdr: 180_000_000,
		defaultPool: 'APBD-INFRA-2026',
		orderedQty: 40,
		popBonus: 60,
		trustBonus: 4
	},
	water: {
		label: 'Water Plant',
		category: 'Water',
		costIdr: 220_000_000,
		defaultPool: 'DAK-SANITASI-2026',
		orderedQty: 50,
		popBonus: 160,
		trustBonus: 7
	},
	bridge: {
		label: 'Span Bridge',
		category: 'Bridges',
		costIdr: 175_000_000,
		defaultPool: 'RESERVE-MAINT-2026',
		orderedQty: 20,
		popBonus: 50,
		trustBonus: 3
	},
	road: {
		label: 'Paved Lot',
		category: 'Roads',
		costIdr: 250_000_000,
		defaultPool: 'APBD-INFRA-2026',
		orderedQty: 100,
		popBonus: 80,
		trustBonus: 3
	}
};

export interface StageDescriptor {
	label: string;
	fraction: number;
	actionLabel: string;
}

export const STAGE_METADATA: Record<ProjectState, StageDescriptor> = {
	Proposed: { label: 'Proposed Blueprint', fraction: 0.1, actionLabel: 'Approve Budget' },
	UnderReview: { label: 'Council Quorum', fraction: 0.18, actionLabel: 'Approve Budget' },
	Approved: { label: 'Approved Plan', fraction: 0.28, actionLabel: 'Reserve Funds' },
	Funded: { label: 'Funds Reserved', fraction: 0.4, actionLabel: 'Open Tender' },
	Procurement: { label: 'Vendor Review', fraction: 0.52, actionLabel: 'Sign Contract' },
	Contracted: { label: 'Contract Signed', fraction: 0.64, actionLabel: 'Start Works' },
	InProgress: { label: 'Building...', fraction: 0.78, actionLabel: 'Inspect Delivery' },
	Verification: { label: 'Field Verified', fraction: 0.88, actionLabel: 'Match Invoice' },
	InvoiceMatched: { label: 'Ready to Settle', fraction: 0.95, actionLabel: 'Release Payment' },
	Completed: { label: 'Active Facility', fraction: 1.0, actionLabel: 'Operational' },
	OnHold: { label: 'Held by Audit', fraction: 0.8, actionLabel: 'Resolve Hold' }
};
