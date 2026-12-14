//! Structured hash-chained audit events for CIVITAS.
//! Note (ADR-006): Internal hash chaining detects mid-chain tampering or accidental corruption,
//! but does not protect against an administrator rewriting the entire underlying database.

use chrono::{DateTime, Utc};
use civitas_domain::{
    ActorId, ActorType, AuditEventId, CausationId, CorrelationId, PolicyDecisionId,
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use thiserror::Error;

pub const GENESIS_HASH: &str = "GENESIS";

#[derive(Debug, Error, Clone, PartialEq, Eq)]
pub enum AuditIntegrityError {
    #[error("sequence gap at index {expected}, got {actual}")]
    SequenceGap { expected: u64, actual: u64 },

    #[error("prev_hash mismatch at seq {seq_no}: expected {expected}, got {actual}")]
    PreviousHashMismatch {
        seq_no: u64,
        expected: String,
        actual: String,
    },

    #[error("event_hash mismatch at seq {seq_no}: expected {expected}, got {actual}")]
    EventHashMismatch {
        seq_no: u64,
        expected: String,
        actual: String,
    },
}

/// Structured audit event matching Section 11.1 fields.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AuditEvent {
    pub event_id: AuditEventId,
    pub seq_no: u64,
    pub event_type: String,
    pub actor_id: ActorId,
    pub actor_type: ActorType,
    pub resource_type: String,
    pub resource_id: String,
    pub action: String,
    pub prev_state: Option<String>,
    pub new_state: Option<String>,
    pub policy_version: String,
    pub policy_decision_id: Option<PolicyDecisionId>,
    pub correlation_id: CorrelationId,
    pub causation_id: Option<CausationId>,
    pub timestamp: DateTime<Utc>,
    pub evidence_refs: Vec<String>,
    pub outcome: String,
    pub reason_codes: Vec<String>,
    pub prev_hash: String,
    pub event_hash: String,
}

/// Input parameters for constructing a hash-chained `AuditEvent`.
#[derive(Debug, Clone)]
pub struct NewAuditEvent {
    pub event_type: String,
    pub actor_id: ActorId,
    pub actor_type: ActorType,
    pub resource_type: String,
    pub resource_id: String,
    pub action: String,
    pub prev_state: Option<String>,
    pub new_state: Option<String>,
    pub policy_version: String,
    pub policy_decision_id: Option<PolicyDecisionId>,
    pub correlation_id: CorrelationId,
    pub causation_id: Option<CausationId>,
    pub timestamp: DateTime<Utc>,
    pub evidence_refs: Vec<String>,
    pub outcome: String,
    pub reason_codes: Vec<String>,
}

impl AuditEvent {
    /// Builds and hashes an `AuditEvent` linked to `prev_hash`.
    #[must_use]
    pub fn seal(seq_no: u64, prev_hash: impl Into<String>, input: NewAuditEvent) -> Self {
        let prev_hash = prev_hash.into();
        let mut event = Self {
            event_id: AuditEventId::new_v4(),
            seq_no,
            event_type: input.event_type,
            actor_id: input.actor_id,
            actor_type: input.actor_type,
            resource_type: input.resource_type,
            resource_id: input.resource_id,
            action: input.action,
            prev_state: input.prev_state,
            new_state: input.new_state,
            policy_version: input.policy_version,
            policy_decision_id: input.policy_decision_id,
            correlation_id: input.correlation_id,
            causation_id: input.causation_id,
            timestamp: input.timestamp,
            evidence_refs: input.evidence_refs,
            outcome: input.outcome,
            reason_codes: input.reason_codes,
            prev_hash,
            event_hash: String::new(),
        };
        event.event_hash = event.compute_hash();
        event
    }

    /// Computes canonical SHA-256 digest over event contents and `prev_hash`.
    #[must_use]
    pub fn compute_hash(&self) -> String {
        let mut hasher = Sha256::new();
        hasher.update(self.seq_no.to_le_bytes());
        hasher.update(self.event_id.to_string().as_bytes());
        hasher.update(self.event_type.as_bytes());
        hasher.update(self.actor_id.to_string().as_bytes());
        hasher.update(format!("{:?}", self.actor_type).as_bytes());
        hasher.update(self.resource_type.as_bytes());
        hasher.update(self.resource_id.as_bytes());
        hasher.update(self.action.as_bytes());
        hasher.update(self.prev_state.as_deref().unwrap_or("").as_bytes());
        hasher.update(self.new_state.as_deref().unwrap_or("").as_bytes());
        hasher.update(self.policy_version.as_bytes());
        if let Some(pid) = self.policy_decision_id {
            hasher.update(pid.to_string().as_bytes());
        }
        hasher.update(self.correlation_id.to_string().as_bytes());
        if let Some(cid) = self.causation_id {
            hasher.update(cid.to_string().as_bytes());
        }
        hasher.update(self.timestamp.to_rfc3339().as_bytes());
        for ev in &self.evidence_refs {
            hasher.update(ev.as_bytes());
        }
        hasher.update(self.outcome.as_bytes());
        for rc in &self.reason_codes {
            hasher.update(rc.as_bytes());
        }
        hasher.update(self.prev_hash.as_bytes());
        hex::encode(hasher.finalize())
    }
}

/// Verifies contiguous sequence numbering, hash linkage, and per-event SHA-256 integrity.
pub fn verify_chain(events: &[AuditEvent]) -> Result<(), AuditIntegrityError> {
    let mut expected_prev = GENESIS_HASH.to_string();
    for (idx, event) in events.iter().enumerate() {
        let expected_seq = (idx as u64) + 1;
        if event.seq_no != expected_seq {
            return Err(AuditIntegrityError::SequenceGap {
                expected: expected_seq,
                actual: event.seq_no,
            });
        }
        if event.prev_hash != expected_prev {
            return Err(AuditIntegrityError::PreviousHashMismatch {
                seq_no: event.seq_no,
                expected: expected_prev,
                actual: event.prev_hash.clone(),
            });
        }
        let recomputed = event.compute_hash();
        if event.event_hash != recomputed {
            return Err(AuditIntegrityError::EventHashMismatch {
                seq_no: event.seq_no,
                expected: recomputed,
                actual: event.event_hash.clone(),
            });
        }
        expected_prev = event.event_hash.clone();
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_event(seq: u64, prev: &str) -> AuditEvent {
        AuditEvent::seal(
            seq,
            prev,
            NewAuditEvent {
                event_type: "ProjectProposed".to_string(),
                actor_id: ActorId::new_v4(),
                actor_type: ActorType::Human,
                resource_type: "Project".to_string(),
                resource_id: "proj-1".to_string(),
                action: "CreateProposal".to_string(),
                prev_state: None,
                new_state: Some("Proposed".to_string()),
                policy_version: "v1.0.0".to_string(),
                policy_decision_id: None,
                correlation_id: CorrelationId::new_v4(),
                causation_id: None,
                timestamp: Utc::now(),
                evidence_refs: vec![],
                outcome: "Allow".to_string(),
                reason_codes: vec!["POLICY_CHECKS_PASSED".to_string()],
            },
        )
    }

    #[test]
    fn verifies_valid_chain_and_detects_tampering() {
        let e1 = sample_event(1, GENESIS_HASH);
        let e2 = sample_event(2, &e1.event_hash);
        assert!(verify_chain(&[e1.clone(), e2.clone()]).is_ok());

        let mut tampered = e2;
        tampered.outcome = "Tampered".to_string();
        let err = verify_chain(&[e1, tampered]).expect_err("must detect tamper");
        assert!(matches!(err, AuditIntegrityError::EventHashMismatch { .. }));
    }
}
