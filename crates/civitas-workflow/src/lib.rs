//! Vertical-slice workflow orchestration, three-way matching, idempotency,
//! and repository adapters for CIVITAS.

pub mod service;
pub mod store;

pub use service::{
    AuthorizeContractCmd, AuthorizePaymentCmd, CastGovernanceVoteCmd, CreateProposalCmd,
    EvaluateOutcomeCmd, InvoiceSubmissionOutcome, RecordAuditFindingCmd,
    RecordEnvironmentalMetricsCmd, RecordMaintenanceCmd, RegisterAssetCmd, ReserveBudgetCmd,
    ResolveChallengeCmd, ResolveReviewCaseCmd, ReviewProposalCmd, SelectVendorCmd,
    SettlePaymentCmd, SubmitChallengeCmd, SubmitCommunityReportCmd, SubmitDeliveryEvidenceCmd,
    SubmitInvoiceCmd, VerifyDeliveryCmd, WorkflowError, WorkflowService,
};
pub use store::{CivitasRepository, InMemoryRepository, LocalFileRepository, StateSnapshot};
