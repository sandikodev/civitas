//! Double-entry financial ledger for CIVITAS (Section 6.3, Phase 4).
//! Enforces balanced debit/credit postings, exact integer IDR values,
//! immutable journal history, and explicit reversal entries.

use chrono::{DateTime, Utc};
use civitas_domain::{DomainError, Money, ProjectId};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use thiserror::Error;
use uuid::Uuid;

#[derive(Debug, Error, Clone, PartialEq, Eq)]
pub enum LedgerError {
    #[error(transparent)]
    Domain(#[from] DomainError),

    #[error("journal entry must contain at least two lines")]
    TooFewLines,

    #[error("unbalanced journal entry: debits ({debits}) != credits ({credits})")]
    UnbalancedEntry { debits: i64, credits: i64 },

    #[error("journal entry amount must be positive")]
    ZeroLineAmount,

    #[error("referenced entry {0} does not exist")]
    UnknownEntry(Uuid),

    #[error("entry {0} has already been reversed")]
    AlreadyReversed(Uuid),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AccountCode {
    /// Available budget appropriations (asset/authority pool)
    BudgetAppropriation,
    /// Encumbered / reserved funds committed to approved projects
    EncumbranceReserved,
    /// Verified vendor obligations awaiting disbursement
    AccountsPayable,
    /// Simulated treasury cash disbursed upon settlement
    TreasuryDisbursed,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum EntrySide {
    Debit,
    Credit,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct JournalLine {
    pub account: AccountCode,
    pub side: EntrySide,
    pub amount: Money,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct JournalEntry {
    pub id: Uuid,
    pub project_id: Option<ProjectId>,
    pub reference_type: String,
    pub reference_id: String,
    pub description: String,
    pub reverses_entry_id: Option<Uuid>,
    pub lines: Vec<JournalLine>,
    pub posted_at: DateTime<Utc>,
}

/// Append-only double-entry ledger ensuring balanced postings and verifiable trial balance.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct DoubleEntryLedger {
    entries: Vec<JournalEntry>,
}

impl DoubleEntryLedger {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    #[must_use]
    pub fn entries(&self) -> &[JournalEntry] {
        &self.entries
    }

    /// Posts a balanced double-entry journal transaction (`sum(debits) == sum(credits)`).
    pub fn post(
        &mut self,
        project_id: Option<ProjectId>,
        reference_type: impl Into<String>,
        reference_id: impl Into<String>,
        description: impl Into<String>,
        lines: Vec<JournalLine>,
        posted_at: DateTime<Utc>,
    ) -> Result<JournalEntry, LedgerError> {
        self.post_internal(
            project_id,
            reference_type.into(),
            reference_id.into(),
            description.into(),
            None,
            lines,
            posted_at,
        )
    }

    /// Posts an explicit reversal entry instead of deleting or mutating historical ledger lines.
    pub fn post_reversal(
        &mut self,
        target_entry_id: Uuid,
        reason: impl Into<String>,
        posted_at: DateTime<Utc>,
    ) -> Result<JournalEntry, LedgerError> {
        if self
            .entries
            .iter()
            .any(|e| e.reverses_entry_id == Some(target_entry_id))
        {
            return Err(LedgerError::AlreadyReversed(target_entry_id));
        }

        let original = self
            .entries
            .iter()
            .find(|e| e.id == target_entry_id)
            .cloned()
            .ok_or(LedgerError::UnknownEntry(target_entry_id))?;

        let flipped_lines = original
            .lines
            .iter()
            .map(|l| JournalLine {
                account: l.account,
                side: match l.side {
                    EntrySide::Debit => EntrySide::Credit,
                    EntrySide::Credit => EntrySide::Debit,
                },
                amount: l.amount,
            })
            .collect();

        self.post_internal(
            original.project_id,
            "Reversal".to_string(),
            target_entry_id.to_string(),
            format!("Reversal of {target_entry_id}: {}", reason.into()),
            Some(target_entry_id),
            flipped_lines,
            posted_at,
        )
    }

    /// Computes net `(debits - credits)` across all accounts; a valid double-entry ledger always sums to 0.
    pub fn trial_balance_net(&self) -> Result<i64, LedgerError> {
        let mut net: i64 = 0;
        for entry in &self.entries {
            for line in &entry.lines {
                let signed = match line.side {
                    EntrySide::Debit => line.amount.amount(),
                    EntrySide::Credit => -line.amount.amount(),
                };
                net = net
                    .checked_add(signed)
                    .ok_or(DomainError::ArithmeticOverflow)?;
            }
        }
        Ok(net)
    }

    /// Returns per-account `(total_debits, total_credits)` totals.
    #[must_use]
    pub fn account_totals(&self) -> HashMap<AccountCode, (i64, i64)> {
        let mut map: HashMap<AccountCode, (i64, i64)> = HashMap::new();
        for entry in &self.entries {
            for line in &entry.lines {
                let totals = map.entry(line.account).or_insert((0, 0));
                match line.side {
                    EntrySide::Debit => totals.0 += line.amount.amount(),
                    EntrySide::Credit => totals.1 += line.amount.amount(),
                }
            }
        }
        map
    }

    #[allow(clippy::too_many_arguments)]
    fn post_internal(
        &mut self,
        project_id: Option<ProjectId>,
        reference_type: String,
        reference_id: String,
        description: String,
        reverses_entry_id: Option<Uuid>,
        lines: Vec<JournalLine>,
        posted_at: DateTime<Utc>,
    ) -> Result<JournalEntry, LedgerError> {
        if lines.len() < 2 {
            return Err(LedgerError::TooFewLines);
        }

        let mut debit_total = Money::zero_idr();
        let mut credit_total = Money::zero_idr();

        for line in &lines {
            if !line.amount.is_positive() {
                return Err(LedgerError::ZeroLineAmount);
            }
            match line.side {
                EntrySide::Debit => debit_total = debit_total.checked_add(line.amount)?,
                EntrySide::Credit => credit_total = credit_total.checked_add(line.amount)?,
            }
        }

        if debit_total != credit_total {
            return Err(LedgerError::UnbalancedEntry {
                debits: debit_total.amount(),
                credits: credit_total.amount(),
            });
        }

        let entry = JournalEntry {
            id: Uuid::new_v4(),
            project_id,
            reference_type,
            reference_id,
            description,
            reverses_entry_id,
            lines,
            posted_at,
        };
        self.entries.push(entry.clone());
        Ok(entry)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_unbalanced_and_supports_reversal_preserving_zero_trial_balance() {
        let mut ledger = DoubleEntryLedger::new();
        let now = Utc::now();
        let pid = ProjectId::new_v4();

        // Unbalanced entry rejected
        let err = ledger.post(
            Some(pid),
            "BudgetReservation",
            "alloc-1",
            "Unbalanced test",
            vec![
                JournalLine {
                    account: AccountCode::BudgetAppropriation,
                    side: EntrySide::Credit,
                    amount: Money::idr(100_000_000).expect("valid"),
                },
                JournalLine {
                    account: AccountCode::EncumbranceReserved,
                    side: EntrySide::Debit,
                    amount: Money::idr(90_000_000).expect("valid"),
                },
            ],
            now,
        );
        assert!(matches!(err, Err(LedgerError::UnbalancedEntry { .. })));

        // Balanced reservation entry
        let e1 = ledger
            .post(
                Some(pid),
                "BudgetReservation",
                "alloc-1",
                "Reserve Rp250M",
                vec![
                    JournalLine {
                        account: AccountCode::BudgetAppropriation,
                        side: EntrySide::Credit,
                        amount: Money::idr(250_000_000).expect("valid"),
                    },
                    JournalLine {
                        account: AccountCode::EncumbranceReserved,
                        side: EntrySide::Debit,
                        amount: Money::idr(250_000_000).expect("valid"),
                    },
                ],
                now,
            )
            .expect("posted");
        assert_eq!(ledger.trial_balance_net().expect("trial balance"), 0);

        // Reversal flips debit/credit and keeps trial balance zero
        ledger
            .post_reversal(e1.id, "Project cancelled", now)
            .expect("reversed");
        assert_eq!(ledger.trial_balance_net().expect("trial balance"), 0);
        assert_eq!(ledger.entries().len(), 2);

        // Cannot reverse same entry twice
        assert!(matches!(
            ledger.post_reversal(e1.id, "Duplicate reversal", now),
            Err(LedgerError::AlreadyReversed(_))
        ));
    }
}
