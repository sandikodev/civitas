use crate::{
    ActorId, BudgetAllocationId, BudgetSourceId, ContractId, DeliveryReceiptId, DomainError,
    InvoiceId, Money, OrganizationId, PaymentAuthorizationId, PolicyDecisionId, PolicyVersionId,
    ProcurementId, ProjectId, PurchaseOrderId, ReviewCaseId, SettlementId, VendorId,
    VerificationId,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Synthetic public budget funding pool.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BudgetSource {
    pub id: BudgetSourceId,
    pub organization_id: OrganizationId,
    pub code: String,
    pub name: String,
    pub fiscal_year: i32,
    pub ceiling: Money,
    pub reserved: Money,
    pub disbursed: Money,
}

impl BudgetSource {
    /// Returns remaining unreserved and undisbursed capacity.
    pub fn available(&self) -> Result<Money, DomainError> {
        let used = self.reserved.checked_add(self.disbursed)?;
        self.ceiling.checked_sub(used)
    }

    /// Reserves funds for an approved project while enforcing budget ceiling.
    pub fn reserve(&mut self, amount: Money) -> Result<(), DomainError> {
        if !amount.is_positive() {
            return Err(DomainError::Validation(
                "reservation amount must be positive".to_string(),
            ));
        }
        let avail = self.available()?;
        if amount > avail {
            return Err(DomainError::InsufficientBudget {
                available: avail.amount(),
                requested: amount.amount(),
            });
        }
        self.reserved = self.reserved.checked_add(amount)?;
        Ok(())
    }

    /// Converts reserved funds into disbursed funds upon settlement.
    pub fn settle_reserved(&mut self, amount: Money) -> Result<(), DomainError> {
        if amount > self.reserved {
            return Err(DomainError::InsufficientBudget {
                available: self.reserved.amount(),
                requested: amount.amount(),
            });
        }
        self.reserved = self.reserved.checked_sub(amount)?;
        self.disbursed = self.disbursed.checked_add(amount)?;
        Ok(())
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BudgetAllocation {
    pub id: BudgetAllocationId,
    pub project_id: ProjectId,
    pub budget_source_id: BudgetSourceId,
    pub reserved_amount: Money,
    pub authorized_by: ActorId,
    pub authorized_at: DateTime<Utc>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Vendor {
    pub id: VendorId,
    pub registration_code: String,
    pub name: String,
    pub active: bool,
    /// Actors with declared conflict of interest with this vendor.
    pub conflicted_actors: Vec<ActorId>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ProcurementMethod {
    EPurchasing,
    MiniCompetition,
    Tender,
    DirectProcurement,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ProcurementPackage {
    pub id: ProcurementId,
    pub project_id: ProjectId,
    pub selected_vendor_id: VendorId,
    pub method: ProcurementMethod,
    pub quoted_amount: Money,
    pub selected_by: ActorId,
    pub selected_at: DateTime<Utc>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Contract {
    pub id: ContractId,
    pub project_id: ProjectId,
    pub procurement_id: ProcurementId,
    pub vendor_id: VendorId,
    pub agreed_amount: Money,
    pub ordered_quantity: u64,
    pub authorized_by: ActorId,
    pub authorized_at: DateTime<Utc>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PurchaseOrder {
    pub id: PurchaseOrderId,
    pub contract_id: ContractId,
    pub project_id: ProjectId,
    pub ordered_quantity: u64,
    pub agreed_amount: Money,
    pub issued_at: DateTime<Utc>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DeliveryReceipt {
    pub id: DeliveryReceiptId,
    pub project_id: ProjectId,
    pub contract_id: ContractId,
    pub purchase_order_id: PurchaseOrderId,
    pub delivered_quantity: u64,
    pub evidence_sha256: String,
    pub submitted_by: ActorId,
    pub submitted_at: DateTime<Utc>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VerificationRecord {
    pub id: VerificationId,
    pub project_id: ProjectId,
    pub delivery_receipt_id: DeliveryReceiptId,
    pub accepted_quantity: u64,
    pub passed: bool,
    pub notes: String,
    pub verified_by: ActorId,
    pub verified_at: DateTime<Utc>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Invoice {
    pub id: InvoiceId,
    pub project_id: ProjectId,
    pub contract_id: ContractId,
    pub purchase_order_id: PurchaseOrderId,
    pub delivery_receipt_id: DeliveryReceiptId,
    pub vendor_id: VendorId,
    pub external_invoice_number: String,
    pub invoiced_quantity: u64,
    pub invoiced_amount: Money,
    pub submitted_by: ActorId,
    pub submitted_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ReviewCaseStatus {
    Open,
    ResolvedApproved,
    EscalatedDispute,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ReviewCase {
    pub id: ReviewCaseId,
    pub project_id: ProjectId,
    pub status: ReviewCaseStatus,
    pub reason_codes: Vec<String>,
    pub discrepancy_summary: String,
    pub created_at: DateTime<Utc>,
    pub resolved_by: Option<ActorId>,
    pub resolved_at: Option<DateTime<Utc>>,
    pub resolution_note: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PaymentAuthorization {
    pub id: PaymentAuthorizationId,
    pub project_id: ProjectId,
    pub invoice_id: InvoiceId,
    pub authorized_amount: Money,
    pub policy_decision_id: PolicyDecisionId,
    pub policy_version: PolicyVersionId,
    pub authorized_by: ActorId,
    pub rationale: String,
    pub authorized_at: DateTime<Utc>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Settlement {
    pub id: SettlementId,
    pub project_id: ProjectId,
    pub payment_authorization_id: PaymentAuthorizationId,
    pub invoice_id: InvoiceId,
    pub budget_source_id: BudgetSourceId,
    pub amount: Money,
    pub idempotency_key: String,
    pub settled_by: ActorId,
    pub settled_at: DateTime<Utc>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn budget_source_prevents_over_budget_reservation() {
        let mut src = BudgetSource {
            id: BudgetSourceId::new_v4(),
            organization_id: OrganizationId::new_v4(),
            code: "APBD-2026".to_string(),
            name: "Infrastructure Fund".to_string(),
            fiscal_year: 2026,
            ceiling: Money::idr(300_000_000).expect("valid"),
            reserved: Money::zero_idr(),
            disbursed: Money::zero_idr(),
        };

        src.reserve(Money::idr(250_000_000).expect("valid"))
            .expect("within ceiling");
        let over = src.reserve(Money::idr(100_000_000).expect("valid"));
        assert!(matches!(over, Err(DomainError::InsufficientBudget { .. })));

        src.settle_reserved(Money::idr(250_000_000).expect("valid"))
            .expect("settle reserved");
        assert_eq!(src.available().expect("avail").amount(), 50_000_000);
    }
}
