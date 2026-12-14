//! Core domain entities, value objects, strongly typed identifiers, and state machines
//! for the CIVITAS governance infrastructure simulator.

pub mod error;
pub mod financial;
pub mod governance;
pub mod identity;
pub mod ids;
pub mod institutional;
pub mod money;
pub mod project;
pub mod public_view;

pub use error::DomainError;
pub use financial::{
    BudgetAllocation, BudgetSource, Contract, DeliveryReceipt, Invoice, PaymentAuthorization,
    ProcurementMethod, ProcurementPackage, PurchaseOrder, ReviewCase, ReviewCaseStatus, Settlement,
    Vendor, VerificationRecord,
};
pub use governance::{
    ChallengeCase, ChallengeStatus, DeliberationMode, EnvironmentalMetrics, GovernanceVote,
};
pub use identity::{ActorContext, ActorType, AgentRole, AuthorityScope, Permission, Role};
pub use ids::{
    ActorId, AssetId, AuditEventId, AuditFindingId, BudgetAllocationId, BudgetSourceId,
    CausationId, ChallengeId, CommunityReportId, ContractId, CorrelationId, DeliveryReceiptId,
    EvidenceId, InvoiceId, MaintenanceRecordId, OrganizationId, OutcomeEvaluationId,
    PaymentAuthorizationId, PolicyDecisionId, PolicyVersionId, ProcurementId, ProjectId,
    PurchaseOrderId, ReviewCaseId, SettlementId, VendorId, VerificationId,
};
pub use institutional::{
    Asset, AuditFinding, AuditSeverity, CommunityReport, MaintenanceRecord, OutcomeEvaluation,
};
pub use money::{Currency, Money};
pub use project::{Project, ProjectState, StageActors};
pub use public_view::PublicProjectView;
