# ADR-010: Blockchain Deferral

- **Status:** Accepted
- **Date:** 2026-12-14

## Context
Governance and procurement systems are frequently pitched with blockchains, smart contracts, or tokens. Section 2.2 and Section 10 explicitly forbid introducing a proprietary blockchain, native cryptocurrency, or tokenomics.

## Problem
Should CIVITAS use a blockchain or distributed ledger for workflow state, financial accounting, or audit logs?

## Considered Options
1. **Relational PostgreSQL + deterministic Rust rules + hash-chained audit logs (and future external signed checkpoints).**
2. **Permissioned or public blockchain / smart contracts.**

## Decision
**Explicitly reject/defer blockchain, cryptocurrency, and tokenomics** across architecture, schema, and domain dependencies.

## Rationale
Blockchains do not solve off-chain physical verification, data privacy (UU PDP right to correction/deletion conflicts with public immutable ledgers), or institutional legitimacy, while adding severe latency, operational, and complexity costs. Section 23 states: *"Do not mistake immutability for accountability."*

## Consequences
- Clean, fast SQL ACID transactions and straightforward UU PDP data minimization/correction support.
- Tamper-evidence is achieved cleanly via SHA-256 hash chaining and planned external signed checkpoints (`ADR-006`).

## Security Implications
Avoids irreversible public exposure of sensitive operational or personal data and smart-contract upgradeability hazards.

## Rejected Alternatives
- **Blockchain / smart contract runtime:** Explicitly prohibited in initial architecture (`Section 2.2`).

## Revisit Conditions
Only revisit external timestamping/anchoring (e.g., publishing anonymized Merkle roots to an independent public transparency log) if multi-institution cryptographic non-repudiation is formally required post-MVP.
