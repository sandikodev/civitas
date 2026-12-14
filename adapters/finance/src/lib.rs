//! Finance & Treasury compatibility bridge for CIVITAS.
//!
//! Formats deterministic settlement envelopes compatible with SIPD/SAKTI accounting codes
//! and Bank Indonesia Proyek Garuda architectural compatibility notes without holding real
//! sovereign treasury keys or issuing any token/CBDC.

#![forbid(unsafe_code)]

use civitas_domain::{Money, ProjectId, Settlement, SettlementId};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TreasuryRailProfile {
    /// Simulated internal municipal ledger voucher (SIPD-style encoding).
    SimulatedMunicipalSipd,
    /// Simulated national ministry accounting voucher (SAKTI-style encoding).
    SimulatedNationalSakti,
    /// Simulated wholesale CBDC rail compatibility envelope (Proyek Garuda conceptual stub).
    SimulatedDigitalRupiahRail,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SettlementVoucherEnvelope {
    pub rail_profile: TreasuryRailProfile,
    pub settlement_id: SettlementId,
    pub project_id: ProjectId,
    pub amount: Money,
    pub account_classification: String,
    pub idempotency_key: String,
    pub non_authoritative_disclaimer: String,
}

#[must_use]
pub fn format_settlement_voucher(
    settlement: &Settlement,
    rail_profile: TreasuryRailProfile,
    account_classification: impl Into<String>,
) -> SettlementVoucherEnvelope {
    SettlementVoucherEnvelope {
        rail_profile,
        settlement_id: settlement.id,
        project_id: settlement.project_id,
        amount: settlement.amount,
        account_classification: account_classification.into(),
        idempotency_key: settlement.idempotency_key.clone(),
        non_authoritative_disclaimer:
            "SIMULATION ONLY — Not an official government SP2D, SAKTI, or Bank Indonesia Digital Rupiah instrument"
                .to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;
    use civitas_domain::{ActorId, BudgetSourceId, InvoiceId, PaymentAuthorizationId};

    #[test]
    fn preserves_exact_i64_money_without_float_conversion() {
        let stl = Settlement {
            id: SettlementId::new_v4(),
            project_id: ProjectId::new_v4(),
            payment_authorization_id: PaymentAuthorizationId::new_v4(),
            invoice_id: InvoiceId::new_v4(),
            budget_source_id: BudgetSourceId::new_v4(),
            amount: Money::idr(125_000_000).expect("valid"),
            idempotency_key: "voucher-001".to_string(),
            settled_by: ActorId::new_v4(),
            settled_at: Utc::now(),
        };
        let env = format_settlement_voucher(
            &stl,
            TreasuryRailProfile::SimulatedDigitalRupiahRail,
            "523111-Belanja-Modal-Infrastruktur",
        );
        assert_eq!(env.amount.amount(), 125_000_000);
        assert!(env.non_authoritative_disclaimer.contains("SIMULATION ONLY"));
    }
}
