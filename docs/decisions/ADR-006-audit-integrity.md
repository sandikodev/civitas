# ADR-006: Audit Integrity

- **Status:** Accepted (Baseline Hash Chaining); External Checkpointing Deferred
- **Date:** 2026-12-14

## Context
Every consequential workflow action, policy decision, and hold must emit a structured `AuditEvent`. Section 11.1 warns explicitly: *"A hash chain inside the same compromised database is not sufficient against an administrator capable of rewriting the entire database."*

## Problem
How should CIVITAS provide verifiable audit tamper-evidence while remaining honest about storage-level threat limits?

## Considered Options
1. **Structured `AuditEvent` with SHA-256 hash chaining (`prev_hash` -> `event_hash`)** in application/database today, plus **periodic external signed checkpoints** planned for Phase 3/4.
2. **Unchained plain log rows.**
3. **Proprietary blockchain ledger.**

## Decision
Implement **structured SHA-256 hash-chained `AuditEvent` records** with no delete/update application APIs, explicitly documenting internal hash chaining as tamper-evidence against accidental corruption or partial application tampering—**not** against full DBA compromise—until external signed checkpoints are implemented.

## Rationale
Provides immediate deterministic verification (`GET /api/v1/audit/verify`) without blockchain complexity, while preserving clean extension points for periodic signed Merkle/chain checkpoints exported outside the primary database.

## Consequences
- Audit verification detects modified, reordered, or deleted mid-chain events.
- Threat model explicitly flags full-store DBA rewrite as a residual risk until external checkpointing is deployed.

## Security Implications
Eliminates silent audit truncation via ordinary app routes; requires protecting audit canonical serialization order so hashes remain deterministic.

## Rejected Alternatives
- **Proprietary blockchain:** Explicitly deferred/rejected by Section 2.2 and Section 10.
- **Plain unchained logs:** Provides zero cryptographic evidence of missing or modified historical records.

## Revisit Conditions
Revisit in Phase 3/4 to implement Ed25519-signed periodic checkpoints published to an external witness/WORM store.
