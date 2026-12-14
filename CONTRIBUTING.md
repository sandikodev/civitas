# Contributing to CIVITAS

Welcome to CIVITAS! Whether you are a Rust systems engineer, frontend developer, security researcher, public policy analyst, or law student—your perspective helps make public-operations engineering inspectable and accountable.

> *"The meme is fictional. The engineering is real. The principles are not negotiable."*

---

## 1. Before You Start

Please read:
1. [README.md](README.md) & [docs/README.md](docs/README.md) (project map)
2. [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) (why CIVITAS exists and what it is *not*)
3. [MASTER_PROMPT.md](MASTER_PROMPT.md) (engineering standards & scope boundaries)
4. [AGENTS.md](AGENTS.md) & [docs/development/CONVENTIONS.md](docs/development/CONVENTIONS.md) (if writing code)

---

## 2. Ways to Contribute

- **Rust Core & Financial Controls:** State-machine hardening, double-entry ledger modules, PostgreSQL `sqlx` repository, property-based tests.
- **Adversarial & Security Testing:** Prompt-injection payloads, race-condition tests, duplicate/forged evidence scenarios, threat-model critiques ([docs/security/THREAT_MODEL.md](docs/security/THREAT_MODEL.md)).
- **Institutional & Regulatory Research:** Primary-source verification of Indonesian procurement (`LKPP`/`Perpres 46/2025`), `SPBE` (`Permenkomdigi 6/2025`), `UU PDP`, `UU KIP`, or comparative international governance patterns ([docs/research/](docs/research/)).
- **Civic & UX Clarity:** Clear explanations, diagrams, accessibility improvements, and plain-language policy explanations for the Operator, Auditor, and Public Explorer interfaces.

---

## 3. Non-Negotiable Pull Request Rules

1. **Do Not Weaken Invariants:** Never bypass `PolicyEngine`, remove Separation-of-Duties checks, introduce floats for money, or suppress `AuditEvent` logging to make a feature easier.
2. **Test Your Changes:** New behavior requires unit tests plus invariant/adversarial tests covering failure cases.
3. **Verify Formatting and Lints:**
   ```bash
   cargo fmt --check
   cargo clippy --all-targets -- -D warnings
   cargo test --workspace
   ```
4. **Evidence-Only Research Claims:** Any addition to `docs/research/` must cite primary sources (`bpk.go.id`, `peraturan.go.id`, `lkpp.go.id`, official portals) with effective date, access date, and explicit uncertainty notes. Never fabricate citations.
5. **Major Design Changes Need an RFC or ADR:** Before introducing new dependencies, databases, or architectural shifts, open an RFC using [docs/rfcs/0000-template.md](docs/rfcs/0000-template.md) or propose an ADR in [docs/decisions/](docs/decisions/).
6. **Keep Project Status Honest:** Update [TASKS.md](TASKS.md), [CHANGELOG.md](CHANGELOG.md), and [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) when completing or changing features.
