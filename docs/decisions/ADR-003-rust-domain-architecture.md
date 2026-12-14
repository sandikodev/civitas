# ADR-003: Rust Domain Architecture

- **Status:** Accepted
- **Date:** 2026-12-14

## Context
CIVITAS requires high correctness, explicit state transitions, zero floating-point financial bugs, memory safety, and independence between core institutional rules and transport/storage frameworks.

## Problem
How should domain logic be structured in Rust without over-engineering generic trait hierarchies?

## Considered Options
1. **Pragmatic DDD in pure Rust crates** (`civitas-domain` with strongly typed newtypes, explicit state-machine enums/methods, `thiserror` domain errors, zero I/O).
2. **Anemic structs + SQL-driven logic in HTTP handlers.**
3. **Heavy generic hexagonal/actor macro frameworks.**

## Decision
Adopt **pragmatic Domain-Driven Design in pure Rust** (`civitas-domain`, `civitas-policy`), using concrete structs, newtype IDs (`ProjectId(Uuid)`), explicit state transition methods returning `Result<_, DomainError>`, and minimal trait boundaries (`CivitasRepository`, `AuditStore`) only where genuine swappability exists.

## Rationale
Matches Section 17.1 ("Do not introduce abstractions without a concrete reason. Do not use generic traits merely to make the architecture appear sophisticated.") while ensuring every invariant is unit-testable without HTTP or databases.

## Consequences
- Domain crates compile fast and run deterministic tests in milliseconds.
- Adding a new state or invariant requires updating exhaustive Rust `match` arms, catching omissions at compile time.

## Security Implications
Eliminates stringly-typed ID confusion and unvalidated state mutations across API handlers.

## Rejected Alternatives
- **Anemic handler-driven SQL:** Scatters authorization and invariant checks across endpoints, inviting IDOR and state-skipping bugs.

## Revisit Conditions
Revisit crate splitting (e.g., separating `civitas-budget` and `civitas-procurement` from `civitas-domain`) when Phase 4 expands ledger and procurement complexity.
