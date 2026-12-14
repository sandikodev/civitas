//! Vertical-slice workflow orchestration, three-way matching, idempotency,
//! and repository adapters for CIVITAS.

pub mod service;
pub mod store;

pub use service::{
    AuthorizeContractCmd, AuthorizePaymentCmd, CreateProposalCmd, EvaluateOutcomeCmd,
    InvoiceSubmissionOutcome, RecordAuditFindingCmd, RecordMaintenanceCmd, RegisterAssetCmd,
    ReserveBudgetCmd, ResolveReviewCaseCmd, ReviewProposalCmd, SelectVendorCmd, SettlePaymentCmd,
    SubmitCommunityReportCmd, SubmitDeliveryEvidenceCmd, SubmitInvoiceCmd, VerifyDeliveryCmd,
    WorkflowError, WorkflowService,
};
pub use store::{CivitasRepository, InMemoryRepository, LocalFileRepository, StateSnapshot};
