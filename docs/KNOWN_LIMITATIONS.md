# Known Limitations

This file records verified technical, environmental, and institutional limitations as of the current project state. No limitation is concealed or treated as resolved until verified.

---

## 1. Environment, C Linker, & Database Persistence
- **No C compiler / `libc6-dev` in current execution environment:** `dpkg -l gcc libc6-dev build-essential` confirmed that `gcc` and `libc6-dev` (`crt1.o`, `libc.so`) are not installed in this container, and `/home/dev/.cargo` is read-only inside the sandbox.
- **Impact on Rust Verification:** `cargo fmt --check` succeeded (exit code 0), **but** `cargo check --offline --all-targets`, `cargo clippy`, and `cargo test` are currently **Blocked** because Cargo requires a C linker (`cc` + `libc6-dev`) to compile host `build.rs` scripts and proc-macro crates (`proc-macro2`, `quote`, `serde_core`, `libc`). Therefore, the Rust workspace and tests are **Implemented (uncompiled/untested pending `build-essential`/`libc6-dev`)**, not yet verified via `cargo test`.
- **No PostgreSQL server or Docker daemon in current sandbox:** Inside the active execution environment (`/home/dev/project/civitas`), `psql` is not installed, `docker` cannot reach `/var/run/docker.sock`, and `sqlx` is not cached in the offline Cargo registry.
- **Impact on Persistence:** PostgreSQL migrations (`migrations/0001_initial_schema.sql`) and `docker-compose.yml` are authored as target specifications, while the initial Rust vertical slice uses a `CivitasRepository` trait backed by a durable transactional local file store (`LocalFileRepository`) and an in-memory test store. Live PostgreSQL integration tests remain `Blocked` until executed in an environment with PostgreSQL and network/crate access.

## 2. AI Agent Runtime Deferred
- **No live LLM integration yet:** Per Section 21 Step 5 ("Do not build the entire AI agent runtime before this foundation works"), the first vertical slice demonstrates deterministic policy, authorization, workflow state transitions, and human approvals without invoking live LLMs. Agent identities and scopes are modeled and enforced deterministically in the policy layer.

## 3. Audit Tamper-Evidence Scope
- **Single-node hash chaining:** Initial audit events include deterministic SHA-256 hash chaining (`prev_hash` -> `event_hash`). As noted in Section 11.1 of `MASTER_PROMPT.md`, a hash chain stored in the same database or file store as the application does **not** protect against an administrator or attacker who can rewrite the entire store. External signed checkpoints / WORM publication are deferred to later phases.

## 4. Regulatory & Institutional Verification Gaps
- **Subordinate LKPP / technical regulations:** Primary statute identifiers and effective dates for Perpres 46/2025, Permenkomdigi 6/2025, Perpres 16/2018, Perpres 95/2018, Perpres 132/2022, Perpres 82/2023, UU 17/2003, UU 1/2004, PP 12/2019, UU 15/2004, PP 60/2008, UU 14/2008, UU 27/2022, UU 1/2024 (ITE), and PP 71/2019 were verified via web search summaries referencing official portals (`bpk.go.id`, `peraturan.go.id`, `lkpp.go.id`, `inaproc.id`, `komdigi.go.id`, `menpan.go.id`). However, clause-by-clause full PDF text of subordinate Peraturan/Keputusan Kepala LKPP (e.g., E-Katalog v6 technical rules) and detailed annexes of Permenkomdigi 6/2025 were not downloaded or read verbatim inside the offline sandbox.

## 5. Authentication Mechanism in Vertical Slice
- **Simulated explicit actor context vs full OIDC/JWT IdP:** The initial vertical slice models explicit typed `ActorContext` (human & agent identities, roles, scopes, expiry, revocation) enforced server-side in domain/policy layers, rather than integrating a full external OIDC/PKI/BSrE digital signature provider. Production-grade cryptographic authentication (JWT/OIDC/mTLS/digital signatures) is tracked for Phase 3.

## 6. Simplified Double-Entry Ledger in Vertical Slice
- The initial vertical slice models budget reservation, commitment, invoice matching, and simulated settlement with exact integer IDR amounts and idempotency keys. Full multi-account double-entry journal posting and automated trial-balance reconciliation are scoped for Phase 4.
