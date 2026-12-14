use civitas_audit::AuditEvent;
use civitas_budget::DoubleEntryLedger;
use civitas_domain::{
    Asset, AssetId, AuditFinding, AuditFindingId, BudgetAllocation, BudgetAllocationId,
    BudgetSource, BudgetSourceId, ChallengeCase, ChallengeId, CommunityReport, CommunityReportId,
    Contract, ContractId, DeliveryReceipt, DeliveryReceiptId, GovernanceVote, Invoice, InvoiceId,
    MaintenanceRecord, MaintenanceRecordId, OutcomeEvaluation, OutcomeEvaluationId,
    PaymentAuthorization, PaymentAuthorizationId, ProcurementId, ProcurementPackage, Project,
    ProjectId, PurchaseOrder, PurchaseOrderId, ReviewCase, ReviewCaseId, Settlement, SettlementId,
    Vendor, VendorId, VerificationId, VerificationRecord,
};
use civitas_policy::PolicyDecision;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, RwLock};

/// Complete persisted state snapshot for the simulator.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct StateSnapshot {
    pub budget_sources: HashMap<BudgetSourceId, BudgetSource>,
    pub vendors: HashMap<VendorId, Vendor>,
    pub projects: HashMap<ProjectId, Project>,
    pub allocations: HashMap<BudgetAllocationId, BudgetAllocation>,
    pub procurements: HashMap<ProcurementId, ProcurementPackage>,
    pub contracts: HashMap<ContractId, Contract>,
    pub purchase_orders: HashMap<PurchaseOrderId, PurchaseOrder>,
    pub delivery_receipts: HashMap<DeliveryReceiptId, DeliveryReceipt>,
    pub verifications: HashMap<VerificationId, VerificationRecord>,
    pub invoices: HashMap<InvoiceId, Invoice>,
    pub review_cases: HashMap<ReviewCaseId, ReviewCase>,
    pub payment_authorizations: HashMap<PaymentAuthorizationId, PaymentAuthorization>,
    pub settlements: HashMap<SettlementId, Settlement>,
    #[serde(default)]
    pub community_reports: HashMap<CommunityReportId, CommunityReport>,
    #[serde(default)]
    pub outcome_evaluations: HashMap<OutcomeEvaluationId, OutcomeEvaluation>,
    #[serde(default)]
    pub assets: HashMap<AssetId, Asset>,
    #[serde(default)]
    pub maintenance_records: HashMap<MaintenanceRecordId, MaintenanceRecord>,
    #[serde(default)]
    pub audit_findings: HashMap<AuditFindingId, AuditFinding>,
    #[serde(default)]
    pub governance_votes: HashMap<ProjectId, Vec<GovernanceVote>>,
    #[serde(default)]
    pub challenges: HashMap<ChallengeId, ChallengeCase>,
    #[serde(default)]
    pub ledger: DoubleEntryLedger,
    pub policy_decisions: Vec<PolicyDecision>,
    pub audit_events: Vec<AuditEvent>,
}

/// Persistence port separating workflow logic from storage backend (ADR-002).
pub trait CivitasRepository: Send + Sync {
    fn with_read<T>(&self, f: impl FnOnce(&StateSnapshot) -> T) -> Result<T, String>;
    fn with_write_tx<T>(
        &self,
        f: impl FnOnce(&mut StateSnapshot) -> Result<T, String>,
    ) -> Result<T, String>;
}

/// Thread-safe in-memory repository for fast unit/integration testing.
#[derive(Debug, Clone, Default)]
pub struct InMemoryRepository {
    inner: Arc<RwLock<StateSnapshot>>,
}

impl InMemoryRepository {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }
}

impl CivitasRepository for InMemoryRepository {
    fn with_read<T>(&self, f: impl FnOnce(&StateSnapshot) -> T) -> Result<T, String> {
        let guard = self
            .inner
            .read()
            .map_err(|_| "repository read lock poisoned".to_string())?;
        Ok(f(&guard))
    }

    fn with_write_tx<T>(
        &self,
        f: impl FnOnce(&mut StateSnapshot) -> Result<T, String>,
    ) -> Result<T, String> {
        let mut guard = self
            .inner
            .write()
            .map_err(|_| "repository write lock poisoned".to_string())?;
        let mut draft = guard.clone();
        let result = f(&mut draft)?;
        *guard = draft;
        Ok(result)
    }
}

/// Durable transactional file-backed repository for sandboxed execution without PostgreSQL.
/// Persists snapshots atomically via temp-file write + rename.
#[derive(Debug, Clone)]
pub struct LocalFileRepository {
    path: PathBuf,
    inner: Arc<RwLock<StateSnapshot>>,
}

impl LocalFileRepository {
    /// Opens or initializes a durable JSON snapshot file at `path`.
    pub fn open(path: impl AsRef<Path>) -> Result<Self, String> {
        let path = path.as_ref().to_path_buf();
        if let Some(parent) = path.parent()
            && !parent.as_os_str().is_empty()
        {
            fs::create_dir_all(parent)
                .map_err(|e| format!("failed to create data directory: {e}"))?;
        }

        let snapshot = if path.exists() {
            let bytes =
                fs::read(&path).map_err(|e| format!("failed to read repository file: {e}"))?;
            if bytes.is_empty() {
                StateSnapshot::default()
            } else {
                serde_json::from_slice(&bytes)
                    .map_err(|e| format!("failed to parse repository file: {e}"))?
            }
        } else {
            StateSnapshot::default()
        };

        Ok(Self {
            path,
            inner: Arc::new(RwLock::new(snapshot)),
        })
    }

    fn persist_atomic(&self, snapshot: &StateSnapshot) -> Result<(), String> {
        let tmp_path = self.path.with_extension("json.tmp");
        let json = serde_json::to_vec_pretty(snapshot)
            .map_err(|e| format!("failed to serialize snapshot: {e}"))?;
        fs::write(&tmp_path, json).map_err(|e| format!("failed to write temp snapshot: {e}"))?;
        fs::rename(&tmp_path, &self.path)
            .map_err(|e| format!("failed to atomically replace snapshot: {e}"))?;
        Ok(())
    }
}

impl CivitasRepository for LocalFileRepository {
    fn with_read<T>(&self, f: impl FnOnce(&StateSnapshot) -> T) -> Result<T, String> {
        let guard = self
            .inner
            .read()
            .map_err(|_| "repository read lock poisoned".to_string())?;
        Ok(f(&guard))
    }

    fn with_write_tx<T>(
        &self,
        f: impl FnOnce(&mut StateSnapshot) -> Result<T, String>,
    ) -> Result<T, String> {
        let mut guard = self
            .inner
            .write()
            .map_err(|_| "repository write lock poisoned".to_string())?;
        let mut draft = guard.clone();
        let result = f(&mut draft)?;
        self.persist_atomic(&draft)?;
        *guard = draft;
        Ok(result)
    }
}
