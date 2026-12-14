use crate::types::{Operation, PolicyContext, PolicyDecision, PolicyOutcome, PolicyVersion};
use civitas_domain::{ActorType, PolicyDecisionId, ProjectState};

/// Deterministic Rust policy evaluator (ADR-004).
#[derive(Debug, Clone)]
pub struct PolicyEngine {
    version: PolicyVersion,
}

impl Default for PolicyEngine {
    fn default() -> Self {
        Self::new(PolicyVersion::v1_default())
    }
}

impl PolicyEngine {
    #[must_use]
    pub const fn new(version: PolicyVersion) -> Self {
        Self { version }
    }

    #[must_use]
    pub const fn version(&self) -> &PolicyVersion {
        &self.version
    }

    /// Evaluates a `PolicyContext` deterministically and returns a structured `PolicyDecision`.
    #[must_use]
    pub fn evaluate(&self, ctx: &PolicyContext) -> PolicyDecision {
        let context_hash = ctx.context_hash();

        let (outcome, reason_codes) = self.evaluate_rules(ctx);

        PolicyDecision {
            decision_id: PolicyDecisionId::new_v4(),
            policy_version_id: self.version.id,
            policy_version_label: self.version.label.clone(),
            context_hash,
            outcome,
            reason_codes,
            evidence_refs: ctx.evidence_refs.clone(),
            timestamp: ctx.now,
            actor_id: ctx.actor.actor_id,
        }
    }

    fn evaluate_rules(&self, ctx: &PolicyContext) -> (PolicyOutcome, Vec<String>) {
        // 1. Revocation & Expiry (Invariant #8)
        if ctx.actor.revoked {
            return (PolicyOutcome::Deny, vec!["ACTOR_REVOKED".to_string()]);
        }
        if !ctx.actor.is_active_at(ctx.now) {
            return (PolicyOutcome::Deny, vec!["CREDENTIAL_EXPIRED".to_string()]);
        }

        // 2. Organization Tenant Boundary (Invariant #13)
        if ctx.actor.organization_id != ctx.resource_org_id
            || ctx.actor.scope.organization_id != ctx.resource_org_id
        {
            return (
                PolicyOutcome::Deny,
                vec!["CROSS_ORG_ACCESS_DENIED".to_string()],
            );
        }

        // 3. Project Scope Restriction (Invariant #3)
        if let (Some(allowed_projects), Some(pid)) =
            (&ctx.actor.scope.allowed_projects, ctx.project_id)
            && !allowed_projects.contains(&pid)
        {
            return (
                PolicyOutcome::Deny,
                vec!["ACTOR_OUT_OF_PROJECT_SCOPE".to_string()],
            );
        }

        // 4. Permission Check
        let req_perm = ctx.operation.required_permission();
        if !ctx.actor.has_permission(req_perm) {
            return (
                PolicyOutcome::Deny,
                vec![format!("MISSING_PERMISSION_{req_perm:?}").to_uppercase()],
            );
        }

        // 5. AI Agent Restrictions (Class 3 requires Human; Class 4 strictly prohibited)
        if ctx.actor.actor_type == ActorType::Agent && ctx.operation.requires_human_authority() {
            return (
                PolicyOutcome::RequireHumanApproval,
                vec!["AGENT_CLASS3_HUMAN_APPROVAL_REQUIRED".to_string()],
            );
        }

        // 6. Transaction Ceiling Check
        if let (Some(tx_amt), Some(max_amt)) = (
            ctx.transaction_amount,
            ctx.actor.scope.max_transaction_amount,
        ) && tx_amt > max_amt
        {
            return (
                PolicyOutcome::RequireHumanApproval,
                vec!["EXCEEDS_ACTOR_MONETARY_SCOPE".to_string()],
            );
        }

        // 7. State Preconditions
        if let Some(state_err) = check_state_precondition(ctx.operation, ctx.resource_state) {
            return (PolicyOutcome::Deny, vec![state_err]);
        }

        // 8. Separation of Duties & Vendor Conflicts (Invariants #6, #11)
        if let Some(sod_reason) = check_separation_of_duties(ctx) {
            return (PolicyOutcome::Deny, vec![sod_reason]);
        }

        // 9. Budget Constraints (Invariant #1)
        if let Some(budget_reason) = check_budget_constraints(ctx) {
            return (PolicyOutcome::Deny, vec![budget_reason]);
        }

        // 10. Evidence Preconditions (Invariant #4)
        if ctx.operation == Operation::VerifyDelivery && !ctx.evidence_present {
            return (
                PolicyOutcome::RequireAdditionalEvidence,
                vec!["MISSING_DELIVERY_EVIDENCE".to_string()],
            );
        }
        if ctx.operation == Operation::SubmitInvoice && !ctx.verification_passed {
            return (
                PolicyOutcome::RequireAdditionalEvidence,
                vec!["MISSING_DELIVERY_VERIFICATION".to_string()],
            );
        }

        (
            PolicyOutcome::Allow,
            vec!["POLICY_CHECKS_PASSED".to_string()],
        )
    }
}

fn check_state_precondition(op: Operation, state: Option<ProjectState>) -> Option<String> {
    let expected = match (op, state) {
        (Operation::CreateProposal, None) => return None,
        (Operation::ReviewProject, Some(ProjectState::Proposed | ProjectState::UnderReview)) => {
            return None;
        }
        (Operation::ReserveBudget, Some(ProjectState::Approved)) => return None,
        (Operation::SelectVendor, Some(ProjectState::Funded)) => return None,
        (Operation::AuthorizeContract, Some(ProjectState::Procurement)) => return None,
        (Operation::SubmitDeliveryEvidence, Some(ProjectState::Contracted)) => return None,
        (Operation::VerifyDelivery, Some(ProjectState::InProgress)) => return None,
        (Operation::SubmitInvoice, Some(ProjectState::Verification)) => return None,
        (Operation::ResolveReviewCase, Some(ProjectState::OnHold)) => return None,
        (Operation::AuthorizePayment, Some(ProjectState::InvoiceMatched)) => return None,
        (Operation::ExecuteSettlement, Some(ProjectState::PaymentAuthorized)) => return None,
        (
            Operation::EvaluateOutcome | Operation::RegisterAsset | Operation::RecordMaintenance,
            Some(ProjectState::Completed),
        ) => return None,
        (
            Operation::CastGovernanceVote,
            Some(ProjectState::Proposed | ProjectState::UnderReview),
        ) => return None,
        (
            Operation::RecordEnvironmentalMetrics,
            Some(ProjectState::InProgress | ProjectState::Verification | ProjectState::Completed),
        ) => return None,
        (
            Operation::SubmitChallenge
            | Operation::ResolveChallenge
            | Operation::RecordAuditFinding
            | Operation::ReadInternal
            | Operation::ReadAudit,
            _,
        ) => {
            return None;
        }
        _ => "INVALID_STATE_FOR_OPERATION",
    };
    Some(expected.to_string())
}

fn check_separation_of_duties(ctx: &PolicyContext) -> Option<String> {
    let actor = ctx.actor.actor_id;
    let prior = &ctx.prior_actors;

    match ctx.operation {
        Operation::ReviewProject | Operation::CastGovernanceVote
            if prior.proposer == Some(actor) =>
        {
            Some("SOD_PROPOSER_CANNOT_REVIEW".to_string())
        }
        Operation::SelectVendor | Operation::AuthorizeContract
            if ctx.vendor_conflicted_actors.contains(&actor) =>
        {
            Some("VENDOR_CONFLICT_OF_INTEREST".to_string())
        }
        Operation::VerifyDelivery => {
            if prior.delivery_submitter == Some(actor) {
                return Some("SOD_SELF_VERIFICATION_FORBIDDEN".to_string());
            }
            if prior.proposer == Some(actor)
                || prior.procurement_selector == Some(actor)
                || prior.contract_authorizer == Some(actor)
            {
                return Some("SOD_CONFLICTING_VERIFIER".to_string());
            }
            None
        }
        Operation::AuthorizePayment => {
            if prior.proposer == Some(actor)
                || prior.procurement_selector == Some(actor)
                || prior.contract_authorizer == Some(actor)
                || prior.delivery_submitter == Some(actor)
                || prior.verifier == Some(actor)
            {
                return Some("SOD_PAYMENT_CONFLICT_OF_DUTY".to_string());
            }
            None
        }
        _ => None,
    }
}

fn check_budget_constraints(ctx: &PolicyContext) -> Option<String> {
    match ctx.operation {
        Operation::ReserveBudget => {
            if let (Some(req), Some(avail)) = (ctx.transaction_amount, ctx.budget_available)
                && req > avail
            {
                return Some("INSUFFICIENT_BUDGET_SOURCE".to_string());
            }
            None
        }
        Operation::AuthorizeContract => {
            if let (Some(contract_amt), Some(reserved)) =
                (ctx.transaction_amount, ctx.reserved_budget)
                && contract_amt > reserved
            {
                return Some("CONTRACT_EXCEEDS_RESERVED_BUDGET".to_string());
            }
            None
        }
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::{Duration, Utc};
    use civitas_domain::{
        ActorContext, ActorId, AgentRole, AuthorityScope, Money, OrganizationId, ProjectId, Role,
        StageActors,
    };

    fn make_actor(org: OrganizationId, role: Role, actor_type: ActorType) -> ActorContext {
        ActorContext {
            actor_id: ActorId::new_v4(),
            actor_type,
            organization_id: org,
            role,
            permissions: ActorContext::default_permissions_for_role(role),
            scope: AuthorityScope {
                organization_id: org,
                max_transaction_amount: None,
                allowed_projects: None,
            },
            expires_at: None,
            revoked: false,
        }
    }

    fn base_ctx(actor: ActorContext, org: OrganizationId, op: Operation) -> PolicyContext {
        PolicyContext {
            actor,
            operation: op,
            resource_org_id: org,
            project_id: Some(ProjectId::new_v4()),
            resource_state: None,
            transaction_amount: None,
            budget_available: None,
            reserved_budget: None,
            evidence_present: true,
            verification_passed: true,
            prior_actors: StageActors::default(),
            vendor_conflicted_actors: Vec::new(),
            evidence_refs: Vec::new(),
            now: Utc::now(),
        }
    }

    #[test]
    fn denies_expired_or_revoked_actor() {
        let engine = PolicyEngine::default();
        let org = OrganizationId::new_v4();
        let mut actor = make_actor(org, Role::Proposer, ActorType::Human);
        actor.expires_at = Some(Utc::now() - Duration::minutes(1));

        let decision = engine.evaluate(&base_ctx(actor.clone(), org, Operation::CreateProposal));
        assert_eq!(decision.outcome, PolicyOutcome::Deny);
        assert_eq!(decision.reason_codes, vec!["CREDENTIAL_EXPIRED"]);

        actor.expires_at = None;
        actor.revoked = true;
        let decision = engine.evaluate(&base_ctx(actor, org, Operation::CreateProposal));
        assert_eq!(decision.outcome, PolicyOutcome::Deny);
        assert_eq!(decision.reason_codes, vec!["ACTOR_REVOKED"]);
    }

    #[test]
    fn enforces_separation_of_duties_for_review_and_payment() {
        let engine = PolicyEngine::default();
        let org = OrganizationId::new_v4();
        let mut actor = make_actor(org, Role::TreasuryApprover, ActorType::Human);
        actor.permissions = vec![
            civitas_domain::Permission::ReviewProject,
            civitas_domain::Permission::AuthorizePayment,
        ];

        let mut ctx = base_ctx(actor.clone(), org, Operation::AuthorizePayment);
        ctx.resource_state = Some(ProjectState::InvoiceMatched);
        ctx.prior_actors.verifier = Some(actor.actor_id);

        let decision = engine.evaluate(&ctx);
        assert_eq!(decision.outcome, PolicyOutcome::Deny);
        assert_eq!(decision.reason_codes, vec!["SOD_PAYMENT_CONFLICT_OF_DUTY"]);
    }

    #[test]
    fn blocks_agent_from_class3_human_operations() {
        let engine = PolicyEngine::default();
        let org = OrganizationId::new_v4();
        let mut agent = make_actor(org, Role::Agent(AgentRole::Budget), ActorType::Agent);
        // Even if someone mistakenly assigned ReserveBudget permission, Class 3 gate triggers!
        agent
            .permissions
            .push(civitas_domain::Permission::ReserveBudget);

        let mut ctx = base_ctx(agent, org, Operation::ReserveBudget);
        ctx.resource_state = Some(ProjectState::Approved);
        ctx.transaction_amount = Some(Money::idr(100_000_000).expect("valid"));
        ctx.budget_available = Some(Money::idr(500_000_000).expect("valid"));

        let decision = engine.evaluate(&ctx);
        assert_eq!(decision.outcome, PolicyOutcome::RequireHumanApproval);
        assert_eq!(
            decision.reason_codes,
            vec!["AGENT_CLASS3_HUMAN_APPROVAL_REQUIRED"]
        );
    }

    #[test]
    fn historical_decision_keeps_its_own_policy_version() {
        let v1 = PolicyEngine::new(PolicyVersion::v1_default());
        let v2 = PolicyEngine::new(PolicyVersion {
            id: civitas_domain::PolicyVersionId::new_v4(),
            label: "v2.0.0".to_string(),
            description: "Updated policy".to_string(),
        });
        let org = OrganizationId::new_v4();
        let actor = make_actor(org, Role::Proposer, ActorType::Human);
        let d1 = v1.evaluate(&base_ctx(actor.clone(), org, Operation::CreateProposal));
        let d2 = v2.evaluate(&base_ctx(actor, org, Operation::CreateProposal));
        assert_eq!(d1.policy_version_label, "v1.0.0");
        assert_eq!(d2.policy_version_label, "v2.0.0");
        assert_ne!(d1.policy_version_id, d2.policy_version_id);
    }
}
