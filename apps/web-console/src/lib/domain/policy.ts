import type { ActorRole, CivicProject, SimActor, Vendor } from './types';

export const POLICY_VERSION = 'civitas-policy/v0.1.0';

export type PolicyOperation =
	| 'ProposeProject'
	| 'CastVote'
	| 'ApproveReview'
	| 'ReserveBudget'
	| 'SelectVendor'
	| 'AuthorizeContract'
	| 'SubmitDelivery'
	| 'VerifyDelivery'
	| 'SubmitInvoice'
	| 'ResolveHold'
	| 'AuthorizeAndSettle';

export interface PolicyEvaluation {
	outcome: 'Allow' | 'Deny' | 'RequireHumanApproval';
	reasonCode: string;
	detail: string;
}

const ROLE_ALLOWANCE: Record<PolicyOperation, ActorRole[]> = {
	ProposeProject: ['Proposer', 'AgentPlanner'],
	CastVote: ['BudgetAuthority', 'ProcurementOfficer', 'ContractingOfficer', 'IndependentVerifier'],
	ApproveReview: ['BudgetAuthority'],
	ReserveBudget: ['BudgetAuthority'],
	SelectVendor: ['ProcurementOfficer'],
	AuthorizeContract: ['ContractingOfficer'],
	SubmitDelivery: ['DeliverySubmitter'],
	VerifyDelivery: ['IndependentVerifier'],
	SubmitInvoice: ['DeliverySubmitter'],
	ResolveHold: ['TreasuryApprover', 'ContractingOfficer'],
	AuthorizeAndSettle: ['TreasuryApprover']
};

const HUMAN_ONLY_OPS: Set<PolicyOperation> = new Set([
	'CastVote',
	'ApproveReview',
	'ReserveBudget',
	'SelectVendor',
	'AuthorizeContract',
	'ResolveHold',
	'AuthorizeAndSettle'
]);

export function evaluatePolicy(
	actor: SimActor,
	op: PolicyOperation,
	project?: CivicProject,
	vendor?: Vendor,
	requestedAmountIdr?: number,
	availableBudgetIdr?: number
): PolicyEvaluation {
	if (actor.isAgent && HUMAN_ONLY_OPS.has(op)) {
		return {
			outcome: 'RequireHumanApproval',
			reasonCode: 'AGENT_CLASS3_HUMAN_APPROVAL_REQUIRED',
			detail: `${actor.label} cannot execute sovereign Class-3 operation (${op}).`
		};
	}

	if (!ROLE_ALLOWANCE[op].includes(actor.role)) {
		return {
			outcome: 'Deny',
			reasonCode: `MISSING_PERMISSION_${op.toUpperCase()}`,
			detail: `Role ${actor.role} is not permitted for ${op}.`
		};
	}

	if (project) {
		const s = project.stageActors;
		if ((op === 'ApproveReview' || op === 'CastVote') && s.proposer === actor.id) {
			return {
				outcome: 'Deny',
				reasonCode: 'SOD_PROPOSER_CANNOT_REVIEW',
				detail: 'Separation of Duties: proposer cannot approve or vote on their own project.'
			};
		}
		if (op === 'VerifyDelivery' && (s.deliverySubmitter === actor.id || s.proposer === actor.id)) {
			return {
				outcome: 'Deny',
				reasonCode: 'SOD_SELF_VERIFICATION_FORBIDDEN',
				detail: 'Separation of Duties: submitter/proposer cannot independently verify delivery.'
			};
		}
		if (
			op === 'AuthorizeAndSettle' &&
			[s.proposer, s.procurementSelector, s.contractAuthorizer, s.deliverySubmitter, s.verifier].includes(
				actor.id
			)
		) {
			return {
				outcome: 'Deny',
				reasonCode: 'SOD_PAYMENT_CONFLICT_OF_DUTY',
				detail: 'Separation of Duties: upstream project actors cannot authorize treasury payout.'
			};
		}
	}

	if ((op === 'SelectVendor' || op === 'AuthorizeContract') && vendor?.hasConflict) {
		return {
			outcome: 'Deny',
			reasonCode: 'VENDOR_CONFLICT_OF_INTEREST',
			detail: `Conflict of Interest flagged on vendor ${vendor.code} (${vendor.name}).`
		};
	}

	if (
		op === 'ReserveBudget' &&
		requestedAmountIdr !== undefined &&
		availableBudgetIdr !== undefined &&
		requestedAmountIdr > availableBudgetIdr
	) {
		return {
			outcome: 'Deny',
			reasonCode: 'INSUFFICIENT_BUDGET_SOURCE',
			detail: `Requested reserve exceeds unencumbered pool ceiling.`
		};
	}

	return {
		outcome: 'Allow',
		reasonCode: 'POLICY_CHECKS_PASSED',
		detail: 'All deterministic invariants satisfied.'
	};
}
