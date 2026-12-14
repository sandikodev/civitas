use crate::store::{CivitasRepository, StateSnapshot};
use chrono::Utc;
use civitas_audit::{AuditEvent, AuditIntegrityError, GENESIS_HASH, NewAuditEvent, verify_chain};
use civitas_domain::{
    ActorContext, BudgetAllocation, BudgetAllocationId, BudgetSource, BudgetSourceId, CausationId,
    Contract, ContractId, CorrelationId, DeliveryReceipt, DeliveryReceiptId, DomainError, Invoice,
    InvoiceId, Money, OrganizationId, PaymentAuthorization, PaymentAuthorizationId, ProcurementId,
    ProcurementMethod, ProcurementPackage, Project, ProjectId, ProjectState, PublicProjectView,
    PurchaseOrder, PurchaseOrderId, ReviewCase, ReviewCaseId, ReviewCaseStatus, Settlement,
    SettlementId, StageActors, Vendor, VendorId, VerificationId, VerificationRecord,
};
use civitas_policy::{Operation, PolicyContext, PolicyDecision, PolicyEngine, PolicyOutcome};
use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum WorkflowError {
    #[error(transparent)]
    Domain(#[from] DomainError),

    #[error("policy denied or requires intervention: {outcome:?} ({reasons:?})")]
    PolicyBlocked {
        outcome: PolicyOutcome,
        reasons: Vec<String>,
        decision: Box<PolicyDecision>,
    },

    #[error("resource not found: {0}")]
    NotFound(String),

    #[error("duplicate invoice detected: {0}")]
    DuplicateInvoice(String),

    #[error("conflict: {0}")]
    Conflict(String),

    #[error(transparent)]
    AuditIntegrity(#[from] AuditIntegrityError),

    #[error("storage error: {0}")]
    Storage(String),
}

#[derive(Debug, Clone)]
pub struct CreateProposalCmd {
    pub title: String,
    pub category: String,
    pub description: String,
    pub estimated_budget: Money,
    pub correlation_id: Option<CorrelationId>,
}

#[derive(Debug, Clone)]
pub struct ReviewProposalCmd {
    pub project_id: ProjectId,
    pub approve: bool,
    pub note: String,
    pub correlation_id: Option<CorrelationId>,
}

#[derive(Debug, Clone)]
pub struct ReserveBudgetCmd {
    pub project_id: ProjectId,
    pub budget_source_id: BudgetSourceId,
    pub amount: Money,
    pub correlation_id: Option<CorrelationId>,
}

#[derive(Debug, Clone)]
pub struct SelectVendorCmd {
    pub project_id: ProjectId,
    pub vendor_id: VendorId,
    pub method: ProcurementMethod,
    pub quoted_amount: Money,
    pub correlation_id: Option<CorrelationId>,
}

#[derive(Debug, Clone)]
pub struct AuthorizeContractCmd {
    pub project_id: ProjectId,
    pub agreed_amount: Money,
    pub ordered_quantity: u64,
    pub correlation_id: Option<CorrelationId>,
}

#[derive(Debug, Clone)]
pub struct SubmitDeliveryEvidenceCmd {
    pub project_id: ProjectId,
    pub delivered_quantity: u64,
    pub evidence_sha256: String,
    pub correlation_id: Option<CorrelationId>,
}

#[derive(Debug, Clone)]
pub struct VerifyDeliveryCmd {
    pub project_id: ProjectId,
    pub accepted_quantity: u64,
    pub passed: bool,
    pub notes: String,
    pub correlation_id: Option<CorrelationId>,
}

#[derive(Debug, Clone)]
pub struct SubmitInvoiceCmd {
    pub project_id: ProjectId,
    pub vendor_id: VendorId,
    pub external_invoice_number: String,
    pub invoiced_quantity: u64,
    pub invoiced_amount: Money,
    pub correlation_id: Option<CorrelationId>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "match_status", rename_all = "snake_case")]
pub enum InvoiceSubmissionOutcome {
    Matched {
        invoice: Invoice,
        project: Project,
    },
    PlacedOnHold {
        invoice: Invoice,
        review_case: ReviewCase,
        project: Project,
    },
}

#[derive(Debug, Clone)]
pub struct ResolveReviewCaseCmd {
    pub project_id: ProjectId,
    pub review_case_id: ReviewCaseId,
    pub return_to_verification: bool,
    pub resolution_note: String,
    pub correlation_id: Option<CorrelationId>,
}

#[derive(Debug, Clone)]
pub struct AuthorizePaymentCmd {
    pub project_id: ProjectId,
    pub rationale: String,
    pub correlation_id: Option<CorrelationId>,
}

#[derive(Debug, Clone)]
pub struct SettlePaymentCmd {
    pub project_id: ProjectId,
    pub idempotency_key: String,
    pub correlation_id: Option<CorrelationId>,
}

/// Vertical-slice orchestration service enforcing policy, SoD, 3-way matching, and auditability.
#[derive(Debug, Clone)]
pub struct WorkflowService<R: CivitasRepository> {
    repo: R,
    policy: PolicyEngine,
}

impl<R: CivitasRepository> WorkflowService<R> {
    #[must_use]
    pub fn new(repo: R, policy: PolicyEngine) -> Self {
        Self { repo, policy }
    }

    pub fn seed_budget_source(&self, source: BudgetSource) -> Result<(), WorkflowError> {
        self.repo
            .with_write_tx(|snap| {
                snap.budget_sources.insert(source.id, source);
                Ok(())
            })
            .map_err(WorkflowError::Storage)
    }

    pub fn seed_vendor(&self, vendor: Vendor) -> Result<(), WorkflowError> {
        self.repo
            .with_write_tx(|snap| {
                snap.vendors.insert(vendor.id, vendor);
                Ok(())
            })
            .map_err(WorkflowError::Storage)
    }

    /// Stage 1: Create Project Proposal (`-> Proposed`).
    pub fn create_project_proposal(
        &self,
        actor: &ActorContext,
        cmd: CreateProposalCmd,
    ) -> Result<Project, WorkflowError> {
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);

        let res = self.repo.with_write_tx(|snap| {
            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::CreateProposal,
                resource_org_id: actor.organization_id,
                project_id: None,
                resource_state: None,
                transaction_amount: Some(cmd.estimated_budget),
                budget_available: None,
                reserved_budget: None,
                evidence_present: true,
                verification_passed: true,
                prior_actors: StageActors::default(),
                vendor_conflicted_actors: Vec::new(),
                evidence_refs: Vec::new(),
                now,
            };
            let decision = self.policy.evaluate(&ctx);
            snap.policy_decisions.push(decision.clone());

            if decision.outcome != PolicyOutcome::Allow {
                append_audit(
                    snap,
                    AuditInput {
                        event_type: "ProjectProposalBlocked",
                        actor,
                        resource_type: "Project",
                        resource_id: "pending".to_string(),
                        action: "CreateProposal",
                        prev_state: None,
                        new_state: None,
                        decision: &decision,
                        correlation_id: corr,
                        causation_id: None,
                        evidence_refs: Vec::new(),
                    },
                );
                return Ok(Err(policy_blocked(decision)));
            }

            let project = match Project::new_proposal(
                actor.organization_id,
                cmd.title,
                cmd.category,
                cmd.description,
                cmd.estimated_budget,
                actor.actor_id,
                now,
            ) {
                Ok(p) => p,
                Err(e) => return Ok(Err(WorkflowError::Domain(e))),
            };

            let project_id = project.id;
            snap.projects.insert(project_id, project.clone());
            append_audit(
                snap,
                AuditInput {
                    event_type: "ProjectProposed",
                    actor,
                    resource_type: "Project",
                    resource_id: project_id.to_string(),
                    action: "CreateProposal",
                    prev_state: None,
                    new_state: Some(project.state.to_string()),
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: Vec::new(),
                },
            );

            Ok(Ok(project))
        });

        res.map_err(WorkflowError::Storage)?
    }

    /// Stage 2: Human Review (`Proposed -> Approved` or `OnHold`).
    pub fn review_project_proposal(
        &self,
        actor: &ActorContext,
        cmd: ReviewProposalCmd,
    ) -> Result<Project, WorkflowError> {
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);

        let res = self.repo.with_write_tx(|snap| {
            let Some(existing) = snap.projects.get(&cmd.project_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "project {}",
                    cmd.project_id
                ))));
            };

            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::ReviewProject,
                resource_org_id: existing.organization_id,
                project_id: Some(existing.id),
                resource_state: Some(existing.state),
                transaction_amount: Some(existing.estimated_budget),
                budget_available: None,
                reserved_budget: None,
                evidence_present: true,
                verification_passed: true,
                prior_actors: existing.stage_actors.clone(),
                vendor_conflicted_actors: Vec::new(),
                evidence_refs: Vec::new(),
                now,
            };
            let decision = self.policy.evaluate(&ctx);
            snap.policy_decisions.push(decision.clone());

            if decision.outcome != PolicyOutcome::Allow {
                append_audit(
                    snap,
                    AuditInput {
                        event_type: "ProjectReviewBlocked",
                        actor,
                        resource_type: "Project",
                        resource_id: existing.id.to_string(),
                        action: "ReviewProject",
                        prev_state: Some(existing.state.to_string()),
                        new_state: None,
                        decision: &decision,
                        correlation_id: corr,
                        causation_id: None,
                        evidence_refs: Vec::new(),
                    },
                );
                return Ok(Err(policy_blocked(decision)));
            }

            let target = if cmd.approve {
                ProjectState::Approved
            } else {
                ProjectState::OnHold
            };

            let mut updated = existing;
            let prev_state = match updated.transition_to(target, now) {
                Ok(p) => p,
                Err(e) => return Ok(Err(WorkflowError::Domain(e))),
            };
            updated.stage_actors.reviewer = Some(actor.actor_id);

            if !cmd.approve {
                let rc = ReviewCase {
                    id: ReviewCaseId::new_v4(),
                    project_id: updated.id,
                    status: ReviewCaseStatus::Open,
                    reason_codes: vec!["HUMAN_REVIEW_HOLD".to_string()],
                    discrepancy_summary: cmd.note,
                    created_at: now,
                    resolved_by: None,
                    resolved_at: None,
                    resolution_note: None,
                };
                updated.active_review_case_id = Some(rc.id);
                snap.review_cases.insert(rc.id, rc);
            }

            snap.projects.insert(updated.id, updated.clone());
            append_audit(
                snap,
                AuditInput {
                    event_type: "ProjectReviewed",
                    actor,
                    resource_type: "Project",
                    resource_id: updated.id.to_string(),
                    action: "ReviewProject",
                    prev_state: Some(prev_state.to_string()),
                    new_state: Some(updated.state.to_string()),
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: Vec::new(),
                },
            );

            Ok(Ok(updated))
        });

        res.map_err(WorkflowError::Storage)?
    }

    /// Stage 3: Budget Reservation (`Approved -> Funded`).
    pub fn reserve_budget(
        &self,
        actor: &ActorContext,
        cmd: ReserveBudgetCmd,
    ) -> Result<(Project, BudgetAllocation), WorkflowError> {
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);

        let res = self.repo.with_write_tx(|snap| {
            let Some(existing) = snap.projects.get(&cmd.project_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "project {}",
                    cmd.project_id
                ))));
            };
            let Some(mut budget_source) = snap.budget_sources.get(&cmd.budget_source_id).cloned()
            else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "budget_source {}",
                    cmd.budget_source_id
                ))));
            };

            if budget_source.organization_id != existing.organization_id {
                return Ok(Err(WorkflowError::Conflict(
                    "budget source belongs to a different organization".to_string(),
                )));
            }

            let available = match budget_source.available() {
                Ok(a) => a,
                Err(e) => return Ok(Err(WorkflowError::Domain(e))),
            };

            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::ReserveBudget,
                resource_org_id: existing.organization_id,
                project_id: Some(existing.id),
                resource_state: Some(existing.state),
                transaction_amount: Some(cmd.amount),
                budget_available: Some(available),
                reserved_budget: None,
                evidence_present: true,
                verification_passed: true,
                prior_actors: existing.stage_actors.clone(),
                vendor_conflicted_actors: Vec::new(),
                evidence_refs: Vec::new(),
                now,
            };
            let decision = self.policy.evaluate(&ctx);
            snap.policy_decisions.push(decision.clone());

            if decision.outcome != PolicyOutcome::Allow {
                append_audit(
                    snap,
                    AuditInput {
                        event_type: "BudgetReservationBlocked",
                        actor,
                        resource_type: "Project",
                        resource_id: existing.id.to_string(),
                        action: "ReserveBudget",
                        prev_state: Some(existing.state.to_string()),
                        new_state: None,
                        decision: &decision,
                        correlation_id: corr,
                        causation_id: None,
                        evidence_refs: Vec::new(),
                    },
                );
                return Ok(Err(policy_blocked(decision)));
            }

            if let Err(e) = budget_source.reserve(cmd.amount) {
                return Ok(Err(WorkflowError::Domain(e)));
            }

            let allocation = BudgetAllocation {
                id: BudgetAllocationId::new_v4(),
                project_id: existing.id,
                budget_source_id: budget_source.id,
                reserved_amount: cmd.amount,
                authorized_by: actor.actor_id,
                authorized_at: now,
            };

            let mut updated = existing;
            let prev_state = match updated.transition_to(ProjectState::Funded, now) {
                Ok(p) => p,
                Err(e) => return Ok(Err(WorkflowError::Domain(e))),
            };
            updated.budget_allocation_id = Some(allocation.id);
            updated.stage_actors.budget_approver = Some(actor.actor_id);

            snap.budget_sources.insert(budget_source.id, budget_source);
            snap.allocations.insert(allocation.id, allocation.clone());
            snap.projects.insert(updated.id, updated.clone());

            append_audit(
                snap,
                AuditInput {
                    event_type: "BudgetReserved",
                    actor,
                    resource_type: "Project",
                    resource_id: updated.id.to_string(),
                    action: "ReserveBudget",
                    prev_state: Some(prev_state.to_string()),
                    new_state: Some(updated.state.to_string()),
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: vec![format!("budget_allocation:{}", allocation.id)],
                },
            );

            Ok(Ok((updated, allocation)))
        });

        res.map_err(WorkflowError::Storage)?
    }

    /// Stage 4: Procurement / Vendor Selection (`Funded -> Procurement`).
    pub fn select_vendor(
        &self,
        actor: &ActorContext,
        cmd: SelectVendorCmd,
    ) -> Result<(Project, ProcurementPackage), WorkflowError> {
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);

        let res = self.repo.with_write_tx(|snap| {
            let Some(existing) = snap.projects.get(&cmd.project_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "project {}",
                    cmd.project_id
                ))));
            };
            let Some(vendor) = snap.vendors.get(&cmd.vendor_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "vendor {}",
                    cmd.vendor_id
                ))));
            };
            if !vendor.active {
                return Ok(Err(WorkflowError::Conflict(
                    "selected vendor is inactive".to_string(),
                )));
            }

            let reserved_amt = existing
                .budget_allocation_id
                .and_then(|id| snap.allocations.get(&id))
                .map(|a| a.reserved_amount);

            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::SelectVendor,
                resource_org_id: existing.organization_id,
                project_id: Some(existing.id),
                resource_state: Some(existing.state),
                transaction_amount: Some(cmd.quoted_amount),
                budget_available: None,
                reserved_budget: reserved_amt,
                evidence_present: true,
                verification_passed: true,
                prior_actors: existing.stage_actors.clone(),
                vendor_conflicted_actors: vendor.conflicted_actors,
                evidence_refs: Vec::new(),
                now,
            };
            let decision = self.policy.evaluate(&ctx);
            snap.policy_decisions.push(decision.clone());

            if decision.outcome != PolicyOutcome::Allow {
                append_audit(
                    snap,
                    AuditInput {
                        event_type: "VendorSelectionBlocked",
                        actor,
                        resource_type: "Project",
                        resource_id: existing.id.to_string(),
                        action: "SelectVendor",
                        prev_state: Some(existing.state.to_string()),
                        new_state: None,
                        decision: &decision,
                        correlation_id: corr,
                        causation_id: None,
                        evidence_refs: Vec::new(),
                    },
                );
                return Ok(Err(policy_blocked(decision)));
            }

            let pkg = ProcurementPackage {
                id: ProcurementId::new_v4(),
                project_id: existing.id,
                selected_vendor_id: vendor.id,
                method: cmd.method,
                quoted_amount: cmd.quoted_amount,
                selected_by: actor.actor_id,
                selected_at: now,
            };

            let mut updated = existing;
            let prev_state = match updated.transition_to(ProjectState::Procurement, now) {
                Ok(p) => p,
                Err(e) => return Ok(Err(WorkflowError::Domain(e))),
            };
            updated.procurement_id = Some(pkg.id);
            updated.stage_actors.procurement_selector = Some(actor.actor_id);

            snap.procurements.insert(pkg.id, pkg.clone());
            snap.projects.insert(updated.id, updated.clone());
            append_audit(
                snap,
                AuditInput {
                    event_type: "VendorSelected",
                    actor,
                    resource_type: "Project",
                    resource_id: updated.id.to_string(),
                    action: "SelectVendor",
                    prev_state: Some(prev_state.to_string()),
                    new_state: Some(updated.state.to_string()),
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: vec![format!("procurement:{}", pkg.id)],
                },
            );

            Ok(Ok((updated, pkg)))
        });

        res.map_err(WorkflowError::Storage)?
    }

    /// Stage 5: Contract & Purchase Order Authorization (`Procurement -> Contracted`).
    pub fn authorize_contract(
        &self,
        actor: &ActorContext,
        cmd: AuthorizeContractCmd,
    ) -> Result<(Project, Contract, PurchaseOrder), WorkflowError> {
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);

        let res = self.repo.with_write_tx(|snap| {
            let Some(existing) = snap.projects.get(&cmd.project_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "project {}",
                    cmd.project_id
                ))));
            };
            let Some(procurement) = existing
                .procurement_id
                .and_then(|id| snap.procurements.get(&id))
                .cloned()
            else {
                return Ok(Err(WorkflowError::Conflict(
                    "missing procurement record".to_string(),
                )));
            };
            let Some(allocation) = existing
                .budget_allocation_id
                .and_then(|id| snap.allocations.get(&id))
                .cloned()
            else {
                return Ok(Err(WorkflowError::Conflict(
                    "missing budget allocation".to_string(),
                )));
            };
            let vendor_conflicts = snap
                .vendors
                .get(&procurement.selected_vendor_id)
                .map(|v| v.conflicted_actors.clone())
                .unwrap_or_default();

            if cmd.ordered_quantity == 0 {
                return Ok(Err(WorkflowError::Domain(DomainError::Validation(
                    "ordered_quantity must be positive".to_string(),
                ))));
            }

            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::AuthorizeContract,
                resource_org_id: existing.organization_id,
                project_id: Some(existing.id),
                resource_state: Some(existing.state),
                transaction_amount: Some(cmd.agreed_amount),
                budget_available: None,
                reserved_budget: Some(allocation.reserved_amount),
                evidence_present: true,
                verification_passed: true,
                prior_actors: existing.stage_actors.clone(),
                vendor_conflicted_actors: vendor_conflicts,
                evidence_refs: Vec::new(),
                now,
            };
            let decision = self.policy.evaluate(&ctx);
            snap.policy_decisions.push(decision.clone());

            if decision.outcome != PolicyOutcome::Allow {
                append_audit(
                    snap,
                    AuditInput {
                        event_type: "ContractAuthorizationBlocked",
                        actor,
                        resource_type: "Project",
                        resource_id: existing.id.to_string(),
                        action: "AuthorizeContract",
                        prev_state: Some(existing.state.to_string()),
                        new_state: None,
                        decision: &decision,
                        correlation_id: corr,
                        causation_id: None,
                        evidence_refs: Vec::new(),
                    },
                );
                return Ok(Err(policy_blocked(decision)));
            }

            let contract = Contract {
                id: ContractId::new_v4(),
                project_id: existing.id,
                procurement_id: procurement.id,
                vendor_id: procurement.selected_vendor_id,
                agreed_amount: cmd.agreed_amount,
                ordered_quantity: cmd.ordered_quantity,
                authorized_by: actor.actor_id,
                authorized_at: now,
            };
            let po = PurchaseOrder {
                id: PurchaseOrderId::new_v4(),
                contract_id: contract.id,
                project_id: existing.id,
                ordered_quantity: cmd.ordered_quantity,
                agreed_amount: cmd.agreed_amount,
                issued_at: now,
            };

            let mut updated = existing;
            let prev_state = match updated.transition_to(ProjectState::Contracted, now) {
                Ok(p) => p,
                Err(e) => return Ok(Err(WorkflowError::Domain(e))),
            };
            updated.contract_id = Some(contract.id);
            updated.purchase_order_id = Some(po.id);
            updated.stage_actors.contract_authorizer = Some(actor.actor_id);

            snap.contracts.insert(contract.id, contract.clone());
            snap.purchase_orders.insert(po.id, po.clone());
            snap.projects.insert(updated.id, updated.clone());

            append_audit(
                snap,
                AuditInput {
                    event_type: "ContractAuthorized",
                    actor,
                    resource_type: "Project",
                    resource_id: updated.id.to_string(),
                    action: "AuthorizeContract",
                    prev_state: Some(prev_state.to_string()),
                    new_state: Some(updated.state.to_string()),
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: vec![
                        format!("contract:{}", contract.id),
                        format!("po:{}", po.id),
                    ],
                },
            );

            Ok(Ok((updated, contract, po)))
        });

        res.map_err(WorkflowError::Storage)?
    }

    /// Stage 6: Delivery Evidence Submission (`Contracted -> InProgress`).
    pub fn submit_delivery_evidence(
        &self,
        actor: &ActorContext,
        cmd: SubmitDeliveryEvidenceCmd,
    ) -> Result<(Project, DeliveryReceipt), WorkflowError> {
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);

        let res = self.repo.with_write_tx(|snap| {
            let Some(existing) = snap.projects.get(&cmd.project_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "project {}",
                    cmd.project_id
                ))));
            };
            let (Some(contract_id), Some(po_id)) =
                (existing.contract_id, existing.purchase_order_id)
            else {
                return Ok(Err(WorkflowError::Conflict(
                    "missing contract or purchase order".to_string(),
                )));
            };
            if cmd.evidence_sha256.trim().is_empty() {
                return Ok(Err(WorkflowError::Domain(DomainError::Validation(
                    "evidence_sha256 must not be empty".to_string(),
                ))));
            }

            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::SubmitDeliveryEvidence,
                resource_org_id: existing.organization_id,
                project_id: Some(existing.id),
                resource_state: Some(existing.state),
                transaction_amount: None,
                budget_available: None,
                reserved_budget: None,
                evidence_present: true,
                verification_passed: true,
                prior_actors: existing.stage_actors.clone(),
                vendor_conflicted_actors: Vec::new(),
                evidence_refs: vec![format!("sha256:{}", cmd.evidence_sha256)],
                now,
            };
            let decision = self.policy.evaluate(&ctx);
            snap.policy_decisions.push(decision.clone());

            if decision.outcome != PolicyOutcome::Allow {
                append_audit(
                    snap,
                    AuditInput {
                        event_type: "DeliveryEvidenceBlocked",
                        actor,
                        resource_type: "Project",
                        resource_id: existing.id.to_string(),
                        action: "SubmitDeliveryEvidence",
                        prev_state: Some(existing.state.to_string()),
                        new_state: None,
                        decision: &decision,
                        correlation_id: corr,
                        causation_id: None,
                        evidence_refs: Vec::new(),
                    },
                );
                return Ok(Err(policy_blocked(decision)));
            }

            let receipt = DeliveryReceipt {
                id: DeliveryReceiptId::new_v4(),
                project_id: existing.id,
                contract_id,
                purchase_order_id: po_id,
                delivered_quantity: cmd.delivered_quantity,
                evidence_sha256: cmd.evidence_sha256,
                submitted_by: actor.actor_id,
                submitted_at: now,
            };

            let mut updated = existing;
            let prev_state = match updated.transition_to(ProjectState::InProgress, now) {
                Ok(p) => p,
                Err(e) => return Ok(Err(WorkflowError::Domain(e))),
            };
            updated.delivery_receipt_id = Some(receipt.id);
            updated.stage_actors.delivery_submitter = Some(actor.actor_id);

            snap.delivery_receipts.insert(receipt.id, receipt.clone());
            snap.projects.insert(updated.id, updated.clone());
            append_audit(
                snap,
                AuditInput {
                    event_type: "DeliveryEvidenceSubmitted",
                    actor,
                    resource_type: "Project",
                    resource_id: updated.id.to_string(),
                    action: "SubmitDeliveryEvidence",
                    prev_state: Some(prev_state.to_string()),
                    new_state: Some(updated.state.to_string()),
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: vec![format!("delivery_receipt:{}", receipt.id)],
                },
            );

            Ok(Ok((updated, receipt)))
        });

        res.map_err(WorkflowError::Storage)?
    }

    /// Stage 7: Independent Verification (`InProgress -> Verification`, or `OnHold` if failed).
    pub fn verify_delivery(
        &self,
        actor: &ActorContext,
        cmd: VerifyDeliveryCmd,
    ) -> Result<(Project, VerificationRecord), WorkflowError> {
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);

        let res = self.repo.with_write_tx(|snap| {
            let Some(existing) = snap.projects.get(&cmd.project_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "project {}",
                    cmd.project_id
                ))));
            };
            let Some(receipt_id) = existing.delivery_receipt_id else {
                return Ok(Err(WorkflowError::Conflict(
                    "missing delivery receipt".to_string(),
                )));
            };

            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::VerifyDelivery,
                resource_org_id: existing.organization_id,
                project_id: Some(existing.id),
                resource_state: Some(existing.state),
                transaction_amount: None,
                budget_available: None,
                reserved_budget: None,
                evidence_present: true,
                verification_passed: true,
                prior_actors: existing.stage_actors.clone(),
                vendor_conflicted_actors: Vec::new(),
                evidence_refs: vec![format!("delivery_receipt:{receipt_id}")],
                now,
            };
            let decision = self.policy.evaluate(&ctx);
            snap.policy_decisions.push(decision.clone());

            if decision.outcome != PolicyOutcome::Allow {
                append_audit(
                    snap,
                    AuditInput {
                        event_type: "DeliveryVerificationBlocked",
                        actor,
                        resource_type: "Project",
                        resource_id: existing.id.to_string(),
                        action: "VerifyDelivery",
                        prev_state: Some(existing.state.to_string()),
                        new_state: None,
                        decision: &decision,
                        correlation_id: corr,
                        causation_id: None,
                        evidence_refs: Vec::new(),
                    },
                );
                return Ok(Err(policy_blocked(decision)));
            }

            let verification = VerificationRecord {
                id: VerificationId::new_v4(),
                project_id: existing.id,
                delivery_receipt_id: receipt_id,
                accepted_quantity: cmd.accepted_quantity,
                passed: cmd.passed,
                notes: cmd.notes.clone(),
                verified_by: actor.actor_id,
                verified_at: now,
            };

            let mut updated = existing;
            let next_state = if cmd.passed {
                ProjectState::Verification
            } else {
                ProjectState::OnHold
            };
            let prev_state = match updated.transition_to(next_state, now) {
                Ok(p) => p,
                Err(e) => return Ok(Err(WorkflowError::Domain(e))),
            };
            updated.verification_id = Some(verification.id);
            updated.stage_actors.verifier = Some(actor.actor_id);

            if !cmd.passed {
                let rc = ReviewCase {
                    id: ReviewCaseId::new_v4(),
                    project_id: updated.id,
                    status: ReviewCaseStatus::Open,
                    reason_codes: vec!["VERIFICATION_FAILED".to_string()],
                    discrepancy_summary: cmd.notes,
                    created_at: now,
                    resolved_by: None,
                    resolved_at: None,
                    resolution_note: None,
                };
                updated.active_review_case_id = Some(rc.id);
                snap.review_cases.insert(rc.id, rc);
            }

            snap.verifications
                .insert(verification.id, verification.clone());
            snap.projects.insert(updated.id, updated.clone());
            append_audit(
                snap,
                AuditInput {
                    event_type: "DeliveryVerified",
                    actor,
                    resource_type: "Project",
                    resource_id: updated.id.to_string(),
                    action: "VerifyDelivery",
                    prev_state: Some(prev_state.to_string()),
                    new_state: Some(updated.state.to_string()),
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: vec![format!("verification:{}", verification.id)],
                },
            );

            Ok(Ok((updated, verification)))
        });

        res.map_err(WorkflowError::Storage)?
    }

    /// Stage 8: Invoice Submission & Three-Way Matching (`Verification -> InvoiceMatched` or `OnHold`).
    pub fn submit_invoice_and_match(
        &self,
        actor: &ActorContext,
        cmd: SubmitInvoiceCmd,
    ) -> Result<InvoiceSubmissionOutcome, WorkflowError> {
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);

        let res = self.repo.with_write_tx(|snap| {
            let Some(existing) = snap.projects.get(&cmd.project_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "project {}",
                    cmd.project_id
                ))));
            };
            let (Some(contract_id), Some(po_id), Some(receipt_id), Some(verification_id)) = (
                existing.contract_id,
                existing.purchase_order_id,
                existing.delivery_receipt_id,
                existing.verification_id,
            ) else {
                return Ok(Err(WorkflowError::Conflict(
                    "missing contract, PO, receipt, or verification".to_string(),
                )));
            };

            let contract = snap
                .contracts
                .get(&contract_id)
                .cloned()
                .ok_or_else(|| "missing contract record".to_string())?;
            let po = snap
                .purchase_orders
                .get(&po_id)
                .cloned()
                .ok_or_else(|| "missing PO record".to_string())?;
            let verification = snap
                .verifications
                .get(&verification_id)
                .cloned()
                .ok_or_else(|| "missing verification record".to_string())?;

            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::SubmitInvoice,
                resource_org_id: existing.organization_id,
                project_id: Some(existing.id),
                resource_state: Some(existing.state),
                transaction_amount: Some(cmd.invoiced_amount),
                budget_available: None,
                reserved_budget: None,
                evidence_present: true,
                verification_passed: verification.passed,
                prior_actors: existing.stage_actors.clone(),
                vendor_conflicted_actors: Vec::new(),
                evidence_refs: vec![format!("invoice_no:{}", cmd.external_invoice_number)],
                now,
            };
            let decision = self.policy.evaluate(&ctx);
            snap.policy_decisions.push(decision.clone());

            if decision.outcome != PolicyOutcome::Allow {
                append_audit(
                    snap,
                    AuditInput {
                        event_type: "InvoiceSubmissionBlocked",
                        actor,
                        resource_type: "Project",
                        resource_id: existing.id.to_string(),
                        action: "SubmitInvoice",
                        prev_state: Some(existing.state.to_string()),
                        new_state: None,
                        decision: &decision,
                        correlation_id: corr,
                        causation_id: None,
                        evidence_refs: Vec::new(),
                    },
                );
                return Ok(Err(policy_blocked(decision)));
            }

            // Duplicate invoice check (Invariant #2)
            let is_duplicate = snap.invoices.values().any(|inv| {
                inv.external_invoice_number == cmd.external_invoice_number
                    && (inv.contract_id == contract.id || inv.vendor_id == cmd.vendor_id)
            });
            if is_duplicate {
                append_audit(
                    snap,
                    AuditInput {
                        event_type: "DuplicateInvoiceRejected",
                        actor,
                        resource_type: "Project",
                        resource_id: existing.id.to_string(),
                        action: "SubmitInvoice",
                        prev_state: Some(existing.state.to_string()),
                        new_state: None,
                        decision: &decision,
                        correlation_id: corr,
                        causation_id: None,
                        evidence_refs: vec![format!(
                            "duplicate_invoice:{}",
                            cmd.external_invoice_number
                        )],
                    },
                );
                return Ok(Err(WorkflowError::DuplicateInvoice(
                    cmd.external_invoice_number,
                )));
            }

            let invoice = Invoice {
                id: InvoiceId::new_v4(),
                project_id: existing.id,
                contract_id: contract.id,
                purchase_order_id: po.id,
                delivery_receipt_id: receipt_id,
                vendor_id: cmd.vendor_id,
                external_invoice_number: cmd.external_invoice_number,
                invoiced_quantity: cmd.invoiced_quantity,
                invoiced_amount: cmd.invoiced_amount,
                submitted_by: actor.actor_id,
                submitted_at: now,
            };

            // Deterministic Three-Way Matching (Section 12)
            let mut discrepancies: Vec<String> = Vec::new();
            if invoice.vendor_id != contract.vendor_id {
                discrepancies.push("VENDOR_MISMATCH".to_string());
            }
            if invoice.invoiced_quantity > po.ordered_quantity {
                discrepancies.push("QUANTITY_EXCEEDS_PO".to_string());
            }
            if invoice.invoiced_quantity > verification.accepted_quantity {
                discrepancies.push("QUANTITY_EXCEEDS_VERIFIED_DELIVERY".to_string());
            }
            if invoice.invoiced_amount > contract.agreed_amount {
                discrepancies.push("AMOUNT_EXCEEDS_CONTRACT".to_string());
            }
            if !verification.passed {
                discrepancies.push("VERIFICATION_NOT_PASSED".to_string());
            }

            let mut updated = existing;
            snap.invoices.insert(invoice.id, invoice.clone());
            updated.invoice_id = Some(invoice.id);

            if discrepancies.is_empty() {
                let prev_state = match updated.transition_to(ProjectState::InvoiceMatched, now) {
                    Ok(p) => p,
                    Err(e) => return Ok(Err(WorkflowError::Domain(e))),
                };
                snap.projects.insert(updated.id, updated.clone());
                append_audit(
                    snap,
                    AuditInput {
                        event_type: "InvoiceMatched",
                        actor,
                        resource_type: "Project",
                        resource_id: updated.id.to_string(),
                        action: "SubmitInvoice",
                        prev_state: Some(prev_state.to_string()),
                        new_state: Some(updated.state.to_string()),
                        decision: &decision,
                        correlation_id: corr,
                        causation_id: None,
                        evidence_refs: vec![format!("invoice:{}", invoice.id)],
                    },
                );
                Ok(Ok(InvoiceSubmissionOutcome::Matched {
                    invoice,
                    project: updated,
                }))
            } else {
                let review_case = ReviewCase {
                    id: ReviewCaseId::new_v4(),
                    project_id: updated.id,
                    status: ReviewCaseStatus::Open,
                    reason_codes: discrepancies.clone(),
                    discrepancy_summary: format!(
                        "Three-way match placed invoice {} on hold: {}",
                        invoice.external_invoice_number,
                        discrepancies.join(", ")
                    ),
                    created_at: now,
                    resolved_by: None,
                    resolved_at: None,
                    resolution_note: None,
                };
                let prev_state = match updated.transition_to(ProjectState::OnHold, now) {
                    Ok(p) => p,
                    Err(e) => return Ok(Err(WorkflowError::Domain(e))),
                };
                updated.active_review_case_id = Some(review_case.id);
                snap.review_cases
                    .insert(review_case.id, review_case.clone());
                snap.projects.insert(updated.id, updated.clone());

                append_audit(
                    snap,
                    AuditInput {
                        event_type: "InvoicePlacedOnHold",
                        actor,
                        resource_type: "Project",
                        resource_id: updated.id.to_string(),
                        action: "SubmitInvoice",
                        prev_state: Some(prev_state.to_string()),
                        new_state: Some(updated.state.to_string()),
                        decision: &decision,
                        correlation_id: corr,
                        causation_id: None,
                        evidence_refs: vec![
                            format!("invoice:{}", invoice.id),
                            format!("review_case:{}", review_case.id),
                        ],
                    },
                );
                Ok(Ok(InvoiceSubmissionOutcome::PlacedOnHold {
                    invoice,
                    review_case,
                    project: updated,
                }))
            }
        });

        res.map_err(WorkflowError::Storage)?
    }

    /// Resolves an `OnHold` review case either back to `Verification` or escalates to `Disputed`.
    pub fn resolve_review_case(
        &self,
        actor: &ActorContext,
        cmd: ResolveReviewCaseCmd,
    ) -> Result<(Project, ReviewCase), WorkflowError> {
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);

        let res = self.repo.with_write_tx(|snap| {
            let Some(existing) = snap.projects.get(&cmd.project_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "project {}",
                    cmd.project_id
                ))));
            };
            let Some(mut rc) = snap.review_cases.get(&cmd.review_case_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "review_case {}",
                    cmd.review_case_id
                ))));
            };
            if rc.project_id != existing.id {
                return Ok(Err(WorkflowError::Conflict(
                    "review case does not belong to project".to_string(),
                )));
            }

            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::ResolveReviewCase,
                resource_org_id: existing.organization_id,
                project_id: Some(existing.id),
                resource_state: Some(existing.state),
                transaction_amount: None,
                budget_available: None,
                reserved_budget: None,
                evidence_present: true,
                verification_passed: true,
                prior_actors: existing.stage_actors.clone(),
                vendor_conflicted_actors: Vec::new(),
                evidence_refs: vec![format!("review_case:{}", rc.id)],
                now,
            };
            let decision = self.policy.evaluate(&ctx);
            snap.policy_decisions.push(decision.clone());

            if decision.outcome != PolicyOutcome::Allow {
                return Ok(Err(policy_blocked(decision)));
            }

            let target = if cmd.return_to_verification {
                rc.status = ReviewCaseStatus::ResolvedApproved;
                ProjectState::Verification
            } else {
                rc.status = ReviewCaseStatus::EscalatedDispute;
                ProjectState::Disputed
            };
            rc.resolved_by = Some(actor.actor_id);
            rc.resolved_at = Some(now);
            rc.resolution_note = Some(cmd.resolution_note);

            let mut updated = existing;
            let prev_state = match updated.transition_to(target, now) {
                Ok(p) => p,
                Err(e) => return Ok(Err(WorkflowError::Domain(e))),
            };
            updated.active_review_case_id = None;

            snap.review_cases.insert(rc.id, rc.clone());
            snap.projects.insert(updated.id, updated.clone());
            append_audit(
                snap,
                AuditInput {
                    event_type: "ReviewCaseResolved",
                    actor,
                    resource_type: "Project",
                    resource_id: updated.id.to_string(),
                    action: "ResolveReviewCase",
                    prev_state: Some(prev_state.to_string()),
                    new_state: Some(updated.state.to_string()),
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: vec![format!("review_case:{}", rc.id)],
                },
            );

            Ok(Ok((updated, rc)))
        });

        res.map_err(WorkflowError::Storage)?
    }

    /// Stage 9: Explicit Human Payment Authorization (`InvoiceMatched -> PaymentAuthorized`).
    pub fn authorize_payment(
        &self,
        actor: &ActorContext,
        cmd: AuthorizePaymentCmd,
    ) -> Result<(Project, PaymentAuthorization), WorkflowError> {
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);

        let res = self.repo.with_write_tx(|snap| {
            let Some(existing) = snap.projects.get(&cmd.project_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "project {}",
                    cmd.project_id
                ))));
            };
            let Some(invoice) = existing
                .invoice_id
                .and_then(|id| snap.invoices.get(&id))
                .cloned()
            else {
                return Ok(Err(WorkflowError::Conflict(
                    "missing matched invoice".to_string(),
                )));
            };
            if cmd.rationale.trim().is_empty() {
                return Ok(Err(WorkflowError::Domain(DomainError::Validation(
                    "payment authorization rationale must not be empty".to_string(),
                ))));
            }

            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::AuthorizePayment,
                resource_org_id: existing.organization_id,
                project_id: Some(existing.id),
                resource_state: Some(existing.state),
                transaction_amount: Some(invoice.invoiced_amount),
                budget_available: None,
                reserved_budget: None,
                evidence_present: true,
                verification_passed: true,
                prior_actors: existing.stage_actors.clone(),
                vendor_conflicted_actors: Vec::new(),
                evidence_refs: vec![format!("invoice:{}", invoice.id)],
                now,
            };
            let decision = self.policy.evaluate(&ctx);
            snap.policy_decisions.push(decision.clone());

            if decision.outcome != PolicyOutcome::Allow {
                append_audit(
                    snap,
                    AuditInput {
                        event_type: "PaymentAuthorizationBlocked",
                        actor,
                        resource_type: "Project",
                        resource_id: existing.id.to_string(),
                        action: "AuthorizePayment",
                        prev_state: Some(existing.state.to_string()),
                        new_state: None,
                        decision: &decision,
                        correlation_id: corr,
                        causation_id: None,
                        evidence_refs: Vec::new(),
                    },
                );
                return Ok(Err(policy_blocked(decision)));
            }

            let auth = PaymentAuthorization {
                id: PaymentAuthorizationId::new_v4(),
                project_id: existing.id,
                invoice_id: invoice.id,
                authorized_amount: invoice.invoiced_amount,
                policy_decision_id: decision.decision_id,
                policy_version: decision.policy_version_id,
                authorized_by: actor.actor_id,
                rationale: cmd.rationale,
                authorized_at: now,
            };

            let mut updated = existing;
            let prev_state = match updated.transition_to(ProjectState::PaymentAuthorized, now) {
                Ok(p) => p,
                Err(e) => return Ok(Err(WorkflowError::Domain(e))),
            };
            updated.payment_authorization_id = Some(auth.id);
            updated.stage_actors.payment_approver = Some(actor.actor_id);

            snap.payment_authorizations.insert(auth.id, auth.clone());
            snap.projects.insert(updated.id, updated.clone());
            append_audit(
                snap,
                AuditInput {
                    event_type: "PaymentAuthorized",
                    actor,
                    resource_type: "Project",
                    resource_id: updated.id.to_string(),
                    action: "AuthorizePayment",
                    prev_state: Some(prev_state.to_string()),
                    new_state: Some(updated.state.to_string()),
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: vec![format!("payment_authorization:{}", auth.id)],
                },
            );

            Ok(Ok((updated, auth)))
        });

        res.map_err(WorkflowError::Storage)?
    }

    /// Stage 10: Idempotent Simulated Settlement (`PaymentAuthorized -> Completed`).
    pub fn settle_payment(
        &self,
        actor: &ActorContext,
        cmd: SettlePaymentCmd,
    ) -> Result<(Project, Settlement), WorkflowError> {
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);

        if cmd.idempotency_key.trim().is_empty() {
            return Err(WorkflowError::Domain(DomainError::Validation(
                "idempotency_key must not be empty".to_string(),
            )));
        }

        let res = self.repo.with_write_tx(|snap| {
            let Some(existing) = snap.projects.get(&cmd.project_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "project {}",
                    cmd.project_id
                ))));
            };

            // Verify caller authorization & tenant boundary before checking idempotency cache.
            if !actor.is_active_at(now)
                || actor.organization_id != existing.organization_id
                || !actor.has_permission(civitas_domain::Permission::ExecuteSettlement)
                || actor.actor_type == civitas_domain::ActorType::Agent
            {
                let auth_ctx = PolicyContext {
                    actor: actor.clone(),
                    operation: Operation::ExecuteSettlement,
                    resource_org_id: existing.organization_id,
                    project_id: Some(existing.id),
                    resource_state: Some(existing.state),
                    transaction_amount: None,
                    budget_available: None,
                    reserved_budget: None,
                    evidence_present: true,
                    verification_passed: true,
                    prior_actors: existing.stage_actors.clone(),
                    vendor_conflicted_actors: Vec::new(),
                    evidence_refs: Vec::new(),
                    now,
                };
                let decision = self.policy.evaluate(&auth_ctx);
                snap.policy_decisions.push(decision.clone());
                return Ok(Err(policy_blocked(decision)));
            }

            // Idempotency return if already settled with this exact key (Invariant #12)
            if let Some(existing_settlement) = snap
                .settlements
                .values()
                .find(|s| s.idempotency_key == cmd.idempotency_key && s.project_id == existing.id)
                .cloned()
            {
                return Ok(Ok((existing, existing_settlement)));
            }

            let Some(auth) = existing
                .payment_authorization_id
                .and_then(|id| snap.payment_authorizations.get(&id))
                .cloned()
            else {
                return Ok(Err(WorkflowError::Conflict(
                    "missing payment authorization".to_string(),
                )));
            };
            let Some(allocation) = existing
                .budget_allocation_id
                .and_then(|id| snap.allocations.get(&id))
                .cloned()
            else {
                return Ok(Err(WorkflowError::Conflict(
                    "missing budget allocation".to_string(),
                )));
            };
            let Some(mut budget_source) = snap
                .budget_sources
                .get(&allocation.budget_source_id)
                .cloned()
            else {
                return Ok(Err(WorkflowError::Conflict(
                    "missing budget source".to_string(),
                )));
            };

            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::ExecuteSettlement,
                resource_org_id: existing.organization_id,
                project_id: Some(existing.id),
                resource_state: Some(existing.state),
                transaction_amount: Some(auth.authorized_amount),
                budget_available: None,
                reserved_budget: Some(allocation.reserved_amount),
                evidence_present: true,
                verification_passed: true,
                prior_actors: existing.stage_actors.clone(),
                vendor_conflicted_actors: Vec::new(),
                evidence_refs: vec![format!("payment_authorization:{}", auth.id)],
                now,
            };
            let decision = self.policy.evaluate(&ctx);
            snap.policy_decisions.push(decision.clone());

            if decision.outcome != PolicyOutcome::Allow {
                return Ok(Err(policy_blocked(decision)));
            }

            if let Err(e) = budget_source.settle_reserved(auth.authorized_amount) {
                return Ok(Err(WorkflowError::Domain(e)));
            }

            let settlement = Settlement {
                id: SettlementId::new_v4(),
                project_id: existing.id,
                payment_authorization_id: auth.id,
                invoice_id: auth.invoice_id,
                budget_source_id: budget_source.id,
                amount: auth.authorized_amount,
                idempotency_key: cmd.idempotency_key,
                settled_by: actor.actor_id,
                settled_at: now,
            };

            let mut updated = existing;
            let prev_state = match updated.transition_to(ProjectState::Completed, now) {
                Ok(p) => p,
                Err(e) => return Ok(Err(WorkflowError::Domain(e))),
            };
            updated.settlement_id = Some(settlement.id);

            snap.budget_sources.insert(budget_source.id, budget_source);
            snap.settlements.insert(settlement.id, settlement.clone());
            snap.projects.insert(updated.id, updated.clone());

            append_audit(
                snap,
                AuditInput {
                    event_type: "SettlementExecuted",
                    actor,
                    resource_type: "Project",
                    resource_id: updated.id.to_string(),
                    action: "ExecuteSettlement",
                    prev_state: Some(prev_state.to_string()),
                    new_state: Some(updated.state.to_string()),
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: vec![format!("settlement:{}", settlement.id)],
                },
            );

            Ok(Ok((updated, settlement)))
        });

        res.map_err(WorkflowError::Storage)?
    }

    /// Authenticated internal project query enforcing org & permission checks (Invariant #13).
    pub fn get_project(
        &self,
        actor: &ActorContext,
        project_id: ProjectId,
    ) -> Result<Project, WorkflowError> {
        let now = Utc::now();
        self.repo
            .with_read(|snap| {
                let project = snap
                    .projects
                    .get(&project_id)
                    .cloned()
                    .ok_or_else(|| WorkflowError::NotFound(format!("project {project_id}")))?;
                let ctx = PolicyContext {
                    actor: actor.clone(),
                    operation: Operation::ReadInternal,
                    resource_org_id: project.organization_id,
                    project_id: Some(project.id),
                    resource_state: Some(project.state),
                    transaction_amount: None,
                    budget_available: None,
                    reserved_budget: None,
                    evidence_present: true,
                    verification_passed: true,
                    prior_actors: project.stage_actors.clone(),
                    vendor_conflicted_actors: Vec::new(),
                    evidence_refs: Vec::new(),
                    now,
                };
                let decision = self.policy.evaluate(&ctx);
                if decision.outcome != PolicyOutcome::Allow {
                    return Err(policy_blocked(decision));
                }
                Ok(project)
            })
            .map_err(WorkflowError::Storage)?
    }

    /// Deliberate sanitized Public Explorer projection (Section 13.3, Invariant #14).
    pub fn list_public_projects(&self) -> Result<Vec<PublicProjectView>, WorkflowError> {
        self.repo
            .with_read(|snap| {
                snap.projects
                    .values()
                    .map(|p| project_to_public_view(snap, p))
                    .collect()
            })
            .map_err(WorkflowError::Storage)
    }

    pub fn get_public_project(
        &self,
        project_id: ProjectId,
    ) -> Result<PublicProjectView, WorkflowError> {
        self.repo
            .with_read(|snap| {
                let project = snap
                    .projects
                    .get(&project_id)
                    .ok_or_else(|| WorkflowError::NotFound(format!("project {project_id}")))?;
                Ok(project_to_public_view(snap, project))
            })
            .map_err(WorkflowError::Storage)?
    }

    /// Auditor-scoped read of the structured audit log.
    pub fn list_audit_events(
        &self,
        actor: &ActorContext,
        org_id: OrganizationId,
    ) -> Result<Vec<AuditEvent>, WorkflowError> {
        let now = Utc::now();
        self.repo
            .with_read(|snap| {
                let ctx = PolicyContext {
                    actor: actor.clone(),
                    operation: Operation::ReadAudit,
                    resource_org_id: org_id,
                    project_id: None,
                    resource_state: None,
                    transaction_amount: None,
                    budget_available: None,
                    reserved_budget: None,
                    evidence_present: true,
                    verification_passed: true,
                    prior_actors: StageActors::default(),
                    vendor_conflicted_actors: Vec::new(),
                    evidence_refs: Vec::new(),
                    now,
                };
                let decision = self.policy.evaluate(&ctx);
                if decision.outcome != PolicyOutcome::Allow {
                    return Err(policy_blocked(decision));
                }
                Ok(snap.audit_events.clone())
            })
            .map_err(WorkflowError::Storage)?
    }

    /// Verifies cryptographic hash-chain integrity across all recorded audit events.
    pub fn verify_audit_chain(&self) -> Result<usize, WorkflowError> {
        let events = self
            .repo
            .with_read(|snap| snap.audit_events.clone())
            .map_err(WorkflowError::Storage)?;
        verify_chain(&events)?;
        Ok(events.len())
    }
}

fn project_to_public_view(snap: &StateSnapshot, p: &Project) -> PublicProjectView {
    let contracted_amount = p
        .contract_id
        .and_then(|cid| snap.contracts.get(&cid))
        .map(|c| c.agreed_amount);
    let settled_amount = p
        .settlement_id
        .and_then(|sid| snap.settlements.get(&sid))
        .map(|s| s.amount);
    PublicProjectView::from_project(p, contracted_amount, settled_amount)
}

fn policy_blocked(decision: PolicyDecision) -> WorkflowError {
    WorkflowError::PolicyBlocked {
        outcome: decision.outcome,
        reasons: decision.reason_codes.clone(),
        decision: Box::new(decision),
    }
}

struct AuditInput<'a> {
    event_type: &'a str,
    actor: &'a ActorContext,
    resource_type: &'a str,
    resource_id: String,
    action: &'a str,
    prev_state: Option<String>,
    new_state: Option<String>,
    decision: &'a PolicyDecision,
    correlation_id: CorrelationId,
    causation_id: Option<CausationId>,
    evidence_refs: Vec<String>,
}

fn append_audit(snap: &mut StateSnapshot, input: AuditInput<'_>) {
    let (seq_no, prev_hash) = match snap.audit_events.last() {
        Some(last) => (last.seq_no + 1, last.event_hash.clone()),
        None => (1, GENESIS_HASH.to_string()),
    };

    let event = AuditEvent::seal(
        seq_no,
        prev_hash,
        NewAuditEvent {
            event_type: input.event_type.to_string(),
            actor_id: input.actor.actor_id,
            actor_type: input.actor.actor_type,
            resource_type: input.resource_type.to_string(),
            resource_id: input.resource_id,
            action: input.action.to_string(),
            prev_state: input.prev_state,
            new_state: input.new_state,
            policy_version: input.decision.policy_version_label.clone(),
            policy_decision_id: Some(input.decision.decision_id),
            correlation_id: input.correlation_id,
            causation_id: input.causation_id,
            timestamp: input.decision.timestamp,
            evidence_refs: input.evidence_refs,
            outcome: format!("{:?}", input.decision.outcome),
            reason_codes: input.decision.reason_codes.clone(),
        },
    );
    snap.audit_events.push(event);
}
