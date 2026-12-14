use crate::{
    ActorId, AssetId, AuditFindingId, CommunityReportId, MaintenanceRecordId, Money,
    OrganizationId, OutcomeEvaluationId, ProjectId,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Sanitized community need / issue report initiating a public-works lifecycle (Stages 1–2).
/// Intentionally avoids storing citizen PII (UU PDP data minimization).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CommunityReport {
    pub id: CommunityReportId,
    pub organization_id: OrganizationId,
    pub project_id: Option<ProjectId>,
    pub category: String,
    pub summary: String,
    pub location_label: String,
    pub evidence_sha256: Option<String>,
    pub submitted_at: DateTime<Utc>,
}

/// Post-completion public and environmental impact evaluation (Stage 16).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OutcomeEvaluation {
    pub id: OutcomeEvaluationId,
    pub project_id: ProjectId,
    /// 1 (poor) to 5 (high verified public benefit).
    pub impact_score: u8,
    pub beneficiary_summary: String,
    pub environmental_notes: String,
    pub evaluated_by: ActorId,
    pub evaluated_at: DateTime<Utc>,
}

/// Registered public infrastructure asset created upon project completion (Stage 17).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Asset {
    pub id: AssetId,
    pub project_id: ProjectId,
    pub organization_id: OrganizationId,
    pub asset_code: String,
    pub name: String,
    pub category: String,
    pub recorded_value: Money,
    pub registered_by: ActorId,
    pub registered_at: DateTime<Utc>,
}

/// Institutional memory record tracking ongoing maintenance of a public asset (Stage 18).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MaintenanceRecord {
    pub id: MaintenanceRecordId,
    pub asset_id: AssetId,
    pub project_id: ProjectId,
    pub summary: String,
    pub cost: Money,
    pub recorded_by: ActorId,
    pub recorded_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AuditSeverity {
    Info,
    Warning,
    Critical,
}

/// Scoped finding created by the independent Audit Team without mutating transaction records.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AuditFinding {
    pub id: AuditFindingId,
    pub organization_id: OrganizationId,
    pub project_id: Option<ProjectId>,
    pub severity: AuditSeverity,
    pub title: String,
    pub details: String,
    pub created_by: ActorId,
    pub created_at: DateTime<Utc>,
}
