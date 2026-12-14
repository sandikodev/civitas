<div align="center">

<img src="assets/images/civitas-banner.jpg" alt="CIVITAS — Programmable Governance Built in Rust" width="100%" />

# CIVITAS

### *Civilization is a protocol. Humanity is the runtime.*

[![CIVITAS CI](https://github.com/sandikodev/civitas/actions/workflows/ci.yml/badge.svg)](https://github.com/sandikodev/civitas/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![Rust](https://img.shields.io/badge/Rust-2024%20Edition-E4572E.svg?logo=rust)](Cargo.toml)
[![Floating Point Money](https://img.shields.io/badge/Floats%20in%20Money-0-34D399.svg)](docs/decisions/ADR-007-financial-representation.md)
[![Blockchain](https://img.shields.io/badge/Blockchain-0%25%20(Deferred)-94A3B8.svg)](docs/decisions/ADR-010-blockchain-deferral.md)
[![Human Integrity](https://img.shields.io/badge/Integrity-Runtime%20Required-D4A853.svg)](docs/MEMES_AND_SATIRE.md)
[![Live Web Console](https://img.shields.io/badge/Live%20Demo-Vercel-000000.svg?logo=vercel)](https://web-console-ecru.vercel.app)
[![Phase](https://img.shields.io/badge/Status-Full%20Framework%20%2B%20SvelteKit%20Console-38BDF8.svg)](PROJECT_STATUS.md)

**The meme is fictional. The engineering is real. The principles are not negotiable.**

[Live Vercel Console](https://web-console-ecru.vercel.app) · [Manifesto](docs/MANIFESTO.md) · [How It Works](docs/HOW_IT_WORKS.md) · [Getting Started](docs/GETTING_STARTED.md) · [Hall of Governance Bugs](docs/MEMES_AND_SATIRE.md) · [Docs Hub](docs/README.md) · [Contributing](CONTRIBUTING.md)

</div>

---

## Wait—What Is This Repository?

**CIVITAS** started as a programmer joke (*"what if we rewrote government, constitutions, and public budgets in Rust so corruption fails to compile?"*) and evolved into a serious open-source **programmable governance laboratory** (**CIVITAS Public Works Simulator**).

- **On the surface:** Satire, compiler errors for civic life, and programmer humor (`error[E0425]: cannot find integrity in government.rs`).
- **Under the hood:** A strict Rust modular monolith enforcing deterministic policies, integer-only accounting, **Separation of Duties**, **Three-Way Invoice Matching**, hash-chained audit logs, and deliberate privacy-safe public transparency.

> **Core Design Thesis:**  
> *Do not expect every human to be virtuous for the system to function well. Build a system that continues to function properly even when its users are not always virtuous—while preserving human authority, due process, and freedom.*

---

## Official Fictional Protocol Crest & Mascot

<table>
  <tr>
    <td align="center" width="50%">
      <img src="assets/images/civitas-emblem.jpg" alt="CIVITAS Protocol Fictional Crest" width="320" />
      <br />
      <b>CIVITAS Protocol Seal (Fictional Art)</b>
      <br />
      <sub>Scales + Rust gear, open audit ledger, hash-chain links, civic pillars, and <i>"CARGO TEST --ALL"</i>. Fictional project artwork—never a real state emblem.</sub>
    </td>
    <td align="center" width="50%">
      <img src="assets/images/civitas-mascot.jpg" alt="Pak Verifikator Ferris Mascot" width="320" />
      <br />
      <b>Mas Ferris — Inspector of Public Works</b>
      <br />
      <sub>Equipped with a batik-trimmed safety vest, magnifying glass, and an <code>ON HOLD</code> stamp. Refuses to pay invoices until physical delivery is independently verified.</sub>
    </td>
  </tr>
</table>

---

## Live Simulation Preview

<div align="center">
  <img src="assets/gifs/civitas-demo.gif" alt="CIVITAS Terminal Simulation Demo" width="760" />
</div>

```text
$ cargo test --workspace --civilization

test governance::separation_of_duties ... ok
test financial::exact_integer_idr_only ... ok
test matching::mismatch_triggers_reviewable_on_hold ... ok
test security::agent_cannot_approve_payment ... ok
test audit::sha256_hash_chain_verified ... ok

error[E0425]: cannot find `integrity` in `government.rs`
note: `cargo test` might pass. Democracy still needs human runtime validation.
```

---

## System Architecture (4 Defense Layers)

<div align="center">
  <img src="assets/images/civitas-architecture.jpg" alt="CIVITAS 4-Layer Architecture Diagram" width="100%" />
</div>

### End-to-End Public Works Vertical Slice

```mermaid
flowchart LR
    P["1. Proposal"] --> R["2. Human Review"]
    R --> B["3. Budget Reserve"]
    B --> V["4. Vendor Select"]
    V --> C["5. Contract & PO"]
    C --> D["6. Delivery Proof"]
    D --> I["7. Independent Verify"]
    I --> M{"8. Three-Way Match"}
    M -->|"Exact Match"| A["9. Human Payment Approval"]
    M -->|"Mismatch / Missing"| H["OnHold + ReviewCase"]
    H -->|"Human Resolves"| I
    A --> S["10. Idempotent Settlement"]
```

---

## The Hall of Governance Bugs (Sample)

| Compiler / Runtime Failure | Real-World Governance Failure | CIVITAS Control |
|---|---|---|
| `unsafe { power() }` | Unchecked official discretion | Every mutation gated by deterministic `PolicyEngine` |
| `memory leak` | Budget vanishes without verified assets | Checked `i64` IDR `Money` + `BudgetSource` ceilings |
| `double free()` | Duplicate invoices or double-click settlement | Unique `(contract_id, invoice_no)` + `idempotency_key` |
| `use-after-free` | Expired or revoked actor/agent credentials | `ActorContext::is_active_at(now)` enforced server-side |
| `breaking change` | Retroactive rule edits hiding bad approvals | Immutable `PolicyVersion` pinned to every `PolicyDecision` |

See the full Rosetta Stone in [docs/MEMES_AND_SATIRE.md](docs/MEMES_AND_SATIRE.md).

---

## Explicit Boundaries & Non-Goals

CIVITAS is an **open-source research and engineering simulator** using **synthetic `IDR` data only**. It is **not**:
- A government, political party, constitution, or legal authority.
- A cryptocurrency, tokenomics project, or proprietary blockchain ([ADR-010](docs/decisions/ADR-010-blockchain-deferral.md)).
- A social credit or citizen reputation scoring system.
- Connected to any live government treasury (`SPAN`/`SAKTI`/`SIPD`), procurement (`SPSE`/`E-Katalog`), or civil registry (`Dukcapil`).

---

## AI-Agent & Community Experiments Welcome!

Want to drop a hilarious civic-tech metaphor, an adversarial prompt-injection fixture, a new Rust invariant test, or even an AI-assisted prototype? **You are welcome here**, provided your PR obeys the non-negotiables in [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md):
1. Zero floats in money (`Money` is exact `i64` IDR).
2. Zero bypasses around `PolicyEngine`, Separation of Duties, or `AuditEvent` logging.
3. Zero fabricated test claims or real PII.

Use our [Satire & Experiment Issue Template](.github/ISSUE_TEMPLATE/satire_and_experiment.md) or [Governance Invariant Template](.github/ISSUE_TEMPLATE/governance_invariant.md)!

---

## Repository & Documentation Map

- **Start Here:** [docs/README.md](docs/README.md) · [docs/MANIFESTO.md](docs/MANIFESTO.md) · [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md) · [docs/GETTING_STARTED.md](docs/GETTING_STARTED.md) · [docs/FAQ.md](docs/FAQ.md) · [docs/GLOSSARY.md](docs/GLOSSARY.md)
- **Constitution & Context:** [MASTER_PROMPT.md](MASTER_PROMPT.md) · [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) · [AGENTS.md](AGENTS.md)
- **Architecture & Contracts:** [Architecture](docs/architecture/ARCHITECTURE.md) · [Domain Model](docs/domain/DOMAIN_MODEL.md) · [Policy Catalog](docs/architecture/POLICY_CATALOG.md) · [API Contract](docs/architecture/API_CONTRACT.md) · [Database Schema](docs/architecture/DATABASE_SCHEMA.md) · [ADRs](docs/decisions/)
- **Security & Research:** [Threat Model](docs/security/THREAT_MODEL.md) · [Trust Boundaries](docs/security/TRUST_BOUNDARIES.md) · [Agent Security](docs/security/AGENT_SECURITY.md) · [Data Classification](docs/security/DATA_CLASSIFICATION.md) · [Indonesian Research](docs/research/)
- **Live Project Tracking:** [PROJECT_STATUS.md](PROJECT_STATUS.md) · [TASKS.md](TASKS.md) · [ROADMAP.md](ROADMAP.md) · [KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) · [OPEN_QUESTIONS.md](docs/OPEN_QUESTIONS.md)

---

## Quickstart: Run the Framework & Simulator

```bash
# Run all unit, invariant, double-entry ledger, agent-runtime, API, and 10-project simulation tests
cargo test --workspace

# Run the reproducible 10-project Public Works Simulator CLI
cargo run -p civitas-sim -- fixtures/public_works_scenario.json

# Start the HTTP API server (/api/v1/* + /api/v1/openapi.json)
cargo run -p civitas-api-server

# Start the JSON-RPC 2.0 MCP server (stdio, allowlisted tools only)
cargo run -p civitas-mcp

# Launch or explore the Phase 6 SvelteKit + TypeScript Console (live on Vercel)
# https://web-console-ecru.vercel.app
cd apps/web-console && bun install && bun run dev
```

Consume CIVITAS directly as a Rust governance framework (`crates/civitas`):

```rust
use civitas::prelude::*;

let world = GovernanceWorld::in_memory();
assert_eq!(world.workflow().trial_balance_net().unwrap(), 0);
```

---

## Live Deployment & Build Status

- **Live Web Console (Vercel — `sandikodev`):** **[https://web-console-ecru.vercel.app](https://web-console-ecru.vercel.app)** — Interactive Public Explorer (OCDS 1.1 + zero-PII reports), Operator Console (MultiSig quorum voting, 3-Way Match `OnHold` resolution, Due-Process Challenges), Auditor Console (live SHA-256 chain & tamper detector + double-entry ledger), and Adversarial Lab (`svelte-check` 0 errors, `vite build` & HTTP 200 verified).
- **Ecosystem Crates & Adapters:** `crates/civitas` (facade), `crates/civitas-postgres` (ACID `sqlx` repository + relational `audit_events`/`outbox_events`), `adapters/ai-providers`, `adapters/procurement` (OCDS 1.1 + SIRUP refs), `adapters/finance` (SIPD/SAKTI & Digital Rupiah stubs), and `apps/civitas-mcp` (MCP stdio server).
- **Local Build Container:** `cargo fmt --check`, `svelte-check`, and `vite build` run cleanly locally; Rust compilation/tests and PostgreSQL 16 integration (`crates/civitas-postgres`) are verified via GitHub Actions CI (`ubuntu-latest`). See [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md).
