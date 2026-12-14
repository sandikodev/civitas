# CIVITAS Roadmap

This roadmap tracks delivery across the eight phases defined in Section 16 of [MASTER_PROMPT.md](MASTER_PROMPT.md). Progress is only marked complete when acceptance criteria and automated verification pass.

---

## Phase 0 — Project Discovery
**Status:** In Progress

**Deliverables:**
- Problem definition and hypotheses ([docs/research/PROBLEM_DEFINITION.md](docs/research/PROBLEM_DEFINITION.md))
- Scope, non-goals, and Public Works Simulator scenario ([docs/product/SIMULATION_SCENARIO.md](docs/product/SIMULATION_SCENARIO.md))
- Indonesian institutional and regulatory research ([docs/research/INDONESIAN_CONTEXT.md](docs/research/INDONESIAN_CONTEXT.md), [docs/research/REGULATORY_CONTEXT.md](docs/research/REGULATORY_CONTEXT.md), [docs/research/EXISTING_SYSTEMS.md](docs/research/EXISTING_SYSTEMS.md), [docs/research/RESEARCH_REFERENCES.md](docs/research/RESEARCH_REFERENCES.md))
- Failure mode analysis ([docs/research/FAILURE_MODE_ANALYSIS.md](docs/research/FAILURE_MODE_ANALYSIS.md))
- Initial domain glossary, bounded contexts, and state machines ([docs/domain/DOMAIN_MODEL.md](docs/domain/DOMAIN_MODEL.md))
- Initial threat model, trust boundaries, agent security, and data classification ([docs/security/](docs/security/))
- Initial Architecture Decision Records (`ADR-001` through `ADR-012`)
- Open questions and known limitations registers

**Acceptance Criteria:**
- Problem hypothesis clearly separated from verified facts and design assumptions.
- MVP scope and non-goals explicitly bounded.
- Primary legal and institutional sources recorded with access dates and uncertainties.

---

## Phase 1 — Architecture Foundation
**Status:** In Progress (Target for initial Rust vertical slice)

**Deliverables:**
- Cargo workspace (`civitas-domain`, `civitas-policy`, `civitas-audit`, `civitas-workflow`, `civitas-api-server`)
- Rust formatting (`rustfmt.toml`), linting (`clippy.toml`), `.editorconfig`, `.gitignore`
- Structured error handling and domain identity types
- Deterministic policy decision boundary
- Audit event structure and hash-chain tamper-evidence
- PostgreSQL SQL migration (`migrations/0001_initial_schema.sql`) and Docker Compose topology
- Durable local file-backed persistence adapter for sandboxed execution (until PostgreSQL + `sqlx` runtime is connected)
- Automated unit and integration tests

**Acceptance Criteria:**
- `cargo check`, `cargo fmt --check`, `cargo clippy`, and `cargo test` pass cleanly.
- Architecture and ADRs documented.

---

## Phase 2 — Core Workflow (First Vertical Slice)
**Status:** Planned (Next after Phase 1 foundation)

**Deliverables:**
- End-to-end vertical slice:
  `Project Proposal -> Human Review -> Budget Reservation -> Procurement -> Contract -> Delivery Evidence -> Verification -> Invoice Matching -> Human Payment Approval -> Simulated Settlement`
- Explicit state machine transitions with actor, authorization, policy evaluation, and audit event on every step
- Three-way matching (Contract/PO vs Verified Delivery Receipt vs Invoice) with reviewable Hold states on discrepancies
- Versioned `/api/v1` HTTP endpoints (Axum) with deliberate public-data projection

---

## Phase 3 — Policy and Identity Hardening
**Status:** Planned

**Deliverables:**
- Persistent credential, role, authority scope, expiry, and revocation lifecycle
- Expanded Conflict-of-Interest and Separation-of-Duties rules
- Policy versioning registry preventing retroactive modification of historical decisions
- PostgreSQL `sqlx` repository implementation and integration test suite

---

## Phase 4 — Financial Ledger & Procurement Simulation
**Status:** Implemented & Tested on CI (Local/In-Memory Store; `sqlx` Pending)

**Deliverables:**
- Double-entry ledger accounts, journal entries, and reversal entries
- Reconciliation checks and idempotency keys persisted in PostgreSQL
- Configurable simulation fixtures: 10 projects, 3 budget sources, 15 contractors, 3 human officials, 1 audit team
- Full 18-stage lifecycle including asset registration, outcome evaluation, and maintenance records

---

## Phase 5 — AI Agent Runtime
**Status:** Implemented & Tested on CI (`DeterministicModelProvider` + Prompt-Injection Tests; Live HTTP LLM Adapters Deferred)

**Deliverables:**
- Provider-agnostic LLM adapter abstraction
- Scoped agent registry (Planning, Budget, Procurement, Verification, Audit)
- Allowlisted typed tool registry and execution budgets
- Untrusted output validation, human approval integration, and transactional outbox

---

## Phase 6 — User Interfaces (SvelteKit)
**Status:** Implemented & Deployed Live on Vercel ([https://web-console-ecru.vercel.app](https://web-console-ecru.vercel.app))

**Deliverables:**
- Operator Console (meaningful human decision context, MultiSig quorum voting, `OnHold` resolution, Challenge due-process)
- Auditor Console (SHA-256 hash-chain verifier, tamper simulation, double-entry trial balance, audit findings)
- Public Explorer (strictly projected `PublicProjectView` + OCDS 1.1 export + anonymous complaint channel)
- Adversarial & Constitutional Systems Lab (`/lab`)

---

## Phase 7 — Adversarial Simulation & MVP Review
**Status:** Planned

**Deliverables:**
- Automated adversarial scenario suite (duplicate invoices, prompt injection fixtures, forged evidence, concurrent races, expired credentials)
- Property-based tests (`proptest`) for financial and state-machine invariants
- Security review, recovery tests, performance baseline, and MVP evaluation report
