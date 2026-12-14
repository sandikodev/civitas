//! # CIVITAS — Programmable Governance Framework
//!
//! A modular, deterministic, policy-enforced Rust framework for building verifiable
//! civic, institutional, cooperative, or virtual-world governance workflows.
//!
//! ```rust
//! use civitas::prelude::*;
//!
//! let world = GovernanceWorld::in_memory();
//! assert_eq!(world.workflow().trial_balance_net().unwrap(), 0);
//! ```

pub use civitas_agent_runtime as agent_runtime;
pub use civitas_audit as audit;
pub use civitas_budget as budget;
pub use civitas_domain as domain;
pub use civitas_policy as policy;
pub use civitas_workflow as workflow;

use civitas_policy::PolicyEngine;
use civitas_workflow::{
    CivitasRepository, InMemoryRepository, LocalFileRepository, WorkflowService,
};
use std::path::Path;

/// Ergonomic entry point bundling workflow orchestration, policy enforcement,
/// double-entry ledger accounting, and hash-chained auditing for any host application.
#[derive(Debug, Clone)]
pub struct GovernanceWorld<R: CivitasRepository> {
    workflow: WorkflowService<R>,
}

impl GovernanceWorld<InMemoryRepository> {
    /// Creates an isolated in-memory governance world with default deterministic policies.
    #[must_use]
    pub fn in_memory() -> Self {
        Self {
            workflow: WorkflowService::new(InMemoryRepository::new(), PolicyEngine::default()),
        }
    }
}

impl GovernanceWorld<LocalFileRepository> {
    /// Opens or creates a durable file-backed governance world persisted atomically on disk.
    pub fn open_file(path: impl AsRef<Path>) -> Result<Self, String> {
        let repo = LocalFileRepository::open(path)?;
        Ok(Self {
            workflow: WorkflowService::new(repo, PolicyEngine::default()),
        })
    }
}

impl<R: CivitasRepository> GovernanceWorld<R> {
    #[must_use]
    pub fn with_repository(repo: R, policy: PolicyEngine) -> Self {
        Self {
            workflow: WorkflowService::new(repo, policy),
        }
    }

    #[must_use]
    pub const fn workflow(&self) -> &WorkflowService<R> {
        &self.workflow
    }
}

pub mod prelude {
    pub use crate::GovernanceWorld;
    pub use civitas_agent_runtime::{
        AgentExecutor, AgentRegistry, DeterministicModelProvider, ExecutionBudget, ModelPrompt,
        ModelProvider,
    };
    pub use civitas_audit::{AuditCheckpoint, AuditEvent, verify_chain};
    pub use civitas_budget::{AccountCode, DoubleEntryLedger, EntrySide, JournalLine};
    pub use civitas_domain::{
        ActorContext, ActorId, ActorType, AgentRole, Asset, AuditFinding, AuditSeverity,
        AuthorityScope, BudgetSource, BudgetSourceId, ChallengeCase, ChallengeId, ChallengeStatus,
        CommunityReport, DeliberationMode, EnvironmentalMetrics, GovernanceVote, MaintenanceRecord,
        Money, OrganizationId, OutcomeEvaluation, Permission, ProcurementMethod, Project,
        ProjectId, ProjectState, PublicProjectView, Role, Vendor, VendorId,
    };
    pub use civitas_policy::{
        Operation, PolicyContext, PolicyDecision, PolicyEngine, PolicyOutcome,
    };
    pub use civitas_workflow::{
        AuthorizeContractCmd, AuthorizePaymentCmd, CastGovernanceVoteCmd, CivitasRepository,
        CreateProposalCmd, EvaluateOutcomeCmd, InMemoryRepository, InvoiceSubmissionOutcome,
        LocalFileRepository, RecordAuditFindingCmd, RecordEnvironmentalMetricsCmd,
        RecordMaintenanceCmd, RegisterAssetCmd, ReserveBudgetCmd, ResolveChallengeCmd,
        ResolveReviewCaseCmd, ReviewProposalCmd, SelectVendorCmd, SettlePaymentCmd,
        SubmitChallengeCmd, SubmitCommunityReportCmd, SubmitDeliveryEvidenceCmd, SubmitInvoiceCmd,
        VerifyDeliveryCmd, WorkflowError, WorkflowService,
    };
}
