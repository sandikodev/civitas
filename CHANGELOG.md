# Changelog

All notable changes to CIVITAS will be documented in this file.

## [Unreleased]
### Added
- Consumable Rust governance framework facade (`crates/civitas` with `GovernanceWorld` and `prelude`), double-entry accounting ledger (`crates/civitas-budget`), scoped AI agent runtime (`crates/civitas-agent-runtime` with `ModelProvider`, `AgentRegistry`, execution budgets, and allowlisted tools), 18-stage workflow & institutional memory (`CommunityReport`, `OutcomeEvaluation`, `Asset`, `MaintenanceRecord`, `AuditFinding`), SQL migration `0002_full_lifecycle_and_ledger.sql`, `/api/v1/openapi.json`, 10-project/3-budget/15-vendor/5-agent dataset (`fixtures/public_works_scenario.json`), and runnable `civitas-sim` CLI (`apps/simulation`).
- PostgreSQL 16 schema & constraint verification job (`postgres-schema-check`) in `.github/workflows/ci.yml`.
- Visual assets & community showcase (`assets/images/civitas-banner.jpg`, `assets/images/civitas-emblem.jpg`, `assets/images/civitas-mascot.jpg`, `assets/images/civitas-architecture.jpg`, `assets/gifs/civitas-demo.gif`), `docs/MEMES_AND_SATIRE.md`, GitHub issue/PR templates (`.github/ISSUE_TEMPLATE/*`, `.github/PULL_REQUEST_TEMPLATE.md`), and upgraded `README.md`.
- Project initiation & OSS community files (`README.md`, `PROJECT_CONTEXT.md`, `AGENTS.md`, `LICENSE`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `ROADMAP.md`, `TASKS.md`, `PROJECT_STATUS.md`, `CHANGELOG.md`, `SECURITY.md`, `docs/README.md`, `docs/MANIFESTO.md`, `docs/GETTING_STARTED.md`, `docs/HOW_IT_WORKS.md`, `docs/GLOSSARY.md`, `docs/FAQ.md`, `docs/KNOWN_LIMITATIONS.md`, `docs/OPEN_QUESTIONS.md`, `docs/rfcs/0000-template.md`).
- Technical contracts & engineering guides (`docs/architecture/POLICY_CATALOG.md`, `docs/architecture/API_CONTRACT.md`, `docs/architecture/DATABASE_SCHEMA.md`, `docs/development/CONVENTIONS.md`, `docs/development/HANDOFF_CHECKLIST.md`).
- Primary-source Indonesian institutional and regulatory research (`docs/research/*`, including `Perpres 46/2025`, `Permenkomdigi 6/2025`, `Peraturan BPS 6/2025`, `PP 28/2025`, `POJK 27/2024`, `POJK 23/2025`, and `BI Proyek Garuda`).
- Core domain model, system architecture, product simulation scenario, testing strategy, security documentation (`docs/security/*`), and Architecture Decision Records (`ADR-001` through `ADR-012`).
- PostgreSQL 16 target schema migration (`migrations/0001_initial_schema.sql`), `docker-compose.yml`, and GitHub Actions CI workflow (`.github/workflows/ci.yml`).
- Initial Rust modular monolith workspace (`crates/civitas-domain`, `crates/civitas-policy`, `crates/civitas-audit`, `crates/civitas-workflow`, `apps/api-server`) implementing the Step 6 vertical slice, three-way matching hold flow, idempotent settlement, SHA-256 audit hash chaining, and automated test suites (formatted via `cargo fmt`; compilation/test execution blocked on host `gcc`/`libc6-dev`).
