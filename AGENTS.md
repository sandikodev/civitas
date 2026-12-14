# AGENTS.md — Operating Instructions for AI Coding Agents

**Read this file first before modifying any code or making any architectural decision in CIVITAS.**

---

## 1. Document Authority Hierarchy

Do **not** treat repository documents as interchangeable. Read and respect this order of precedence:

1. **[MASTER_PROMPT.md](MASTER_PROMPT.md)** — Project constitution, working principles, non-goals, and engineering standards.
2. **[PROJECT_CONTEXT.md](PROJECT_CONTEXT.md)** — Institutional memory: why CIVITAS exists, conceptual evolution, anti-jargon stance, and boundaries.
3. **[docs/decisions/](docs/decisions)** (`ADR-001`–`ADR-012`) — Recorded architectural decisions, rationale, and rejected alternatives.
4. **Technical Specifications:**
   - [docs/domain/DOMAIN_MODEL.md](docs/domain/DOMAIN_MODEL.md)
   - [docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md)
   - [docs/architecture/POLICY_CATALOG.md](docs/architecture/POLICY_CATALOG.md)
   - [docs/architecture/API_CONTRACT.md](docs/architecture/API_CONTRACT.md)
   - [docs/architecture/DATABASE_SCHEMA.md](docs/architecture/DATABASE_SCHEMA.md)
   - [docs/security/THREAT_MODEL.md](docs/security/THREAT_MODEL.md), [TRUST_BOUNDARIES.md](docs/security/TRUST_BOUNDARIES.md), [AGENT_SECURITY.md](docs/security/AGENT_SECURITY.md), [DATA_CLASSIFICATION.md](docs/security/DATA_CLASSIFICATION.md)
5. **Live Operational State:**
   - [PROJECT_STATUS.md](PROJECT_STATUS.md) & [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md)
   - [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md)
   - [docs/OPEN_QUESTIONS.md](docs/OPEN_QUESTIONS.md)
   - [TASKS.md](TASKS.md)

If a proposed technical change conflicts with `MASTER_PROMPT.md` or `PROJECT_CONTEXT.md`, **stop and surface the conflict explicitly** before implementing.

---

## 2. Non-Negotiable Architectural & Security Invariants

Violating any rule below is an immediate rejection condition for a PR or patch:

1. **No Floating-Point Money:** All monetary values use `civitas_domain::Money` (`i64` minor units + explicit `Currency` + `scale`) and PostgreSQL `BIGINT`. Never introduce `f32`/`f64` for money, budgets, prices, or settlements.
2. **No Bypassing `PolicyEngine`:** Every state-mutating workflow operation and every privileged read (`ReadInternal`, `ReadAudit`) must evaluate `PolicyEngine::evaluate` server-side before mutating state.
3. **LLMs Are Never Authorities:** When Phase 5 agent runtime is introduced, all model outputs and tool call arguments are untrusted input (`TB-2`). Policy enforcement must remain 100% deterministic Rust and pass tests with no running LLM.
4. **Separation of Duties (SoD):** Never collapse proposer, reviewer, vendor selector, contract authorizer, delivery submitter, independent verifier, and payment approver into a single actor on the same project.
5. **Discrepancies Go to `OnHold`, Not Silent Rejection or Auto-Pay:** Three-way matching mismatches (`Contract/PO`, `VerificationRecord`, `Invoice`) must transition to `ProjectState::OnHold` and open a `ReviewCase`.
6. **Mandatory Audit Trail:** Every consequential action—including policy denials and duplicate rejections—must emit a hash-chained `AuditEvent` inside the transactional boundary (`with_write_tx`). Never add delete/update endpoints for `audit_events`.
7. **Allowlist Public Projections Only:** `/api/v1/public/*` routes must return `PublicProjectView` (never internal `Project`, `ReviewCase`, `ActorId`, or `AuditEvent` structs).
8. **No `unsafe` Without Justification:** Follow `#![forbid(unsafe_code)]` style unless an audited low-level necessity is formally approved via an ADR.
9. **No Premature Scope Creep:** Do **not** introduce cryptocurrencies, tokenomics, proprietary blockchains, social scoring, universal biometrics, or live government API credentials.

---

## 3. Crate Dependency Rules (Modular Monolith)

Respect the workspace DAG strictly:

```text
apps/api-server
   └── crates/civitas-workflow
          ├── crates/civitas-policy  ──┐
          ├── crates/civitas-audit   ──┼── crates/civitas-domain
          └── (std / serde / tracing)──┘
```

- `civitas-domain`: Pure domain types, strongly typed IDs, `Money`, `ProjectState`, `ActorContext`, `PublicProjectView`, `DomainError`. **Forbidden:** HTTP (`axum`), async runtimes (`tokio`), SQL/DB drivers, filesystem I/O, LLM SDKs.
- `civitas-policy`: Deterministic `PolicyEngine`, `PolicyContext`, `PolicyDecision`, `PolicyVersion`, SoD rules. **Forbidden:** HTTP, DB I/O, LLM calls.
- `civitas-audit`: `AuditEvent`, SHA-256 hash chaining, `verify_chain`. **Forbidden:** HTTP, LLM calls.
- `civitas-workflow`: `WorkflowService`, three-way matching, `CivitasRepository` port, storage adapters. **Forbidden:** `axum` / HTTP transport types.
- `apps/api-server`: Axum router, DTOs, header/auth extraction, `ApiError`, `tracing` setup. **Forbidden:** Directly mutating `StateSnapshot` or DB tables outside `WorkflowService`.

---

## 4. Standard Commands (Build, Format, Lint, Test)

Always run and report exact observed outcomes—never fabricate results or claim tests passed if a toolchain dependency is missing:

```bash
# Formatting (required before finishing)
cargo fmt --check

# Type-checking & compilation
cargo check --all-targets

# Linting (warnings treated as errors)
cargo clippy --all-targets -- -D warnings

# Full workspace test suite (unit + workflow invariants + API integration)
cargo test --workspace
```

*Note on Sandboxed Environments:* Check [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md). If `gcc`/`libc6-dev` or PostgreSQL is absent in the execution environment, report that `cargo fmt --check` ran while compilation/tests are `Blocked`—never extrapolate pass results.

---

## 5. Standard Procedure for Any New Task

1. Read the relevant task in [TASKS.md](TASKS.md) and design docs in `docs/`.
2. Check [docs/development/CONVENTIONS.md](docs/development/CONVENTIONS.md) before writing new types, endpoints, or errors.
3. Implement the smallest coherent change; preserve existing unrelated comments/docstrings.
4. Add/update unit, invariant, and API tests per [docs/development/TESTING_STRATEGY.md](docs/development/TESTING_STRATEGY.md).
5. Run formatting, Clippy, and tests.
6. Update [TASKS.md](TASKS.md), [CHANGELOG.md](CHANGELOG.md), [PROJECT_STATUS.md](PROJECT_STATUS.md), [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md), and [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) if status or limitations changed.
7. Verify against [docs/development/HANDOFF_CHECKLIST.md](docs/development/HANDOFF_CHECKLIST.md).
