# CIVITAS Project Status

**Last Updated:** 2026-12-14  
**Repository:** `https://github.com/sandikodev/civitas`  
**Current Phase:** Phases 0–2, 4 & 5 Core Framework Tested on GitHub Actions CI (`49228708816`); Phase 3 OIDC/SQLx & Phase 6 SvelteKit UI Next  
**Detailed Status Report:** [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md)

## Quick Summary

- **Consumable Rust Framework & Virtual Governance Engine:**
  - `crates/civitas`: Top-level facade (`GovernanceWorld` + `prelude`) consumable by any Rust application or simulation.
  - `crates/civitas-domain`, `crates/civitas-policy`, `crates/civitas-audit`, `crates/civitas-budget` (double-entry accounting), `crates/civitas-workflow` (full 18-stage lifecycle), `crates/civitas-agent-runtime` (Phase 5 `ModelProvider`, `AgentRegistry`, execution budgets, allowlisted tools).
  - `apps/api-server`: Versioned `/api/v1/*` Axum REST server + `/api/v1/openapi.json` spec.
  - `apps/simulation`: Reproducible `civitas-sim` CLI executing `fixtures/public_works_scenario.json` (10 projects, 3 budget sources, 15 contractors, 5 AI agents, 3 human officials, 1 audit team + adversarial checks).
- **Verified CI Status (`49228708816`):**
  - `rust-check-and-test`: `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test --workspace` (`18 passed; 0 failed`), and `civitas-sim` CLI (`10` projects, `132` hash-chained audit events, `trial_balance_net_idr: 0`) all **passed**.
  - `postgres-schema-check`: PostgreSQL 16 service verified `migrations/0001_initial_schema.sql` & `migrations/0002_full_lifecycle_and_ledger.sql` and `CHECK` constraints **passed**.
- **Pending:** `sqlx` PostgreSQL repository implementation (`TASK-007`), OIDC/JWT auth (`Phase 3`), external live LLM HTTP provider adapters, and SvelteKit UI consoles (`Phase 6`).
