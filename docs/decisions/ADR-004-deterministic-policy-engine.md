# ADR-004: Deterministic Policy Engine

- **Status:** Accepted (Phase 1 Pure Rust Evaluator); Provisional for Phase 3 External Policy DSL
- **Date:** 2026-12-14

## Context
CIVITAS enforces strict authorization, separation of duties (SoD), monetary ceilings, evidence completeness, and AI agent restrictions.

## Problem
How should policy rules be evaluated so decisions are deterministic, versioned, reproducible, and completely immune to LLM prompt injection?

## Considered Options
1. **Dedicated Deterministic Rust Policy Engine (`civitas-policy`)** with versioned rule evaluation and structured `PolicyDecision` outputs.
2. **OPA / Rego (`regorus` or sidecar)** from Day 1.
3. **LLM-based policy evaluation.**

## Decision
Implement a **dedicated deterministic Rust policy engine (`civitas-policy`)** for Phases 1–2, returning `Allow`, `Deny`, `RequireHumanApproval`, `RequireAdditionalEvidence`, or `EscalateForReview` bound to an immutable `PolicyVersion`. Evaluating OPA/Rego embedding for dynamic admin-editable rules remains **provisional/open** for Phase 3.

## Rationale
Pure Rust rules are type-checked, fast, zero-dependency, offline-verifiable, and directly auditable alongside domain types. OPA/Rego adds serialization and policy-language operational complexity before basic rule requirements stabilize.

## Consequences
- Policy changes require versioned Rust rule revisions (and explicit `PolicyVersion` bumps).
- Historical decisions stay tied to the `PolicyVersion` recorded at evaluation time.

## Security Implications
LLMs never act as policy authorities. Deterministic predicate checks prevent prompt injection from altering authorization outcomes.

## Rejected Alternatives
- **LLM-based policy evaluation:** Categorically rejected (untrusted, non-deterministic, vulnerable to prompt injection).

## Revisit Conditions
Revisit embedding OPA/Rego if Phase 3 requires non-developer policy authoring without recompiling the binary.
