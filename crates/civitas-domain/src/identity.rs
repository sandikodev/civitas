use crate::{ActorId, Money, OrganizationId, ProjectId};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Distinguishes sovereign human officials from non-sovereign operational AI agents.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ActorType {
    Human,
    Agent,
}

/// Narrowly scoped AI worker roles (Section 7.2).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AgentRole {
    Planning,
    Budget,
    Procurement,
    Verification,
    Audit,
}

/// Institutional roles modeled in the Public Works Simulator.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Role {
    Proposer,
    BudgetAuthority,
    ProcurementOfficer,
    ContractingOfficer,
    DeliverySubmitter,
    IndependentVerifier,
    TreasuryApprover,
    Auditor,
    Agent(AgentRole),
}

/// Fine-grained server-side permissions.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Permission {
    ProposeProject,
    ReviewProject,
    ReserveBudget,
    SelectVendor,
    AuthorizeContract,
    SubmitDelivery,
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
    ReadPublic,
}

/// Explicit authority bounds enforced by the deterministic policy engine.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AuthorityScope {
    pub organization_id: OrganizationId,
    pub max_transaction_amount: Option<Money>,
    pub allowed_projects: Option<Vec<ProjectId>>,
}

/// Authenticated actor context supplied by server-side auth middleware/extraction.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ActorContext {
    pub actor_id: ActorId,
    pub actor_type: ActorType,
    pub organization_id: OrganizationId,
    pub role: Role,
    pub permissions: Vec<Permission>,
    pub scope: AuthorityScope,
    pub expires_at: Option<DateTime<Utc>>,
    pub revoked: bool,
}

impl ActorContext {
    /// Returns true if the credential is neither revoked nor expired at `now`.
    #[must_use]
    pub fn is_active_at(&self, now: DateTime<Utc>) -> bool {
        if self.revoked {
            return false;
        }
        match self.expires_at {
            Some(exp) => exp > now,
            None => true,
        }
    }

    #[must_use]
    pub fn has_permission(&self, permission: Permission) -> bool {
        self.permissions.contains(&permission)
    }

    /// Returns default baseline permissions for a given human or agent role in simulation.
    #[must_use]
    pub fn default_permissions_for_role(role: Role) -> Vec<Permission> {
        match role {
            Role::Proposer => vec![
                Permission::ProposeProject,
                Permission::CastGovernanceVote,
                Permission::SubmitChallenge,
                Permission::ReadInternal,
            ],
            Role::BudgetAuthority => vec![
                Permission::ReviewProject,
                Permission::ReserveBudget,
                Permission::CastGovernanceVote,
                Permission::SubmitChallenge,
                Permission::ResolveChallenge,
                Permission::ReadInternal,
            ],
            Role::ProcurementOfficer => vec![
                Permission::SelectVendor,
                Permission::CastGovernanceVote,
                Permission::SubmitChallenge,
                Permission::ReadInternal,
            ],
            Role::ContractingOfficer => vec![
                Permission::AuthorizeContract,
                Permission::ResolveReviewCase,
                Permission::RegisterAsset,
                Permission::RecordMaintenance,
                Permission::CastGovernanceVote,
                Permission::SubmitChallenge,
                Permission::ResolveChallenge,
                Permission::RecordEnvironmentalMetrics,
                Permission::ReadInternal,
            ],
            Role::DeliverySubmitter => vec![
                Permission::SubmitDelivery,
                Permission::SubmitInvoice,
                Permission::SubmitChallenge,
                Permission::ReadInternal,
            ],
            Role::IndependentVerifier => vec![
                Permission::VerifyDelivery,
                Permission::EvaluateOutcome,
                Permission::RecordEnvironmentalMetrics,
                Permission::CastGovernanceVote,
                Permission::SubmitChallenge,
                Permission::ReadInternal,
            ],
            Role::TreasuryApprover => vec![
                Permission::ResolveReviewCase,
                Permission::AuthorizePayment,
                Permission::ExecuteSettlement,
                Permission::CastGovernanceVote,
                Permission::SubmitChallenge,
                Permission::ResolveChallenge,
                Permission::ReadInternal,
            ],
            Role::Auditor => vec![
                Permission::ReadInternal,
                Permission::ReadAudit,
                Permission::RecordAuditFinding,
                Permission::SubmitChallenge,
                Permission::ResolveChallenge,
                Permission::RecordEnvironmentalMetrics,
            ],
            Role::Agent(AgentRole::Planning) => {
                vec![Permission::ProposeProject, Permission::ReadInternal]
            }
            Role::Agent(AgentRole::Budget) => vec![Permission::ReadInternal],
            Role::Agent(AgentRole::Procurement) => vec![Permission::ReadInternal],
            Role::Agent(AgentRole::Verification) => vec![Permission::ReadInternal],
            Role::Agent(AgentRole::Audit) => {
                vec![Permission::ReadInternal, Permission::ReadAudit]
            }
        }
    }
}
