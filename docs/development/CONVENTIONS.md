# CIVITAS Engineering & Coding Conventions

**Purpose:** Ensure every Rust crate, API endpoint, migration, and test authored by humans or AI agents follows uniform, maintainable idioms (`MASTER_PROMPT.md` Section 17).

---

## 1. Rust Language & Style Conventions

- **Edition & Toolchain:** Rust 2024 edition (`Cargo.toml`), formatted with `rustfmt.toml` (`max_width = 100`), linted with `clippy.toml` (`too-many-arguments-threshold = 8`) under `-D warnings`.
- **Explicit Domain Types:** Never pass raw `Uuid` or `String` for entity identifiers inside domain/workflow signatures. Define or reuse strongly typed IDs via `define_id!` in `crates/civitas-domain/src/ids.rs`.
- **Exact Money Handling:**
  - Construct amounts via `Money::idr(amount)` (rejects negative values).
  - Perform arithmetic exclusively via `checked_add` and `checked_sub`.
  - In JSON request payloads, accept integer minor units (`*_idr: i64`). In responses, serialize `Money` as `{ "amount": i64, "currency": "IDR", "scale": 0 }`.
- **Error Handling:**
  - Use `thiserror` enums (`DomainError`, `AuditIntegrityError`, `WorkflowError`).
  - Never call `.unwrap()` or `.expect()` in production library/binary paths (`crates/*/src`, `apps/*/src`). Reserve `.expect()` strictly for tests.
  - Sanitize external API errors in `apps/api-server/src/lib.rs` (`ApiError`); never expose internal storage paths, stack traces, or credentials.
- **No Unnecessary Abstractions:** Avoid generic traits where concrete structs suffice. Only introduce traits at genuine architectural boundaries (`CivitasRepository`, future `ModelProvider` / `ProcurementAdapter`).

---

## 2. Pattern for Adding a New Workflow Transition

Every state-changing operation in `crates/civitas-workflow/src/service.rs` must follow this exact 7-step template:

1. **Validate static command inputs** (non-empty strings, positive quantities, valid `idempotency_key` where applicable).
2. **Open serialized write transaction:** `self.repo.with_write_tx(|snap| { ... })`.
3. **Load prerequisites & return `WorkflowError::NotFound` / `Conflict` cleanly** inside `Ok(Err(...))`.
4. **Construct `PolicyContext` and call `self.policy.evaluate(&ctx)`:**
   - Append the `PolicyDecision` to `snap.policy_decisions`.
   - If `decision.outcome != PolicyOutcome::Allow`, append a blocked `AuditEvent` (`*Blocked`) and return `Ok(Err(policy_blocked(decision)))` so attempted violations remain persisted in the audit trail while domain state stays untouched.
5. **Mutate domain aggregates & call `project.transition_to(next_state, now)`** (validating allowed state transitions and incrementing `project.version`).
6. **Record actor attribution** in `project.stage_actors` so downstream Separation-of-Duties checks remain enforced.
7. **Append success `AuditEvent`** via `append_audit(...)` with `correlation_id`, `policy_decision_id`, `prev_state`, `new_state`, `evidence_refs`, and `reason_codes`.

---

## 3. Pattern for Adding an API Endpoint (`/api/v1`)

1. Add the route in `apps/api-server/src/lib.rs` under `/api/v1/...` (plural nouns, nested resource actions).
2. Define explicit `#[derive(Deserialize)]` request DTOs and structured JSON responses (or typed domain structs for internal endpoints).
3. Extract and validate `ActorContext` via `extract_actor(&headers)?` on all non-public, non-health endpoints (note: simulation seeding endpoints are explicitly scoped to test/setup).
4. Delegate **100%** of authorization, policy, and business logic to `WorkflowService`—never read or mutate `CivitasRepository` directly from a handler.
5. Map `WorkflowError` to HTTP status codes via `From<WorkflowError> for ApiError`:
   - `Domain` -> `400 Bad Request`
   - `PolicyBlocked(Deny | RequireHumanApproval)` -> `403 Forbidden`
   - `PolicyBlocked(RequireAdditionalEvidence | EscalateForReview)` -> `422 Unprocessable Entity`
   - `NotFound` -> `404 Not Found`
   - `DuplicateInvoice` / `Conflict` -> `409 Conflict`
6. Add an HTTP integration test in `apps/api-server/tests/` using `tower::ServiceExt::oneshot`.

---

## 4. Database Migration Conventions

- Number SQL migrations sequentially: `migrations/0001_initial_schema.sql`, `migrations/0002_<slug>.sql`.
- Migrations must be additive or explicitly reversible; never edit an already-applied migration in future phases—create a new migration.
- Enforce invariants at **both** Rust domain/policy level and PostgreSQL schema level (`CHECK`, `FOREIGN KEY`, `UNIQUE` constraints).

---

## 5. Logging & Privacy Conventions

- Use `tracing::{info, warn, error}` with structured fields (`project_id = %id`, `outcome = ?decision.outcome`).
- **Never** log auth headers, tokens, secret keys, or citizen/reporter PII (`docs/security/DATA_CLASSIFICATION.md`).
