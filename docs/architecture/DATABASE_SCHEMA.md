# CIVITAS Database Schema Guide

**Authoritative Migrations:** [migrations/0001_initial_schema.sql](../../migrations/0001_initial_schema.sql) & [migrations/0002_full_lifecycle_and_ledger.sql](../../migrations/0002_full_lifecycle_and_ledger.sql)  
**Target Engine:** PostgreSQL 16 ([ADR-002](../decisions/ADR-002-postgresql-authoritative-storage.md)) — schema & `CHECK` constraints verified in CI (`postgres-schema-check`)

---

## 1. Entity-Relationship Overview

```mermaid
erDiagram
    organizations ||--o{ actors : employs
    organizations ||--o{ budget_sources : owns
    organizations ||--o{ projects : sponsors
    policy_versions ||--o{ policy_decisions : evaluates
    projects ||--o| budget_allocations : funded_by
    budget_sources ||--o{ budget_allocations : allocates
    projects ||--o| procurements : selects
    vendors ||--o{ procurements : awarded
    procurements ||--o| contracts : yields
    contracts ||--o| purchase_orders : issues
    contracts ||--o{ delivery_receipts : fulfills
    delivery_receipts ||--o{ verification_records : checked_by
    contracts ||--o{ invoices : billed_against
    projects ||--o{ review_cases : holds
    invoices ||--o| payment_authorizations : approved_by
    payment_authorizations ||--o| settlements : settled_by
```

---

## 2. Schema Invariants Enforced at Database Layer

1. **Exact Monetary Types:** All monetary columns (`*_idr`) are `BIGINT` (scale `0`, IDR), never `FLOAT`/`DOUBLE PRECISION`/`REAL`.
2. **Budget Ceiling Enforcement (`budget_sources`):**
   - `CHECK (ceiling_idr >= 0)`
   - `CHECK (reserved_idr >= 0)`
   - `CHECK (disbursed_idr >= 0)`
   - `CHECK (reserved_idr + disbursed_idr <= ceiling_idr)`
3. **Duplicate Invoice Prevention (`invoices`):**
   - `UNIQUE (vendor_id, external_invoice_number)`
   - `UNIQUE (contract_id, external_invoice_number)`
4. **Idempotent Settlement (`settlements`):**
   - `UNIQUE (idempotency_key)`
   - `UNIQUE (project_id)`, `UNIQUE (payment_authorization_id)`, `UNIQUE (invoice_id)`
5. **Immutable Policy History:** `policy_decisions` references `policy_versions(id)` and preserves `policy_version_label`, `context_hash_sha256`, `outcome`, and `reason_codes`.
6. **Hash-Chained Audit Log (`audit_events`):**
   - `seq_no BIGSERIAL PRIMARY KEY`, `event_id UUID NOT NULL UNIQUE`, `prev_hash TEXT NOT NULL`, `event_hash TEXT NOT NULL`.
   - Indexed by `(resource_type, resource_id, seq_no)`.
7. **Transactional Outbox (`outbox_events`):**
   - Stores `correlation_id`, `causation_id`, `idempotency_key UNIQUE`, `retry_count`, `published_at`, `dead_lettered_at`, with a partial index `idx_outbox_pending` on unpublished, non-dead-lettered rows.

---

## 3. Current Sandbox Persistence Parity Note

Because PostgreSQL and `sqlx` are unavailable in the initial offline sandbox ([KNOWN_LIMITATIONS.md](../KNOWN_LIMITATIONS.md)), Phase 1–2 currently persist `StateSnapshot` via `InMemoryRepository` and `LocalFileRepository` (`crates/civitas-workflow/src/store.rs`) behind the `CivitasRepository` trait. Phase 3 (`TASK-007`) implements the `sqlx` PostgreSQL repository targeting `migrations/0001_initial_schema.sql`.
