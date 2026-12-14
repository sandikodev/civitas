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
	| 'Completed'
	| 'OnHold';

export type MapLens = 'city' | 'audit' | 'public' | 'street';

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
	| 'AgentPlanner'
	| 'AgentBudget';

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

export interface InWorldDilemma {
	kind: 'coi_bid' | 'inflated_invoice' | 'ai_override';
	headline: string;
	detail: string;
	verifiedQty?: number;
	billedQty?: number;
	adjustedAmountIdr?: number;
}

export interface CivicProject {
	id: string;
	title: string;
	blueprint: BlueprintKind;
	category: string;
	gridX: number;
	gridY: number;
	state: ProjectState;
	progressTicks: number;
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
	votes: string[];
	requiredApprovals: number;
	stageActors: StageActors;
	dilemma?: InWorldDilemma;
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
	note: string;
	createdAt: string;
}

export interface FloatingSignal {
	id: number;
	gridX: number;
	gridY: number;
	text: string;
	tone: 'ok' | 'warn' | 'deny';
	createdAtTick: number;
}

export interface WalkerEntity {
	id: string;
	kind: 'citizen' | 'truck' | 'inspector';
	x: number;
	y: number;
	dirX: number;
	dirY: number;
}

export interface CityWorld {
	tick: number;
	mapSize: number;
	population: number;
	trust: number;
	terrain: TerrainKind[][];
	budgetPools: BudgetPool[];
	vendors: Vendor[];
	projects: CivicProject[];
	auditEvents: AuditEvent[];
	ledgerEntries: LedgerEntry[];
	publicPins: PublicNeedPin[];
	walkers: WalkerEntity[];
	signals: FloatingSignal[];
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
