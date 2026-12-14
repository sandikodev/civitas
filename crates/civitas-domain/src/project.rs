use crate::{
    ActorId, AssetId, BudgetAllocationId, ChallengeId, CommunityReportId, ContractId,
    DeliberationMode, DeliveryReceiptId, DomainError, EnvironmentalMetrics, InvoiceId, Money,
    OrganizationId, OutcomeEvaluationId, PaymentAuthorizationId, ProcurementId, ProjectId,
    PurchaseOrderId, ReviewCaseId, SettlementId, VerificationId,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::fmt;

/// Explicit lifecycle states for a public-works project (Section 6.2 & Step 6).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ProjectState {
    Draft,
    Proposed,
    UnderReview,
    Approved,
    Funded,
    Procurement,
    Contracted,
    InProgress,
    Verification,
    InvoiceMatched,
    OnHold,
    PaymentAuthorized,
    Completed,
    Suspended,
    Cancelled,
    Disputed,
}

impl fmt::Display for ProjectState {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{self:?}")
    }
}

/// Tracks distinct actors across lifecycle stages to enforce Separation of Duties (Section 7.3).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct StageActors {
    pub proposer: Option<ActorId>,
    pub reviewer: Option<ActorId>,
    pub budget_approver: Option<ActorId>,
    pub procurement_selector: Option<ActorId>,
    pub contract_authorizer: Option<ActorId>,
    pub delivery_submitter: Option<ActorId>,
    pub verifier: Option<ActorId>,
    pub payment_approver: Option<ActorId>,
}

/// Core Project aggregate root.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Project {
    pub id: ProjectId,
    pub organization_id: OrganizationId,
    pub title: String,
    pub category: String,
    pub description: String,
    pub estimated_budget: Money,
    pub state: ProjectState,
    pub version: u64,
    pub created_by: ActorId,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub stage_actors: StageActors,
    pub budget_allocation_id: Option<BudgetAllocationId>,
    pub procurement_id: Option<ProcurementId>,
    pub contract_id: Option<ContractId>,
    pub purchase_order_id: Option<PurchaseOrderId>,
    pub delivery_receipt_id: Option<DeliveryReceiptId>,
    pub verification_id: Option<VerificationId>,
    pub invoice_id: Option<InvoiceId>,
    pub payment_authorization_id: Option<PaymentAuthorizationId>,
    pub settlement_id: Option<SettlementId>,
    pub active_review_case_id: Option<ReviewCaseId>,
    #[serde(default)]
    pub community_report_id: Option<CommunityReportId>,
    #[serde(default)]
    pub outcome_evaluation_id: Option<OutcomeEvaluationId>,
    #[serde(default)]
    pub asset_id: Option<AssetId>,
    #[serde(default)]
    pub deliberation_mode: DeliberationMode,
    #[serde(default)]
    pub challenge_ids: Vec<ChallengeId>,
    #[serde(default)]
    pub environmental_metrics: Option<EnvironmentalMetrics>,
}

impl Project {
    /// Creates a new project in `Proposed` state after validating required fields.
    pub fn new_proposal(
        organization_id: OrganizationId,
        title: String,
        category: String,
        description: String,
        estimated_budget: Money,
        created_by: ActorId,
        now: DateTime<Utc>,
    ) -> Result<Self, DomainError> {
        if title.trim().is_empty() {
            return Err(DomainError::Validation(
                "project title must not be empty".to_string(),
            ));
        }
        if category.trim().is_empty() {
            return Err(DomainError::Validation(
                "project category must not be empty".to_string(),
            ));
        }
        if !estimated_budget.is_positive() {
            return Err(DomainError::Validation(
                "estimated budget must be positive".to_string(),
            ));
        }

        Ok(Self {
            id: ProjectId::new_v4(),
            organization_id,
            title,
            category,
            description,
            estimated_budget,
            state: ProjectState::Proposed,
            version: 1,
            created_by,
            created_at: now,
            updated_at: now,
            stage_actors: StageActors {
                proposer: Some(created_by),
                ..StageActors::default()
            },
            budget_allocation_id: None,
            procurement_id: None,
            contract_id: None,
            purchase_order_id: None,
            delivery_receipt_id: None,
            verification_id: None,
            invoice_id: None,
            payment_authorization_id: None,
            settlement_id: None,
            active_review_case_id: None,
            community_report_id: None,
            outcome_evaluation_id: None,
            asset_id: None,
            deliberation_mode: DeliberationMode::SingleAuthority,
            challenge_ids: Vec::new(),
            environmental_metrics: None,
        })
    }

    /// Checks whether transitioning from `self.state` to `next` is permitted by the state machine.
    #[must_use]
    pub fn can_transition_to(&self, next: ProjectState) -> bool {
        use ProjectState::{
            Approved, Cancelled, Completed, Contracted, Disputed, Draft, Funded, InProgress,
            InvoiceMatched, OnHold, PaymentAuthorized, Procurement, Proposed, Suspended,
            UnderReview, Verification,
        };

        matches!(
            (self.state, next),
            (Draft, Proposed)
                | (Proposed, UnderReview | Approved | OnHold | Cancelled)
                | (UnderReview, Approved | OnHold | Cancelled)
                | (Approved, Funded | Cancelled)
                | (Funded, Procurement | Cancelled)
                | (Procurement, Contracted | OnHold | Cancelled)
                | (Contracted, InProgress | Suspended | Cancelled)
                | (InProgress, Verification | Suspended | OnHold)
                | (Verification, InvoiceMatched | OnHold | Disputed)
                | (
                    OnHold,
                    InProgress | Verification | InvoiceMatched | Disputed | Cancelled
                )
                | (InvoiceMatched, PaymentAuthorized | OnHold | Disputed)
                | (PaymentAuthorized, Completed | Suspended | Disputed)
        )
    }

    /// Performs a validated state transition and bumps optimistic version.
    pub fn transition_to(
        &mut self,
        next: ProjectState,
        now: DateTime<Utc>,
    ) -> Result<ProjectState, DomainError> {
        if !self.can_transition_to(next) {
            return Err(DomainError::InvalidStateTransition {
                from: self.state.to_string(),
                to: next.to_string(),
            });
        }
        let prev = self.state;
        self.state = next;
        self.version = self.version.saturating_add(1);
        self.updated_at = now;
        Ok(prev)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn valid_and_invalid_state_transitions() {
        let now = Utc::now();
        let mut proj = Project::new_proposal(
            OrganizationId::new_v4(),
            "Drainage repair".to_string(),
            "Drainage".to_string(),
            "Repair primary culvert".to_string(),
            Money::idr(250_000_000).expect("valid"),
            ActorId::new_v4(),
            now,
        )
        .expect("proposal");

        // Cannot jump straight from Proposed to PaymentAuthorized
        assert!(
            proj.transition_to(ProjectState::PaymentAuthorized, now)
                .is_err()
        );

        // Valid transition Proposed -> Approved
        let prev = proj
            .transition_to(ProjectState::Approved, now)
            .expect("approved");
        assert_eq!(prev, ProjectState::Proposed);
        assert_eq!(proj.state, ProjectState::Approved);
        assert_eq!(proj.version, 2);
    }
}
