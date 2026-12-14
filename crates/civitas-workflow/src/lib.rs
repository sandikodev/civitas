//! Vertical-slice workflow orchestration, three-way matching, idempotency,
//! and repository adapters for CIVITAS.

pub mod service;
pub mod store;

pub use service::{
    AuthorizeContractCmd, AuthorizePaymentCmd, CreateProposalCmd, InvoiceSubmissionOutcome,
    ReserveBudgetCmd, ResolveReviewCaseCmd, ReviewProposalCmd, SelectVendorCmd, SettlePaymentCmd,
    SubmitDeliveryEvidenceCmd, SubmitInvoiceCmd, VerifyDeliveryCmd, WorkflowError, WorkflowService,
};
pub use store::{CivitasRepository, InMemoryRepository, LocalFileRepository, StateSnapshot};
