# CIVITAS Task Register

Status taxonomy (Section 19 of `MASTER_PROMPT.md`):
`Planned` | `In progress` | `Implemented` | `Tested` | `Reviewed` | `Deferred` | `Blocked`

---

## Phase 0 Tasks — Discovery, Research & Design

### TASK-001: Environment and Repository Inspection
- **Objective:** Inspect working directory, Git state, OS, Rust/Node/DB/container tooling, and offline crate cache.
- **Context:** Section 20.1 and Section 21 Step 1.
- **Dependencies:** None.
- **Implementation scope:** Read-only inspection commands; record exact findings in `docs/PROJECT_STATUS.md`.
- **Acceptance criteria:** Accurate report of installed tools, missing tools (`gcc`/`libc6-dev`, PostgreSQL, running Docker socket), and existing files (`MASTER_PROMPT.md`).
- **Tests:** N/A (inspection).
- **Status:** Reviewed
- **Known risks:** Missing `gcc`/`libc6-dev` blocks Cargo `build.rs`/proc-macro linking; missing PostgreSQL/Docker socket blocks live DB tests.

### TASK-002: Primary-Source Research & Indonesian Context
- **Objective:** Document Indonesian procurement, SPBE, financial, audit, transparency, and privacy context with primary citations.
- **Context:** Section 4 and Section 21 Step 3.
- **Dependencies:** TASK-001.
- **Implementation scope:** `docs/research/PROBLEM_DEFINITION.md`, `INDONESIAN_CONTEXT.md`, `EXISTING_SYSTEMS.md`, `REGULATORY_CONTEXT.md`, `FAILURE_MODE_ANALYSIS.md`, `RESEARCH_REFERENCES.md`.
- **Acceptance criteria:** Facts separated from assumptions/hypotheses; every legal/institutional claim has source, institution, ID, effective date, access date, and uncertainty notes.
- **Tests:** Cross-checked against Section 4.4 and Section 5.2 requirements.
- **Status:** Reviewed
- **Known risks:** Full-text verification of subordinate LKPP regulations requires direct JDIH LKPP portal review where web summaries are insufficient.

### TASK-003: Domain Model, Architecture, Threat Model & ADRs
- **Objective:** Establish bounded contexts, state machines, system context, agent permission matrix, threat model, data classification, and ADR-001..012 before coding.
- **Context:** Sections 6, 7, 8, 10, 11, 14, 18, 20.2, 21.4.
- **Dependencies:** TASK-002.
- **Implementation scope:** `docs/domain/DOMAIN_MODEL.md`, `docs/architecture/ARCHITECTURE.md`, `docs/security/*`, `docs/product/SIMULATION_SCENARIO.md`, `docs/development/TESTING_STRATEGY.md`, `docs/decisions/ADR-001..012`.
- **Acceptance criteria:** Every domain concept, state transition, trust boundary, threat vector, and undecided option explicitly documented.
- **Tests:** Cross-check against MASTER_PROMPT Sections 6–15 and 18.
- **Status:** Reviewed
- **Known risks:** Over-designing speculative abstractions before implementing the vertical slice.

---

## Phase 1 & 2 Tasks — Foundation and First Vertical Slice

### TASK-004: Rust Workspace & Engineering Tooling Setup
- **Objective:** Initialize Cargo workspace, formatting, Clippy rules, `.gitignore`, `.editorconfig`, CI workflow, and PostgreSQL SQL schema migration.
- **Context:** Section 10.3, 17, 21.5.
- **Dependencies:** TASK-003.
- **Implementation scope:** `Cargo.toml`, `rustfmt.toml`, `clippy.toml`, `.gitignore`, `.editorconfig`, `.github/workflows/ci.yml`, `migrations/0001_initial_schema.sql`, `docker-compose.yml`.
- **Acceptance criteria:** Workspace compiles cleanly with `cargo check`, `cargo fmt --check`, and `cargo clippy --all-targets -- -D warnings`.
- **Tests:** `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, and `cargo test --workspace` passed on GitHub Actions CI (`49227128474`). Local container compilation remains blocked by missing `gcc`/`libc6-dev`.
- **Status:** Tested (on GitHub Actions CI)
- **Known risks:** Offline sandbox lacks `build-essential` and `libc6-dev`.

### TASK-005: Core Domain, Policy Engine, and Audit Crates
- **Objective:** Implement strongly typed IDs, integer fixed-point `Money`, `Project` state machine, actor/authority model, deterministic `PolicyEngine`, and hash-chained `AuditEvent` store.
- **Context:** Sections 6, 7, 8, 11.1, 21.5.
- **Dependencies:** TASK-004.
- **Implementation scope:** `crates/civitas-domain`, `crates/civitas-policy`, `crates/civitas-audit`.
- **Acceptance criteria:** Zero floating-point money; all transitions guarded by policy + authorization; audit events generated for allow/deny/hold decisions; unit tests pass.
- **Tests:** Unit tests for money arithmetic (2), budget reservation (1), state transitions (1), policy/SoD/expiry/versioning (4), and hash chain verification (1) all passed on GitHub Actions CI (`49227128474`).
- **Status:** Tested (on GitHub Actions CI)
- **Known risks:** Cannot execute `cargo test` until `gcc`/`libc6-dev` is available.

### TASK-006: First Vertical Slice Workflow & HTTP API
- **Objective:** Implement the complete Step 6 workflow (`Proposal -> Human Review -> Budget Reservation -> Procurement -> Contract -> Delivery Evidence -> Verification -> Invoice Matching -> Human Payment Approval -> Simulated Settlement`), durable local repository, and versioned Axum API.
- **Context:** Sections 12, 13.3, 15.3, 21.6.
- **Dependencies:** TASK-005.
- **Implementation scope:** `crates/civitas-workflow`, `apps/api-server`.
- **Acceptance criteria:** Full workflow executable via service and HTTP API; three-way matching puts discrepancies into reviewable `OnHold` state; duplicate invoices and SoD violations blocked; public explorer returns only sanitized public projection; all tests pass.
- **Tests:** `crates/civitas-workflow/tests/vertical_slice_and_invariants.rs` (3 tests) and `apps/api-server/tests/api_vertical_slice.rs` (1 test) all passed on GitHub Actions CI (`49227128474`).
- **Status:** Tested (on GitHub Actions CI; live PostgreSQL persistence deferred to TASK-007)
- **Known risks:** PostgreSQL `sqlx` adapter and Rust compilation tests cannot run in this sandbox.

---

## Deferred / Future Phase Tasks (Tracked, Not Yet Started)

### TASK-007: PostgreSQL `sqlx` Repository Implementation
- **Objective:** Implement `CivitasRepository` backed by PostgreSQL via `sqlx` with explicit SQL transactions and outbox table.
- **Context:** Sections 11, 17.3, Phase 1/4.
- **Dependencies:** TASK-006 + PostgreSQL environment + `sqlx` crate access.
- **Implementation scope:** `crates/civitas-postgres` + `migrations/0001..0003`.
- **Acceptance criteria:** ACID row locking (`SELECT ... FOR UPDATE`), relational `audit_events` & `outbox_events` mirroring inside transaction commit, integration test against PostgreSQL 16.
- **Tests:** `crates/civitas-postgres/tests/postgres_integration.rs` wired into CI `postgres-schema-check`.
- **Status:** Implemented (Awaiting CI PostgreSQL 16 run for latest commit)
- **Known risks:** Schema drift between SQL migration and Rust structs if not tested in CI.

### TASK-008: Double-Entry Ledger & 18-Stage Full Public Works Lifecycle
- **Objective:** Expand vertical slice to full double-entry accounting (debit/credit accounts, reversals), configurable 10-project/15-vendor simulation fixtures, asset registration, and maintenance records.
- **Context:** Sections 3, 6.3, Phase 4.
- **Dependencies:** TASK-006, TASK-007.
- **Implementation scope:** `crates/civitas-budget`, `fixtures/`, `apps/simulation`.
- **Acceptance criteria:** Trial balance always zeroes; reversals preserve audit trail; all 18 stages supported.
- **Tests:** `civitas-budget` unit tests (unbalanced rejection, reversals, trial balance = 0), `civitas-sim` 10-project/15-vendor/3-budget/5-agent scenario test, and API post-completion test all passed on CI (`49228708816`). Property-based `proptest` fuzzing deferred to Phase 7.
- **Status:** Tested (on GitHub Actions CI; `sqlx` persistence pending TASK-007)
- **Known risks:** Complexity growth if mixed with agent runtime prematurely.

### TASK-009: AI Agent Runtime & Provider Abstraction
- **Objective:** Implement provider-agnostic LLM adapter, allowlisted tool registry, execution budgets, and human-in-the-loop review queue.
- **Context:** Sections 7, 10.1, 14.1, Phase 5.
- **Dependencies:** TASK-006, TASK-008.
- **Implementation scope:** `crates/civitas-agent-runtime`, `adapters/ai-providers`.
- **Acceptance criteria:** Provider outage cannot bypass policy; prompt injection fixtures cannot mutate authoritative state.
- **Tests:** `civitas-agent-runtime` tests (prompt-injected unlisted tool rejection, execution budget exhaustion, revocation kill-switch, provider outage resilience) passed on CI (`49228708816`). External live LLM provider adapter (OpenAI/Gemini/Anthropic HTTP) deferred.
- **Status:** Tested (Core runtime & deterministic/adversarial tests on CI; external HTTP LLM providers deferred)
- **Known risks:** Over-reliance on LLM reliability for structural extraction.

### TASK-010: SvelteKit Consoles (Operator, Auditor, Public Explorer, & Adversarial Lab)
- **Objective:** Build the SvelteKit + TypeScript interfaces enforcing role boundaries, meaningful human decision context, hash-chain verification, and interactive adversarial testing.
- **Context:** Sections 9, 13, Phase 6.
- **Dependencies:** TASK-006.
- **Implementation scope:** `apps/web-console` (`/` Overview, `/public` Public Explorer + OCDS + Community Reports, `/operator` Operator Console, `/auditor` Auditor Console + Tamper Simulator, `/lab` Adversarial Lab).
- **Acceptance criteria:** Auditor console has tamper detection + trial balance `0`; Public Explorer renders strictly sanitized `PublicProjectView` + OCDS 1.1; deployed live on Vercel.
- **Tests:** `svelte-check` (0 errors, 0 warnings), `vite build` (`@sveltejs/adapter-vercel`), and HTTP `200` verification across all deployed routes (`https://web-console-ecru.vercel.app`).
- **Status:** Implemented & Deployed Live (`https://web-console-ecru.vercel.app`)
- **Known risks:** Standalone simulation engine runs client-side unless pointed at a locally hosted `civitas-api-server` instance.

### TASK-011: Pluggable Governance, Challenges, Checkpoints, Ecosystem Adapters & MCP Server
- **Objective:** Add pluggable `DeliberationMode`, due-process `ChallengeCase` + SoD, `EnvironmentalMetrics`, HMAC-SHA256 `AuditCheckpoint`, `adapters/*`, `apps/civitas-mcp`, and concurrent settlement race tests.
- **Implementation scope:** `civitas-domain`, `civitas-policy`, `civitas-audit`, `civitas-workflow`, `apps/api-server`, `adapters/{ai-providers,finance,procurement}`, `apps/civitas-mcp`.
- **Status:** Tested (on GitHub Actions CI `49236941681`)

### TASK-012: Rust WASM Core, Unified Three.js + Sculta-3D Game, Window/Modal System & `sandikodev` Agent Factory
- **Objective:** Compile deterministic Rust governance core to WebAssembly (`crates/civitas-wasm`), build 10 procedural `.glb` buildings/landmarks via `sculta-3d`, unify Isometric Governor & Street 3D Citizen cameras in Three.js, replace blocking full-screen drawer with draggable/snapping Windows + 7 strict Modals, and document/automate the live `tmux` multi-agent cross-check pipeline.
- **Implementation scope:** `crates/civitas-wasm`, `assets/3d/*`, `apps/web-console/src/lib/{three,ui}`, `apps/web-console/src/routes/+page.svelte`, `docs/sandikodev/*`, `tools/factory/*`.
- **Tests:** Locally verified `cargo fmt --check`, `bun test` (`29/29` pass, `135` assertions), `svelte-check` (`0` errors, `0` warnings), `vite build`, GLB asset gate (`10` models, `487.7 KB`), and Playwright multi-viewport Chromium gate (`1280x800`, `1024x768`, `390x844` — `0` errors/overlaps). CI push run verifies `rust-check-and-test`, `wasm-build`, `postgres-schema-check`, and `web-console-check`.
- **Status:** Tested locally + CI verification triggered on push
