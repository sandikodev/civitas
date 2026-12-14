# CIVITAS Project Status

**Last Updated:** 2026-12-14  
**Repository:** `https://github.com/sandikodev/civitas`  
**Live Web Console (Vercel):** **[https://web-console-ecru.vercel.app](https://web-console-ecru.vercel.app)**  
**Current Phase:** Full Multi-Crate Rust Framework, Ecosystem Adapters, MCP Server, `sqlx` PostgreSQL Repository, and Live SvelteKit Web Console  
**Detailed Status Report:** [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md)

## Quick Summary

- **Consumable Rust Framework & Virtual Governance Engine (`14` workspace members):**
  - `crates/civitas`: Top-level facade (`GovernanceWorld` + `prelude`) consumable by any Rust application or virtual world.
  - `crates/civitas-domain`, `crates/civitas-policy`, `crates/civitas-audit` (SHA-256 hash chain + RFC 2104 HMAC-SHA256 `AuditCheckpoint`), `crates/civitas-budget` (double-entry accounting), `crates/civitas-workflow` (18-stage lifecycle, pluggable `DeliberationMode`, `ChallengeCase` due process, `EnvironmentalMetrics`, concurrent settlement guard), `crates/civitas-agent-runtime` (Phase 5 `ModelProvider`, `AgentRegistry`, execution budgets, allowlisted tools), and `crates/civitas-postgres` (ACID `sqlx` repository + relational `audit_events`/`outbox_events`).
  - **Adapters & Servers:** `adapters/ai-providers`, `adapters/procurement` (OCDS 1.1 + Perpres 46/2025 SIRUP ref), `adapters/finance` (SIPD/SAKTI & Proyek Garuda stub), `apps/api-server` (`/api/v1/*` + `/api/v1/openapi.json` + `/api/v1/public/ocds` + `/api/v1/audit/checkpoint`), `apps/civitas-mcp` (JSON-RPC 2.0 stdio MCP server), and `apps/simulation` (`civitas-sim`).
- **Live Phase 6 Web Console (`apps/web-console` on Vercel `sandikodev`):**
  - Deployed to **[https://web-console-ecru.vercel.app](https://web-console-ecru.vercel.app)** (`GET /`, `/public`, `/operator`, `/auditor`, `/lab`, `/civitas-emblem.jpg` all verified HTTP `200`).
  - `bun run check` (`svelte-check` 0 errors, 0 warnings) and `bun run build` (`@sveltejs/adapter-vercel`) verified locally.
- **Verification Posture:**
  - Locally verified: `cargo fmt --check`, `svelte-check`, `vite build`, and live Vercel HTTP `200` checks across all routes.
  - Full Rust compilation, Clippy (`-D warnings`), concurrent settlement invariant tests, live PostgreSQL 16 `sqlx` test, and `web-console-check` run on GitHub Actions CI on push.
