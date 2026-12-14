use chrono::{DateTime, Utc};
use civitas_domain::{
    ActorContext, ActorId, Money, OrganizationId, Permission, PolicyDecisionId, PolicyVersionId,
    ProjectId, ProjectState, StageActors,
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

/// Immutable policy version descriptor bound to every policy decision.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PolicyVersion {
    pub id: PolicyVersionId,
    pub label: String,
    pub description: String,
}

impl PolicyVersion {
    #[must_use]
    pub fn v1_default() -> Self {
        Self {
            id: PolicyVersionId::from_uuid(uuid::Uuid::from_u128(
                0x6369_7669_7461_735f_706f_6c69_6379_0001,
            )),
            label: "v1.0.0".to_string(),
            description: "Baseline deterministic public-works governance policy".to_string(),
        }
    }
}

/// Operations evaluated by the policy engine.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Operation {
    CreateProposal,
    ReviewProject,
    ReserveBudget,
    SelectVendor,
    AuthorizeContract,
    SubmitDeliveryEvidence,
    VerifyDelivery,
    SubmitInvoice,
    ResolveReviewCase,
    AuthorizePayment,
    ExecuteSettlement,
    EvaluateOutcome,
    RegisterAsset,
    RecordMaintenance,
    RecordAuditFinding,
    CastGovernanceVote,
    SubmitChallenge,
    ResolveChallenge,
    RecordEnvironmentalMetrics,
    ReadInternal,
    ReadAudit,
}

impl Operation {
    #[must_use]
    pub const fn required_permission(self) -> Permission {
        match self {
            Self::CreateProposal => Permission::ProposeProject,
            Self::ReviewProject => Permission::ReviewProject,
            Self::ReserveBudget => Permission::ReserveBudget,
            Self::SelectVendor => Permission::SelectVendor,
            Self::AuthorizeContract => Permission::AuthorizeContract,
            Self::SubmitDeliveryEvidence => Permission::SubmitDelivery,
            Self::VerifyDelivery => Permission::VerifyDelivery,
            Self::SubmitInvoice => Permission::SubmitInvoice,
            Self::ResolveReviewCase => Permission::ResolveReviewCase,
            Self::AuthorizePayment => Permission::AuthorizePayment,
            Self::ExecuteSettlement => Permission::ExecuteSettlement,
            Self::EvaluateOutcome => Permission::EvaluateOutcome,
            Self::RegisterAsset => Permission::RegisterAsset,
            Self::RecordMaintenance => Permission::RecordMaintenance,
            Self::RecordAuditFinding => Permission::RecordAuditFinding,
            Self::CastGovernanceVote => Permission::CastGovernanceVote,
            Self::SubmitChallenge => Permission::SubmitChallenge,
            Self::ResolveChallenge => Permission::ResolveChallenge,
            Self::RecordEnvironmentalMetrics => Permission::RecordEnvironmentalMetrics,
            Self::ReadInternal => Permission::ReadInternal,
            Self::ReadAudit => Permission::ReadAudit,
        }
    }

    /// Class 3 operations legally/institutionally require human authority (Section 7.1).
    #[must_use]
    pub const fn requires_human_authority(self) -> bool {
        matches!(
            self,
            Self::ReviewProject
                | Self::ReserveBudget
                | Self::SelectVendor
                | Self::AuthorizeContract
                | Self::ResolveReviewCase
                | Self::AuthorizePayment
                | Self::ExecuteSettlement
                | Self::CastGovernanceVote
                | Self::ResolveChallenge
        )
    }
}

/// Structured evaluation outcomes (Section 8.2).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum PolicyOutcome {
    Allow,
    Deny,
    RequireHumanApproval,
    RequireAdditionalEvidence,
    EscalateForReview,
}

/// Inputs required for deterministic policy evaluation (Section 8.1).
#[derive(Debug, Clone)]
pub struct PolicyContext {
    pub actor: ActorContext,
    pub operation: Operation,
    pub resource_org_id: OrganizationId,
    pub project_id: Option<ProjectId>,
    pub resource_state: Option<ProjectState>,
    pub transaction_amount: Option<Money>,
    pub budget_available: Option<Money>,
    pub reserved_budget: Option<Money>,
    pub evidence_present: bool,
    pub verification_passed: bool,
    pub prior_actors: StageActors,
    pub vendor_conflicted_actors: Vec<ActorId>,
    pub evidence_refs: Vec<String>,
    pub now: DateTime<Utc>,
}

impl PolicyContext {
    /// Produces a deterministic SHA-256 digest of the evaluation context.
    #[must_use]
    pub fn context_hash(&self) -> String {
        let mut hasher = Sha256::new();
        hasher.update(self.actor.actor_id.to_string().as_bytes());
        hasher.update(format!("{:?}", self.operation).as_bytes());
        hasher.update(self.resource_org_id.to_string().as_bytes());
        if let Some(pid) = self.project_id {
            hasher.update(pid.to_string().as_bytes());
        }
        if let Some(state) = self.resource_state {
            hasher.update(state.to_string().as_bytes());
        }
        if let Some(amt) = self.transaction_amount {
            hasher.update(amt.amount().to_le_bytes());
        }
        hasher.update([
            u8::from(self.evidence_present),
            u8::from(self.verification_passed),
        ]);
        hasher.update(self.now.to_rfc3339().as_bytes());
        hex::encode(hasher.finalize())
    }
}

/// Auditable decision record returned by `PolicyEngine`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PolicyDecision {
    pub decision_id: PolicyDecisionId,
    pub policy_version_id: PolicyVersionId,
    pub policy_version_label: String,
    pub context_hash: String,
    pub outcome: PolicyOutcome,
    pub reason_codes: Vec<String>,
    pub evidence_refs: Vec<String>,
    pub timestamp: DateTime<Utc>,
    pub actor_id: ActorId,
}
