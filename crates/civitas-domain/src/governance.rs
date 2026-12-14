use crate::{ActorId, ChallengeId, OrganizationId, ProjectId};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Pluggable collective decision mode so CIVITAS is not locked to a single governance model
/// (PROJECT_CONTEXT.md: voting, delegation, multi-sig quorum, or single statutory authority).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Default)]
#[serde(tag = "mode", rename_all = "snake_case")]
pub enum DeliberationMode {
    #[default]
    SingleAuthority,
    MultiSigQuorum {
        required_approvals: u8,
    },
    CommunityVote {
        min_yes_votes: u32,
    },
    DelegatedCouncil {
        required_council_votes: u8,
    },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct GovernanceVote {
    pub project_id: ProjectId,
    pub voter_id: ActorId,
    pub approve: bool,
    pub rationale: String,
    pub cast_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ChallengeStatus {
    Open,
    UpheldCorrectionApplied,
    DismissedWithReason,
}

/// Due-process challenge & data correction mechanism (MASTER_PROMPT.md Section 9.1).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ChallengeCase {
    pub id: ChallengeId,
    pub organization_id: OrganizationId,
    pub project_id: ProjectId,
    pub challenger_id: ActorId,
    pub reason: String,
    pub requested_correction: String,
    pub status: ChallengeStatus,
    pub created_at: DateTime<Utc>,
    pub resolved_by: Option<ActorId>,
    pub resolution_rationale: Option<String>,
    pub resolved_at: Option<DateTime<Utc>>,
}

/// Environmental & sustainability impact metrics for public-works accountability.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct EnvironmentalMetrics {
    pub project_id: ProjectId,
    pub waste_managed_kg: u64,
    pub energy_saved_kwh: u64,
    pub compliance_notes: String,
    pub recorded_by: ActorId,
    pub recorded_at: DateTime<Utc>,
}
