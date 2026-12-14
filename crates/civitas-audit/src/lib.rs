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

/// Signed external audit checkpoint (ADR-006) allowing independent verification outside
/// the primary application database using RFC 2104 HMAC-SHA256.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AuditCheckpoint {
    pub checkpoint_id: String,
    pub event_count: u64,
    pub tip_seq_no: u64,
    pub tip_event_hash: String,
    pub generated_at: DateTime<Utc>,
    pub hmac_sha256: String,
}

impl AuditCheckpoint {
    /// Seals an external checkpoint over the current audit chain tip using `secret`.
    #[must_use]
    pub fn seal(events: &[AuditEvent], secret: &[u8]) -> Self {
        let (tip_seq_no, tip_event_hash) = match events.last() {
            Some(last) => (last.seq_no, last.event_hash.clone()),
            None => (0, GENESIS_HASH.to_string()),
        };
        let event_count = events.len() as u64;
        let generated_at = Utc::now();
        let checkpoint_id = format!("ckpt-{tip_seq_no}-{}", generated_at.timestamp());
        let payload = format!(
            "{checkpoint_id}|{event_count}|{tip_seq_no}|{tip_event_hash}|{}",
            generated_at.to_rfc3339()
        );
        let hmac_sha256 = hmac_sha256_hex(secret, payload.as_bytes());
        Self {
            checkpoint_id,
            event_count,
            tip_seq_no,
            tip_event_hash,
            generated_at,
            hmac_sha256,
        }
    }

    /// Verifies that the checkpoint HMAC-SHA256 matches `secret` and matches `events` tip.
    #[must_use]
    pub fn verify(&self, events: &[AuditEvent], secret: &[u8]) -> bool {
        let payload = format!(
            "{}|{}|{}|{}|{}",
            self.checkpoint_id,
            self.event_count,
            self.tip_seq_no,
            self.tip_event_hash,
            self.generated_at.to_rfc3339()
        );
        let expected_mac = hmac_sha256_hex(secret, payload.as_bytes());
        if !constant_time_eq(self.hmac_sha256.as_bytes(), expected_mac.as_bytes()) {
            return false;
        }
        if events.len() as u64 != self.event_count {
            return false;
        }
        match events.last() {
            Some(last) => last.seq_no == self.tip_seq_no && last.event_hash == self.tip_event_hash,
            None => self.tip_seq_no == 0 && self.tip_event_hash == GENESIS_HASH,
        }
    }
}

fn hmac_sha256_hex(key: &[u8], message: &[u8]) -> String {
    const BLOCK_SIZE: usize = 64;
    let mut key_block = [0u8; BLOCK_SIZE];
    if key.len() > BLOCK_SIZE {
        let hashed = Sha256::digest(key);
        key_block[..hashed.len()].copy_from_slice(&hashed);
    } else {
        key_block[..key.len()].copy_from_slice(key);
    }

    let mut o_key_pad = [0x5cu8; BLOCK_SIZE];
    let mut i_key_pad = [0x36u8; BLOCK_SIZE];
    for i in 0..BLOCK_SIZE {
        o_key_pad[i] ^= key_block[i];
        i_key_pad[i] ^= key_block[i];
    }

    let mut inner = Sha256::new();
    inner.update(i_key_pad);
    inner.update(message);
    let inner_hash = inner.finalize();

    let mut outer = Sha256::new();
    outer.update(o_key_pad);
    outer.update(inner_hash);
    hex::encode(outer.finalize())
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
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

        let mut tampered = e2.clone();
        tampered.outcome = "Tampered".to_string();
        let err = verify_chain(&[e1.clone(), tampered]).expect_err("must detect tamper");
        assert!(matches!(err, AuditIntegrityError::EventHashMismatch { .. }));

        let secret = b"civitas-external-witness-secret";
        let ckpt = AuditCheckpoint::seal(&[e1.clone(), e2.clone()], secret);
        assert!(ckpt.verify(&[e1.clone(), e2], secret));
        assert!(!ckpt.verify(std::slice::from_ref(&e1), secret));
        assert!(!ckpt.verify(std::slice::from_ref(&e1), b"wrong-secret"));
    }
}
