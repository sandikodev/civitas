use crate::store::{CivitasRepository, StateSnapshot};
use chrono::Utc;
use civitas_audit::{
    AuditCheckpoint, AuditEvent, AuditIntegrityError, GENESIS_HASH, NewAuditEvent, verify_chain,
};
use civitas_budget::{AccountCode, EntrySide, JournalLine, LedgerError};
use civitas_domain::{
    ActorContext, Asset, AssetId, AuditFinding, AuditFindingId, AuditSeverity, BudgetAllocation,
    BudgetAllocationId, BudgetSource, BudgetSourceId, CausationId, ChallengeCase, ChallengeId,
    ChallengeStatus, CommunityReport, CommunityReportId, Contract, ContractId, CorrelationId,
    DeliberationMode, DeliveryReceipt, DeliveryReceiptId, DomainError, EnvironmentalMetrics,
    GovernanceVote, Invoice, InvoiceId, MaintenanceRecord, MaintenanceRecordId, Money,
    OrganizationId, OutcomeEvaluation, OutcomeEvaluationId, PaymentAuthorization,
    PaymentAuthorizationId, ProcurementId, ProcurementMethod, ProcurementPackage, Project,
    ProjectId, ProjectState, PublicProjectView, PurchaseOrder, PurchaseOrderId, ReviewCase,
    ReviewCaseId, ReviewCaseStatus, Settlement, SettlementId, StageActors, Vendor, VendorId,
    VerificationId, VerificationRecord,
};
use civitas_policy::{Operation, PolicyContext, PolicyDecision, PolicyEngine, PolicyOutcome};
use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum WorkflowError {
    #[error(transparent)]
    Domain(#[from] DomainError),

    #[error(transparent)]
    Ledger(#[from] LedgerError),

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

#[derive(Debug, Clone)]
pub struct SubmitCommunityReportCmd {
    pub organization_id: OrganizationId,
    pub project_id: Option<ProjectId>,
    pub category: String,
    pub summary: String,
    pub location_label: String,
    pub evidence_sha256: Option<String>,
}

#[derive(Debug, Clone)]
pub struct EvaluateOutcomeCmd {
    pub project_id: ProjectId,
    pub impact_score: u8,
    pub beneficiary_summary: String,
    pub environmental_notes: String,
    pub correlation_id: Option<CorrelationId>,
}

#[derive(Debug, Clone)]
pub struct RegisterAssetCmd {
    pub project_id: ProjectId,
    pub asset_code: String,
    pub name: String,
    pub correlation_id: Option<CorrelationId>,
}

#[derive(Debug, Clone)]
pub struct RecordMaintenanceCmd {
    pub asset_id: AssetId,
    pub summary: String,
    pub cost: Money,
    pub correlation_id: Option<CorrelationId>,
}

#[derive(Debug, Clone)]
pub struct RecordAuditFindingCmd {
    pub organization_id: OrganizationId,
    pub project_id: Option<ProjectId>,
    pub severity: AuditSeverity,
    pub title: String,
    pub details: String,
    pub correlation_id: Option<CorrelationId>,
}

#[derive(Debug, Clone)]
pub struct CastGovernanceVoteCmd {
    pub project_id: ProjectId,
    pub approve: bool,
    pub rationale: String,
    pub correlation_id: Option<CorrelationId>,
}

#[derive(Debug, Clone)]
pub struct SubmitChallengeCmd {
    pub project_id: ProjectId,
    pub reason: String,
    pub requested_correction: String,
    pub correlation_id: Option<CorrelationId>,
}

#[derive(Debug, Clone)]
pub struct ResolveChallengeCmd {
    pub project_id: ProjectId,
    pub challenge_id: ChallengeId,
    pub uphold: bool,
    pub resolution_rationale: String,
    pub correlation_id: Option<CorrelationId>,
}

#[derive(Debug, Clone)]
pub struct RecordEnvironmentalMetricsCmd {
    pub project_id: ProjectId,
    pub waste_managed_kg: u64,
    pub energy_saved_kwh: u64,
    pub compliance_notes: String,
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
        self.create_project_proposal_with_mode(actor, cmd, DeliberationMode::SingleAuthority)
    }

    /// Stage 1 with explicit pluggable deliberation mode (`-> Proposed`).
    pub fn create_project_proposal_with_mode(
        &self,
        actor: &ActorContext,
        cmd: CreateProposalCmd,
        deliberation_mode: DeliberationMode,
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

            let mut project = match Project::new_proposal(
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
            project.deliberation_mode = deliberation_mode;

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

            if cmd.approve {
                let required_votes: usize = match existing.deliberation_mode {
                    DeliberationMode::SingleAuthority => 0,
                    DeliberationMode::MultiSigQuorum { required_approvals } => {
                        usize::from(required_approvals)
                    }
                    DeliberationMode::CommunityVote { min_yes_votes } => min_yes_votes as usize,
                    DeliberationMode::DelegatedCouncil {
                        required_council_votes,
                    } => usize::from(required_council_votes),
                };
                if required_votes > 0 {
                    let yes_count = snap
                        .governance_votes
                        .get(&existing.id)
                        .map(|votes| votes.iter().filter(|v| v.approve).count())
                        .unwrap_or(0);
                    if yes_count < required_votes {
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
                                evidence_refs: vec![format!(
                                    "quorum:{yes_count}/{required_votes}"
                                )],
                            },
                        );
                        return Ok(Err(WorkflowError::Conflict(format!(
                            "deliberation quorum not reached ({yes_count}/{required_votes} approving votes)"
                        ))));
                    }
                }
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

            if let Err(e) = snap.ledger.post(
                Some(updated.id),
                "BudgetReservation",
                allocation.id.to_string(),
                format!("Encumber {} for project {}", cmd.amount, updated.title),
                vec![
                    JournalLine {
                        account: AccountCode::BudgetAppropriation,
                        side: EntrySide::Credit,
                        amount: cmd.amount,
                    },
                    JournalLine {
                        account: AccountCode::EncumbranceReserved,
                        side: EntrySide::Debit,
                        amount: cmd.amount,
                    },
                ],
                now,
            ) {
                return Ok(Err(WorkflowError::Ledger(e)));
            }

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

            if let Err(e) = snap.ledger.post(
                Some(updated.id),
                "PaymentAuthorization",
                auth.id.to_string(),
                format!(
                    "Recognize payable for invoice {}",
                    invoice.external_invoice_number
                ),
                vec![
                    JournalLine {
                        account: AccountCode::EncumbranceReserved,
                        side: EntrySide::Credit,
                        amount: auth.authorized_amount,
                    },
                    JournalLine {
                        account: AccountCode::AccountsPayable,
                        side: EntrySide::Debit,
                        amount: auth.authorized_amount,
                    },
                ],
                now,
            ) {
                return Ok(Err(WorkflowError::Ledger(e)));
            }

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

            if let Err(e) = snap.ledger.post(
                Some(updated.id),
                "Settlement",
                settlement.id.to_string(),
                format!(
                    "Disburse simulated settlement {}",
                    settlement.idempotency_key
                ),
                vec![
                    JournalLine {
                        account: AccountCode::AccountsPayable,
                        side: EntrySide::Credit,
                        amount: settlement.amount,
                    },
                    JournalLine {
                        account: AccountCode::TreasuryDisbursed,
                        side: EntrySide::Debit,
                        amount: settlement.amount,
                    },
                ],
                now,
            ) {
                return Ok(Err(WorkflowError::Ledger(e)));
            }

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

    /// Stage 1–2: Public / community need report submission (no citizen PII stored).
    pub fn submit_community_report(
        &self,
        cmd: SubmitCommunityReportCmd,
    ) -> Result<CommunityReport, WorkflowError> {
        if cmd.category.trim().is_empty() || cmd.summary.trim().is_empty() {
            return Err(WorkflowError::Domain(DomainError::Validation(
                "community report category and summary must not be empty".to_string(),
            )));
        }
        let now = Utc::now();
        let report = CommunityReport {
            id: CommunityReportId::new_v4(),
            organization_id: cmd.organization_id,
            project_id: cmd.project_id,
            category: cmd.category,
            summary: cmd.summary,
            location_label: cmd.location_label,
            evidence_sha256: cmd.evidence_sha256,
            submitted_at: now,
        };
        self.repo
            .with_write_tx(|snap| {
                snap.community_reports.insert(report.id, report.clone());
                Ok(())
            })
            .map_err(WorkflowError::Storage)?;
        Ok(report)
    }

    /// Stage 16: Post-completion public and environmental outcome evaluation.
    pub fn evaluate_outcome(
        &self,
        actor: &ActorContext,
        cmd: EvaluateOutcomeCmd,
    ) -> Result<OutcomeEvaluation, WorkflowError> {
        if !(1..=5).contains(&cmd.impact_score) {
            return Err(WorkflowError::Domain(DomainError::Validation(
                "impact_score must be between 1 and 5".to_string(),
            )));
        }
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);
        let res = self.repo.with_write_tx(|snap| {
            let Some(mut project) = snap.projects.get(&cmd.project_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "project {}",
                    cmd.project_id
                ))));
            };
            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::EvaluateOutcome,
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
            snap.policy_decisions.push(decision.clone());
            if decision.outcome != PolicyOutcome::Allow {
                return Ok(Err(policy_blocked(decision)));
            }

            let eval = OutcomeEvaluation {
                id: OutcomeEvaluationId::new_v4(),
                project_id: project.id,
                impact_score: cmd.impact_score,
                beneficiary_summary: cmd.beneficiary_summary,
                environmental_notes: cmd.environmental_notes,
                evaluated_by: actor.actor_id,
                evaluated_at: now,
            };
            project.outcome_evaluation_id = Some(eval.id);
            project.updated_at = now;
            snap.outcome_evaluations.insert(eval.id, eval.clone());
            snap.projects.insert(project.id, project.clone());

            append_audit(
                snap,
                AuditInput {
                    event_type: "OutcomeEvaluated",
                    actor,
                    resource_type: "Project",
                    resource_id: project.id.to_string(),
                    action: "EvaluateOutcome",
                    prev_state: Some(project.state.to_string()),
                    new_state: Some(project.state.to_string()),
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: vec![format!("outcome_evaluation:{}", eval.id)],
                },
            );
            Ok(Ok(eval))
        });
        res.map_err(WorkflowError::Storage)?
    }

    /// Stage 17: Register completed public infrastructure asset in institutional memory.
    pub fn register_asset(
        &self,
        actor: &ActorContext,
        cmd: RegisterAssetCmd,
    ) -> Result<Asset, WorkflowError> {
        if cmd.asset_code.trim().is_empty() || cmd.name.trim().is_empty() {
            return Err(WorkflowError::Domain(DomainError::Validation(
                "asset_code and name must not be empty".to_string(),
            )));
        }
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);
        let res = self.repo.with_write_tx(|snap| {
            let Some(mut project) = snap.projects.get(&cmd.project_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "project {}",
                    cmd.project_id
                ))));
            };
            if project.asset_id.is_some() {
                return Ok(Err(WorkflowError::Conflict(
                    "asset already registered for project".to_string(),
                )));
            }
            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::RegisterAsset,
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
            snap.policy_decisions.push(decision.clone());
            if decision.outcome != PolicyOutcome::Allow {
                return Ok(Err(policy_blocked(decision)));
            }

            let recorded_value = project
                .settlement_id
                .and_then(|sid| snap.settlements.get(&sid))
                .map_or(project.estimated_budget, |s| s.amount);

            let asset = Asset {
                id: AssetId::new_v4(),
                project_id: project.id,
                organization_id: project.organization_id,
                asset_code: cmd.asset_code,
                name: cmd.name,
                category: project.category.clone(),
                recorded_value,
                registered_by: actor.actor_id,
                registered_at: now,
            };
            project.asset_id = Some(asset.id);
            project.updated_at = now;
            snap.assets.insert(asset.id, asset.clone());
            snap.projects.insert(project.id, project.clone());

            append_audit(
                snap,
                AuditInput {
                    event_type: "AssetRegistered",
                    actor,
                    resource_type: "Asset",
                    resource_id: asset.id.to_string(),
                    action: "RegisterAsset",
                    prev_state: Some(project.state.to_string()),
                    new_state: Some(project.state.to_string()),
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: vec![format!("asset:{}", asset.id)],
                },
            );
            Ok(Ok(asset))
        });
        res.map_err(WorkflowError::Storage)?
    }

    /// Stage 18: Record ongoing maintenance for an existing registered asset.
    pub fn record_maintenance(
        &self,
        actor: &ActorContext,
        cmd: RecordMaintenanceCmd,
    ) -> Result<MaintenanceRecord, WorkflowError> {
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);
        let res = self.repo.with_write_tx(|snap| {
            let Some(asset) = snap.assets.get(&cmd.asset_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "asset {}",
                    cmd.asset_id
                ))));
            };
            let Some(project) = snap.projects.get(&asset.project_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "project {}",
                    asset.project_id
                ))));
            };
            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::RecordMaintenance,
                resource_org_id: project.organization_id,
                project_id: Some(project.id),
                resource_state: Some(project.state),
                transaction_amount: Some(cmd.cost),
                budget_available: None,
                reserved_budget: None,
                evidence_present: true,
                verification_passed: true,
                prior_actors: project.stage_actors.clone(),
                vendor_conflicted_actors: Vec::new(),
                evidence_refs: vec![format!("asset:{}", asset.id)],
                now,
            };
            let decision = self.policy.evaluate(&ctx);
            snap.policy_decisions.push(decision.clone());
            if decision.outcome != PolicyOutcome::Allow {
                return Ok(Err(policy_blocked(decision)));
            }

            let record = MaintenanceRecord {
                id: MaintenanceRecordId::new_v4(),
                asset_id: asset.id,
                project_id: project.id,
                summary: cmd.summary,
                cost: cmd.cost,
                recorded_by: actor.actor_id,
                recorded_at: now,
            };
            snap.maintenance_records.insert(record.id, record.clone());
            append_audit(
                snap,
                AuditInput {
                    event_type: "MaintenanceRecorded",
                    actor,
                    resource_type: "Asset",
                    resource_id: asset.id.to_string(),
                    action: "RecordMaintenance",
                    prev_state: None,
                    new_state: None,
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: vec![format!("maintenance:{}", record.id)],
                },
            );
            Ok(Ok(record))
        });
        res.map_err(WorkflowError::Storage)?
    }

    /// Scoped independent auditor finding creation (never mutates transactional project records).
    pub fn record_audit_finding(
        &self,
        actor: &ActorContext,
        cmd: RecordAuditFindingCmd,
    ) -> Result<AuditFinding, WorkflowError> {
        if cmd.title.trim().is_empty() {
            return Err(WorkflowError::Domain(DomainError::Validation(
                "audit finding title must not be empty".to_string(),
            )));
        }
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);
        let res = self.repo.with_write_tx(|snap| {
            let project_state = cmd
                .project_id
                .and_then(|pid| snap.projects.get(&pid))
                .map(|p| p.state);
            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::RecordAuditFinding,
                resource_org_id: cmd.organization_id,
                project_id: cmd.project_id,
                resource_state: project_state,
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
            snap.policy_decisions.push(decision.clone());
            if decision.outcome != PolicyOutcome::Allow {
                return Ok(Err(policy_blocked(decision)));
            }

            let finding = AuditFinding {
                id: AuditFindingId::new_v4(),
                organization_id: cmd.organization_id,
                project_id: cmd.project_id,
                severity: cmd.severity,
                title: cmd.title,
                details: cmd.details,
                created_by: actor.actor_id,
                created_at: now,
            };
            snap.audit_findings.insert(finding.id, finding.clone());
            append_audit(
                snap,
                AuditInput {
                    event_type: "AuditFindingRecorded",
                    actor,
                    resource_type: "AuditFinding",
                    resource_id: finding.id.to_string(),
                    action: "RecordAuditFinding",
                    prev_state: None,
                    new_state: None,
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: vec![format!("audit_finding:{}", finding.id)],
                },
            );
            Ok(Ok(finding))
        });
        res.map_err(WorkflowError::Storage)?
    }

    /// Returns double-entry trial balance net (`0` means all debits == credits).
    pub fn trial_balance_net(&self) -> Result<i64, WorkflowError> {
        let net = self
            .repo
            .with_read(|snap| snap.ledger.trial_balance_net())
            .map_err(WorkflowError::Storage)??;
        Ok(net)
    }

    pub fn list_assets(&self) -> Result<Vec<Asset>, WorkflowError> {
        self.repo
            .with_read(|snap| snap.assets.values().cloned().collect())
            .map_err(WorkflowError::Storage)
    }

    pub fn list_community_reports(&self) -> Result<Vec<CommunityReport>, WorkflowError> {
        self.repo
            .with_read(|snap| snap.community_reports.values().cloned().collect())
            .map_err(WorkflowError::Storage)
    }

    pub fn list_audit_findings(
        &self,
        actor: &ActorContext,
        org_id: OrganizationId,
    ) -> Result<Vec<AuditFinding>, WorkflowError> {
        let _ = self.list_audit_events(actor, org_id)?;
        self.repo
            .with_read(|snap| {
                snap.audit_findings
                    .values()
                    .filter(|f| f.organization_id == org_id)
                    .cloned()
                    .collect()
            })
            .map_err(WorkflowError::Storage)
    }

    /// Pluggable collective deliberation vote (`Proposed -> UnderReview`).
    pub fn cast_governance_vote(
        &self,
        actor: &ActorContext,
        cmd: CastGovernanceVoteCmd,
    ) -> Result<(Project, Vec<GovernanceVote>), WorkflowError> {
        if cmd.rationale.trim().is_empty() {
            return Err(WorkflowError::Domain(DomainError::Validation(
                "governance vote rationale must not be empty".to_string(),
            )));
        }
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
                operation: Operation::CastGovernanceVote,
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
                        event_type: "GovernanceVoteBlocked",
                        actor,
                        resource_type: "Project",
                        resource_id: existing.id.to_string(),
                        action: "CastGovernanceVote",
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

            let votes_entry = snap.governance_votes.entry(existing.id).or_default();
            if votes_entry.iter().any(|v| v.voter_id == actor.actor_id) {
                return Ok(Err(WorkflowError::Conflict(
                    "actor has already cast a governance vote on this project".to_string(),
                )));
            }

            let vote = GovernanceVote {
                project_id: existing.id,
                voter_id: actor.actor_id,
                approve: cmd.approve,
                rationale: cmd.rationale,
                cast_at: now,
            };
            votes_entry.push(vote);
            let all_votes = votes_entry.clone();

            let mut updated = existing;
            let prev_state = updated.state;
            if updated.state == ProjectState::Proposed
                && let Err(e) = updated.transition_to(ProjectState::UnderReview, now)
            {
                return Ok(Err(WorkflowError::Domain(e)));
            }
            snap.projects.insert(updated.id, updated.clone());

            append_audit(
                snap,
                AuditInput {
                    event_type: "GovernanceVoteCast",
                    actor,
                    resource_type: "Project",
                    resource_id: updated.id.to_string(),
                    action: "CastGovernanceVote",
                    prev_state: Some(prev_state.to_string()),
                    new_state: Some(updated.state.to_string()),
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: vec![format!("votes:{}", all_votes.len())],
                },
            );

            Ok(Ok((updated, all_votes)))
        });

        res.map_err(WorkflowError::Storage)?
    }

    pub fn list_governance_votes(
        &self,
        project_id: ProjectId,
    ) -> Result<Vec<GovernanceVote>, WorkflowError> {
        self.repo
            .with_read(|snap| {
                snap.governance_votes
                    .get(&project_id)
                    .cloned()
                    .unwrap_or_default()
            })
            .map_err(WorkflowError::Storage)
    }

    /// Due-process Right to Challenge / Data Correction submission.
    pub fn submit_challenge(
        &self,
        actor: &ActorContext,
        cmd: SubmitChallengeCmd,
    ) -> Result<(Project, ChallengeCase), WorkflowError> {
        if cmd.reason.trim().is_empty() || cmd.requested_correction.trim().is_empty() {
            return Err(WorkflowError::Domain(DomainError::Validation(
                "challenge reason and requested_correction must not be empty".to_string(),
            )));
        }
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);

        let res = self.repo.with_write_tx(|snap| {
            let Some(mut project) = snap.projects.get(&cmd.project_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "project {}",
                    cmd.project_id
                ))));
            };

            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::SubmitChallenge,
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
            snap.policy_decisions.push(decision.clone());

            if decision.outcome != PolicyOutcome::Allow {
                append_audit(
                    snap,
                    AuditInput {
                        event_type: "ChallengeBlocked",
                        actor,
                        resource_type: "Project",
                        resource_id: project.id.to_string(),
                        action: "SubmitChallenge",
                        prev_state: Some(project.state.to_string()),
                        new_state: None,
                        decision: &decision,
                        correlation_id: corr,
                        causation_id: None,
                        evidence_refs: Vec::new(),
                    },
                );
                return Ok(Err(policy_blocked(decision)));
            }

            let challenge = ChallengeCase {
                id: ChallengeId::new_v4(),
                organization_id: project.organization_id,
                project_id: project.id,
                challenger_id: actor.actor_id,
                reason: cmd.reason,
                requested_correction: cmd.requested_correction,
                status: ChallengeStatus::Open,
                created_at: now,
                resolved_by: None,
                resolution_rationale: None,
                resolved_at: None,
            };
            project.challenge_ids.push(challenge.id);
            project.updated_at = now;
            snap.challenges.insert(challenge.id, challenge.clone());
            snap.projects.insert(project.id, project.clone());

            append_audit(
                snap,
                AuditInput {
                    event_type: "ChallengeSubmitted",
                    actor,
                    resource_type: "ChallengeCase",
                    resource_id: challenge.id.to_string(),
                    action: "SubmitChallenge",
                    prev_state: Some(project.state.to_string()),
                    new_state: Some(project.state.to_string()),
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: vec![format!("challenge:{}", challenge.id)],
                },
            );

            Ok(Ok((project, challenge)))
        });

        res.map_err(WorkflowError::Storage)?
    }

    /// Due-process resolution of a `ChallengeCase` (enforcing challenger != resolver SoD).
    pub fn resolve_challenge(
        &self,
        actor: &ActorContext,
        cmd: ResolveChallengeCmd,
    ) -> Result<ChallengeCase, WorkflowError> {
        if cmd.resolution_rationale.trim().is_empty() {
            return Err(WorkflowError::Domain(DomainError::Validation(
                "challenge resolution rationale must not be empty".to_string(),
            )));
        }
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);

        let res = self.repo.with_write_tx(|snap| {
            let Some(project) = snap.projects.get(&cmd.project_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "project {}",
                    cmd.project_id
                ))));
            };
            let Some(mut challenge) = snap.challenges.get(&cmd.challenge_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "challenge {}",
                    cmd.challenge_id
                ))));
            };
            if challenge.project_id != project.id {
                return Ok(Err(WorkflowError::Conflict(
                    "challenge does not belong to specified project".to_string(),
                )));
            }
            if challenge.status != ChallengeStatus::Open {
                return Ok(Err(WorkflowError::Conflict(
                    "challenge is already resolved".to_string(),
                )));
            }
            if challenge.challenger_id == actor.actor_id {
                return Ok(Err(WorkflowError::Conflict(
                    "SOD_CHALLENGER_CANNOT_RESOLVE_OWN_CHALLENGE".to_string(),
                )));
            }

            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::ResolveChallenge,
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
            snap.policy_decisions.push(decision.clone());

            if decision.outcome != PolicyOutcome::Allow {
                append_audit(
                    snap,
                    AuditInput {
                        event_type: "ChallengeResolutionBlocked",
                        actor,
                        resource_type: "ChallengeCase",
                        resource_id: challenge.id.to_string(),
                        action: "ResolveChallenge",
                        prev_state: Some(format!("{:?}", challenge.status)),
                        new_state: None,
                        decision: &decision,
                        correlation_id: corr,
                        causation_id: None,
                        evidence_refs: Vec::new(),
                    },
                );
                return Ok(Err(policy_blocked(decision)));
            }

            let prev_status = format!("{:?}", challenge.status);
            challenge.status = if cmd.uphold {
                ChallengeStatus::UpheldCorrectionApplied
            } else {
                ChallengeStatus::DismissedWithReason
            };
            challenge.resolved_by = Some(actor.actor_id);
            challenge.resolution_rationale = Some(cmd.resolution_rationale);
            challenge.resolved_at = Some(now);
            snap.challenges.insert(challenge.id, challenge.clone());

            append_audit(
                snap,
                AuditInput {
                    event_type: "ChallengeResolved",
                    actor,
                    resource_type: "ChallengeCase",
                    resource_id: challenge.id.to_string(),
                    action: "ResolveChallenge",
                    prev_state: Some(prev_status),
                    new_state: Some(format!("{:?}", challenge.status)),
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: vec![format!("challenge:{}", challenge.id)],
                },
            );

            Ok(Ok(challenge))
        });

        res.map_err(WorkflowError::Storage)?
    }

    pub fn list_challenges(
        &self,
        actor: &ActorContext,
        project_id: ProjectId,
    ) -> Result<Vec<ChallengeCase>, WorkflowError> {
        let _ = self.get_project(actor, project_id)?;
        self.repo
            .with_read(|snap| {
                snap.challenges
                    .values()
                    .filter(|c| c.project_id == project_id)
                    .cloned()
                    .collect()
            })
            .map_err(WorkflowError::Storage)
    }

    /// Environmental & sustainability impact metrics tracking.
    pub fn record_environmental_metrics(
        &self,
        actor: &ActorContext,
        cmd: RecordEnvironmentalMetricsCmd,
    ) -> Result<(Project, EnvironmentalMetrics), WorkflowError> {
        if cmd.compliance_notes.trim().is_empty() {
            return Err(WorkflowError::Domain(DomainError::Validation(
                "environmental compliance notes must not be empty".to_string(),
            )));
        }
        let now = Utc::now();
        let corr = cmd.correlation_id.unwrap_or_else(CorrelationId::new_v4);

        let res = self.repo.with_write_tx(|snap| {
            let Some(mut project) = snap.projects.get(&cmd.project_id).cloned() else {
                return Ok(Err(WorkflowError::NotFound(format!(
                    "project {}",
                    cmd.project_id
                ))));
            };

            let ctx = PolicyContext {
                actor: actor.clone(),
                operation: Operation::RecordEnvironmentalMetrics,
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
            snap.policy_decisions.push(decision.clone());

            if decision.outcome != PolicyOutcome::Allow {
                append_audit(
                    snap,
                    AuditInput {
                        event_type: "EnvironmentalMetricsBlocked",
                        actor,
                        resource_type: "Project",
                        resource_id: project.id.to_string(),
                        action: "RecordEnvironmentalMetrics",
                        prev_state: Some(project.state.to_string()),
                        new_state: None,
                        decision: &decision,
                        correlation_id: corr,
                        causation_id: None,
                        evidence_refs: Vec::new(),
                    },
                );
                return Ok(Err(policy_blocked(decision)));
            }

            let metrics = EnvironmentalMetrics {
                project_id: project.id,
                waste_managed_kg: cmd.waste_managed_kg,
                energy_saved_kwh: cmd.energy_saved_kwh,
                compliance_notes: cmd.compliance_notes,
                recorded_by: actor.actor_id,
                recorded_at: now,
            };
            project.environmental_metrics = Some(metrics.clone());
            project.updated_at = now;
            snap.projects.insert(project.id, project.clone());

            append_audit(
                snap,
                AuditInput {
                    event_type: "EnvironmentalMetricsRecorded",
                    actor,
                    resource_type: "Project",
                    resource_id: project.id.to_string(),
                    action: "RecordEnvironmentalMetrics",
                    prev_state: Some(project.state.to_string()),
                    new_state: Some(project.state.to_string()),
                    decision: &decision,
                    correlation_id: corr,
                    causation_id: None,
                    evidence_refs: Vec::new(),
                },
            );

            Ok(Ok((project, metrics)))
        });

        res.map_err(WorkflowError::Storage)?
    }

    /// Exports an HMAC-SHA256 signed external audit checkpoint (ADR-006).
    pub fn export_audit_checkpoint(
        &self,
        actor: &ActorContext,
        org_id: OrganizationId,
        secret: &[u8],
    ) -> Result<AuditCheckpoint, WorkflowError> {
        let events = self.list_audit_events(actor, org_id)?;
        verify_chain(&events)?;
        Ok(AuditCheckpoint::seal(&events, secret))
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
