# ADR-001: Modular Monolith Versus Microservices

- **Status:** Accepted
- **Date:** 2026-12-14

## Context
CIVITAS models 15 closely interacting governance domains (identity, policy, projects, budget, procurement, contracts, execution, verification, settlement, audit, etc.) for an initial public-works simulator developed by an engineering team in a single repository.

## Problem
Should CIVITAS begin with distributed microservices per bounded context or a single modular monolith?

## Considered Options
1. **Rust Modular Monolith:** Single deployable backend binary composed of isolated Cargo crates with strict dependency rules.
2. **Microservices Architecture:** Separate services per domain communicating via gRPC/HTTP and distributed brokers.

## Decision
Start with a **Rust modular monolith** (`civitas-domain`, `civitas-policy`, `civitas-audit`, `civitas-workflow`, `apps/api-server`), enforcing bounded-context isolation at the Rust crate and trait boundary.

## Rationale
The public-works workflow requires strict cross-domain transactional consistency (budget reservation, state transition, and audit emission in one atomic commit). Microservices add distributed failure modes, network latency, schema versioning overhead, and operational complexity without any demonstrated scaling bottleneck.

## Consequences
- Atomic ACID transactions across workflow state, financial obligations, and audit events remain simple and reliable.
- Crate boundaries allow extracting a service later if organizational or throughput requirements demand it.
- Developers must maintain discipline against cross-crate boundary violations.

## Security Implications
Reduced network attack surface (in-process typed calls instead of dozens of internal HTTP endpoints); policy enforcement cannot be bypassed via misconfigured internal service-to-service trust.

## Rejected Alternatives
- **Microservices from Day 1:** Rejected due to premature operational complexity and distributed transaction hazards (2PC/Saga complexity) during early domain modeling.

## Revisit Conditions
Revisit if independent scaling of read-heavy `PublicExplorer` traffic, high-volume AI agent workers, or distinct organizational ownership teams creates measurable contention.
