# CIVITAS System Architecture

**Document Status:** Phase 0/1 Architecture Specification (`MASTER_PROMPT.md` Sections 7, 8, 10, 11, 13, 21.4)

---

## 1. System Context Diagram

```mermaid
flowchart LR
    Citizen["Citizen / Public User"] -->|"Read public summaries & submit reports"| PublicUI["Public Explorer (Phase 6)"]
    Operator["Human Officials (PA/KPA, PPK, Pokja, Verifier, Treasury)"] -->|"Review, Approve, Verify, Settle"| OperatorUI["Operator Console (Phase 6)"]
    Auditor["Independent Audit Team (APIP/BPK model)"] -->|"Inspect trails, SoD, Anomalies, Findings"| AuditorUI["Auditor Console (Phase 6)"]

    PublicUI -->|"Sanitized Projection API"| API["CIVITAS API Server (Axum REST /api/v1)"]
    OperatorUI -->|"Authenticated Role API"| API
    AuditorUI -->|"Read-Only + Scoped Finding API"| API

    subgraph Core["CIVITAS Modular Monolith (Rust)"]
        API --> Workflow["civitas-workflow (Orchestration & 3-Way Match)"]
        Workflow --> Domain["civitas-domain (Entities, Money, State Machines)"]
        Workflow --> Policy["civitas-policy (Deterministic Policy & SoD Engine)"]
        Workflow --> Audit["civitas-audit (Structured Hash-Chained Events)"]
        AgentRT["civitas-agent-runtime (Phase 5 - Scoped AI Workers)"] -.->|"Typed Allowlisted Tools Only"| Workflow
    end

    Workflow --> Repo["Repository Port (CivitasRepository)"]
    Repo -->|"Target Authoritative Store"| PG[("PostgreSQL 16 + Outbox")]
    Repo -->|"Sandbox / Offline Adapter"| LocalStore[("Local Transactional File Store")]
    AgentRT -.->|"Provider Adapter"| LLM["External LLM Provider (Untrusted Output)"]
```

---

## 2. Modular Monolith Crate Boundaries

Per Section 10.3, CIVITAS starts as a **Rust modular monolith** and avoids premature empty crates or microservices:

| Crate / App | Responsibility | Allowed Dependencies | Forbidden Dependencies |
|---|---|---|---|
| `crates/civitas-domain` | Strongly typed IDs, `Money`, `ActorContext`, `Project`, `Budget`, `Procurement`, `Contract`, `Evidence`, `Invoice`, `ReviewCase`, `PublicProjectView`, state transitions, errors | `serde`, `uuid`, `chrono`, `thiserror` | `axum`, `tokio`, `sqlx`, LLM clients, filesystem I/O |
| `crates/civitas-policy` | Deterministic `PolicyEngine`, `PolicyVersion`, `PolicyContext`, `PolicyDecision`, SoD checks, expiry/revocation checks | `civitas-domain`, `serde`, `uuid`, `chrono`, `thiserror` | Database, HTTP, LLM calls |
| `crates/civitas-audit` | `AuditEvent`, SHA-256 hash chaining, chain verifier, `AuditStore` port | `civitas-domain`, `serde`, `serde_json`, `sha2`, `hex`, `uuid`, `chrono`, `thiserror` | HTTP, LLM calls |
| `crates/civitas-workflow` | Vertical slice workflow service, three-way matching, idempotency guard, `CivitasRepository` trait, `InMemoryRepository`, `LocalFileRepository` | `civitas-domain`, `civitas-policy`, `civitas-audit`, `serde`, `serde_json`, `tracing`, `thiserror`, `uuid`, `chrono` | HTTP frameworks (`axum`) |
| `apps/api-server` | Axum HTTP `/api/v1` router, request/response DTOs, server-side actor header/context extraction, tracing setup, config | `civitas-domain`, `civitas-policy`, `civitas-audit`, `civitas-workflow`, `axum`, `tokio`, `tower-http`, `tracing-subscriber` | Direct mutation of repository bypassing `WorkflowService` |

*Future crates (`civitas-agent-runtime`, `civitas-postgres`, `apps/simulation`, SvelteKit consoles) will plug into these exact boundaries in Phases 3–6.*

---

## 3. Agent Permission Matrix (Sections 7.1 & 7.2)

Even before the Phase 5 LLM runtime is activated, the policy engine encodes and enforces the exact authority boundaries for the 5 planned agent roles:

| Agent Role | Class | Permitted Operations | Strictly Prohibited (Enforced in Policy Layer) |
|---|---|---|---|
| **Planning Agent** | Class 1/2 | Analyze needs, structure project draft, flag missing proposal metadata | Approve proposals, reserve/modify budgets, select vendors, authorize contracts/payments |
| **Budget Agent** | Class 1/2 | Check budget ceiling availability, validate allocation math, flag discrepancies | Create/increase budget ceilings, approve budget transfers, release payments |
| **Procurement Agent** | Class 1/2 | Organize bid packets, compare prices against catalog/HPS, flag bid similarity or vendor conflicts | Select winning vendor autonomously, authorize contracts, alter procurement policy |
| **Verification Agent** | Class 1/2 | Check delivery evidence completeness, compare milestone ratios, open `ReviewCase` holds | Verify evidence it generated, override failed inspections, authorize settlement |
| **Audit Agent** | Class 1 | Inspect audit chain, detect SoD violations or anomalous patterns, draft audit findings | Modify/delete source records or audit events, close/suppress audit findings, approve payments |

**Class 4 Universal Prohibitions:** No agent may ever alter policies, expand its own permissions/scope, disable oversight, bypass human authorization gates, or execute arbitrary SQL/shell commands.

---

## 4. Deterministic Policy Enforcement Model (Section 8)

1. Every consequential workflow command passes through `PolicyEngine::evaluate(&PolicyContext)` **before** any state mutation occurs.
2. `PolicyContext` captures: `actor_id`, `actor_type`, `organization_id`, `role`, `permissions`, `authority_scope`, `operation`, `resource_owner`, `resource_state`, `transaction_amount`, `budget_available`, `evidence_complete`, `prior_stage_actors` (for SoD), `policy_version`, `now`, `credential_expires_at`, `revoked`.
3. `PolicyDecision` returns one of 5 structured outcomes:
   - `Allow`
   - `Deny`
   - `RequireHumanApproval`
   - `RequireAdditionalEvidence`
   - `EscalateForReview`
4. Every decision records `decision_id`, `policy_version`, `context_hash`, `outcome`, `reason_codes` (machine-readable), `evidence_refs`, `timestamp`, and `actor_id`, and is stored alongside the resulting `AuditEvent`.

---

## 5. Database Design Proposal (`migrations/0001_initial_schema.sql`)

PostgreSQL 16 is the authoritative target database (`ADR-002`) using relational foreign keys, unique constraints, and `BIGINT` integer IDR amounts:
- `organizations`, `actors` (human + agent metadata, expiry, revocation), `authority_scopes`
- `policy_versions`, `policy_decisions`
- `budget_sources` (`ceiling_idr BIGINT`, `reserved_idr BIGINT`, `disbursed_idr BIGINT`, `CHECK (reserved_idr + disbursed_idr <= ceiling_idr)`)
- `projects` (`state`, `version` for optimistic concurrency), `budget_allocations`
- `vendors`, `procurements`, `contracts`, `purchase_orders`
- `delivery_receipts`, `verification_records`
- `invoices` (`UNIQUE (vendor_id, external_invoice_number)` + `UNIQUE (contract_id, external_invoice_number)` preventing duplicates)
- `payment_authorizations`, `settlements` (`UNIQUE (idempotency_key)` preventing duplicate disbursement)
- `review_cases` (holds & discrepancies)
- `audit_events` (`seq_no BIGSERIAL`, `prev_hash`, `event_hash`, `correlation_id`, `causation_id`, `policy_version`)
- `outbox_events` (transactional outbox for Phase 5/6 async delivery)

---

## 6. API Design Proposal (`/api/v1`)

Versioned JSON REST API served by Axum:
- `GET /api/v1/health` — Liveness & storage readiness
- `POST /api/v1/projects` — Create `Draft` / `Proposed` project proposal
- `POST /api/v1/projects/{id}/review` — Human review approval (`Proposed -> Approved`)
- `POST /api/v1/projects/{id}/budget-reservations` — Reserve budget (`Approved -> Funded`)
- `POST /api/v1/projects/{id}/procurements` — Vendor selection (`Funded -> Procurement`)
- `POST /api/v1/projects/{id}/contracts` — Contract & PO authorization (`Procurement -> Contracted`)
- `POST /api/v1/projects/{id}/deliveries` — Submit delivery evidence (`Contracted -> InProgress`)
- `POST /api/v1/projects/{id}/verifications` — Independent verification (`InProgress -> Verification`)
- `POST /api/v1/projects/{id}/invoices` — Submit invoice & run Three-Way Match (`Verification -> InvoiceMatched` or `OnHold`)
- `POST /api/v1/projects/{id}/payment-authorizations` — Human payment approval (`InvoiceMatched -> PaymentAuthorized`)
- `POST /api/v1/projects/{id}/settlements` — Idempotent simulated settlement (`PaymentAuthorized -> Completed`)
- `GET /api/v1/projects/{id}` — Authenticated internal project detail
- `GET /api/v1/audit/events` — Auditor-scoped audit trail query
- `GET /api/v1/audit/verify` — Verify audit hash-chain integrity
- `GET /api/v1/public/projects` & `GET /api/v1/public/projects/{id}` — **Deliberate sanitized public projection** (`PublicProjectView`: excludes actor PII, internal review flags, credentials, and confidential contract details).
