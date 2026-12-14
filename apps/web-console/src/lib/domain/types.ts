export type ProjectState =
	| 'Proposed'
	| 'UnderReview'
	| 'Approved'
	| 'Funded'
	| 'Procurement'
	| 'Contracted'
	| 'InProgress'
	| 'Verification'
	| 'InvoiceMatched'
	| 'OnHold'
	| 'PaymentAuthorized'
	| 'Completed';

export type MapLens = 'city' | 'audit' | 'public';

export type BlueprintKind =
	| 'drainage'
	| 'road'
	| 'sanitation'
	| 'water'
	| 'lighting'
	| 'bridge'
	| 'school'
	| 'clinic';

export type TerrainKind = 'grass' | 'road' | 'canal' | 'park';

export type ActorRole =
	| 'Proposer'
	| 'BudgetAuthority'
	| 'ProcurementOfficer'
	| 'ContractingOfficer'
	| 'DeliverySubmitter'
	| 'IndependentVerifier'
	| 'TreasuryApprover'
	| 'Auditor'
	| 'Citizen'
	| 'AgentPlanner'
	| 'AgentBudget';

export type DeliberationMode = 'SingleAuthority' | 'MultiSigQuorum';

export interface SimActor {
	id: string;
	label: string;
	role: ActorRole;
	isAgent: boolean;
}

export interface BudgetPool {
	code: string;
	name: string;
	ceilingIdr: number;
	reservedIdr: number;
	disbursedIdr: number;
}

export interface Vendor {
	code: string;
	name: string;
	hasConflict: boolean;
}

export interface StageActors {
	proposer?: string;
	reviewer?: string;
	budgetApprover?: string;
	procurementSelector?: string;
	contractAuthorizer?: string;
	deliverySubmitter?: string;
	verifier?: string;
	paymentApprover?: string;
}

export interface ReviewCase {
	id: string;
	reasonCode: string;
	summary: string;
	resolved: boolean;
	resolutionNote?: string;
}

export interface GovernanceVote {
	voterId: string;
	voterLabel: string;
	approve: boolean;
}

export interface CivicProject {
	id: string;
	title: string;
	blueprint: BlueprintKind;
	category: string;
	gridX: number;
	gridY: number;
	state: ProjectState;
	budgetPoolCode: string;
	estimatedBudgetIdr: number;
	contractAmountIdr: number | null;
	orderedQty: number;
	deliveredQty: number | null;
	verifiedQty: number | null;
	invoicedQty: number | null;
	invoicedAmountIdr: number | null;
	settledAmountIdr: number | null;
	vendorCode: string | null;
	deliberationMode: DeliberationMode;
	requiredApprovals: number;
	votes: GovernanceVote[];
	stageActors: StageActors;
	reviewCase?: ReviewCase;
	updatedAt: string;
}

export interface AuditEvent {
	seqNo: number;
	eventType: string;
	actorId: string;
	actorType: 'Human' | 'Agent';
	resourceId: string;
	action: string;
	prevState: string | null;
	newState: string | null;
	outcome: 'Allow' | 'Deny' | 'RequireHumanApproval' | 'OnHoldTriggered';
	reasonCode: string;
	timestamp: string;
	prevHash: string;
	eventHash: string;
}

export interface LedgerEntry {
	id: string;
	projectId: string;
	description: string;
	debitAccount: string;
	creditAccount: string;
	amountIdr: number;
	postedAt: string;
}

export interface PublicNeedPin {
	id: string;
	gridX: number;
	gridY: number;
	category: string;
	note: string;
	createdAt: string;
}

export interface FloatingSignal {
	id: number;
	gridX: number;
	gridY: number;
	text: string;
	tone: 'ok' | 'warn' | 'deny';
	createdAtMs: number;
}

export interface CityWorld {
	tick: number;
	mapSize: number;
	terrain: TerrainKind[][];
	budgetPools: BudgetPool[];
	vendors: Vendor[];
	projects: CivicProject[];
	auditEvents: AuditEvent[];
	ledgerEntries: LedgerEntry[];
	publicPins: PublicNeedPin[];
	lastSignal: FloatingSignal | null;
}

export interface PublicProjectView {
	projectId: string;
	title: string;
	category: string;
	state: ProjectState;
	estimatedBudgetIdr: number;
	contractedAmountIdr: number | null;
	settledAmountIdr: number | null;
	updatedAt: string;
}
