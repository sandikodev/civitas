# Known Limitations

This file records verified technical, environmental, and institutional limitations as of the current project state. No limitation is concealed or treated as resolved until verified.

---

## 1. Environment, C Linker, & Database Persistence
- **No C compiler / `libc6-dev` in local container:** `dpkg -l gcc libc6-dev build-essential` confirmed that `gcc` and `libc6-dev` (`crt1.o`, `libc.so`) are not installed in the local sandbox container, and `/home/dev/.cargo` is read-only inside the sandbox.
- **Impact on Rust Verification:** Locally, `cargo fmt --check` succeeds while `cargo check`/`clippy`/`test` are blocked on the missing host C linker. **However**, GitHub Actions CI (`ubuntu-latest`, run `49228708816`) successfully executed `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test --workspace` (`18 passed; 0 failed`), and `civitas-sim` CLI.
- **No PostgreSQL server or Docker daemon in local sandbox:** Inside the active execution environment (`/home/dev/project/civitas`), `psql` is not installed, `docker` cannot reach `/var/run/docker.sock`, and `sqlx` is not cached in the offline Cargo registry.
- **Impact on Persistence:** SQL migrations (`migrations/0001_initial_schema.sql`, `migrations/0002_full_lifecycle_and_ledger.sql`, `migrations/0003_runtime_snapshot_and_governance.sql`) and `crates/civitas-postgres` (`PostgresRepository` via `sqlx`) are implemented and wired into GitHub Actions CI (`postgres-schema-check`), while local unit/CLI testing continues to support `LocalFileRepository` and `InMemoryRepository`.

## 2. AI Agent Runtime Status
- **Deterministic & Adversarial Agent Core Implemented (`crates/civitas-agent-runtime`):** `AgentRegistry`, `ExecutionBudget`, allowlisted `ToolRegistry`, and `ModelProvider` abstraction are implemented and verified with `DeterministicModelProvider` + prompt-injection/revocation/outage tests. External live HTTP LLM adapters (OpenAI/Gemini/Anthropic) remain deferred to avoid API key dependencies in core testing.

## 3. Audit Tamper-Evidence Scope
- **Single-node hash chaining & HMAC checkpoints:** Audit events include deterministic SHA-256 hash chaining (`prev_hash` -> `event_hash`) plus `AuditCheckpoint` (RFC 2104 HMAC-SHA256 external checkpoint export via `export_audit_checkpoint` / `/api/v1/audit/checkpoint`, `ADR-006`). External WORM/object-lock archival publishing remains a deployment-level responsibility of the host operator.

## 4. Regulatory & Institutional Verification Gaps
- **Subordinate LKPP / technical regulations:** Primary statute identifiers and effective dates for Perpres 46/2025, Permenkomdigi 6/2025, Perpres 16/2018, Perpres 95/2018, Perpres 132/2022, Perpres 82/2023, UU 17/2003, UU 1/2004, PP 12/2019, UU 15/2004, PP 60/2008, UU 14/2008, UU 27/2022, UU 1/2024 (ITE), and PP 71/2019 were verified via web search summaries referencing official portals (`bpk.go.id`, `peraturan.go.id`, `lkpp.go.id`, `inaproc.id`, `komdigi.go.id`, `menpan.go.id`). However, clause-by-clause full PDF text of subordinate Peraturan/Keputusan Kepala LKPP (e.g., E-Katalog v6 technical rules) and detailed annexes of Permenkomdigi 6/2025 were not downloaded or read verbatim inside the offline sandbox.

## 5. Authentication Mechanism in Vertical Slice
- **Simulated explicit actor context vs full OIDC/JWT IdP:** The initial vertical slice models explicit typed `ActorContext` (human & agent identities, roles, scopes, expiry, revocation) enforced server-side in domain/policy layers, rather than integrating a full external OIDC/PKI/BSrE digital signature provider. Production-grade cryptographic authentication (JWT/OIDC/mTLS/digital signatures) is tracked for Phase 3.

## 6. Double-Entry Ledger Parity
- `crates/civitas-budget` implements balanced double-entry journal postings (`BudgetAppropriation`, `EncumbranceReserved`, `AccountsPayable`, `TreasuryDisbursed`) and reversal entries integrated into `WorkflowService` (`trial_balance_net() == 0`). Persisting ledger entries directly into PostgreSQL via `sqlx` awaits `TASK-007`.

## 7. 3D Asset Toolchain, Browser Engine & Host MCP Observations
- **No `blender` binary on host:** `sculta-3d@0.4.6` runs natively via WASM/Node with zero GPU to build watertight `.glb` and `.blend` archives (`assets/3d/recipes/*.sculta` -> `apps/web-console/static/models/*.glb`) plus `@gltf-transform/cli@4.5.1` optimization; interactive Blender artist passes would require installing `blender` on the host.
- **Rust WASM + TypeScript simulation mirror:** `CivitasWasmEngine` (`crates/civitas-wasm`) boots in browser memory and executes authoritative policy/SoD/audit transitions (`WASM` badge + `Rust WASM (N events)` counter), while the local TS simulation (`simulation.ts`) continues rendering district spatial map coordinates until spatial coordinates migrate directly into `civitas-wasm`.
- **Browser verification tooling:** `"obscura"` MCP server is not installed on this host; headless browser verification runs via Playwright Chromium (`chromium` + local `chrome-deps`) in `tools/factory/playwright_gate.py`.
