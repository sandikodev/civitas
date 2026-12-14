# CIVITAS Documentation Hub

Welcome to the CIVITAS documentation. Whether you arrived here out of curiosity about *"rewriting governance in Rust"*, to audit the security model, to study Indonesian public procurement workflows, or to write code—start with the path that matches your goal.

---

## Choose Your Reading Path

### 1. "I want the big picture & philosophy first"
1. [MANIFESTO.md](MANIFESTO.md) — Why CIVITAS exists, what it refuses to build, and *"Humanity is still in beta."*
2. [HOW_IT_WORKS.md](HOW_IT_WORKS.md) — Plain-language walkthrough of how a simulated public drainage project moves from proposal to payment without blind trust.
3. [FAQ.md](FAQ.md) — Straight answers to common misconceptions (governments, AI, crypto, privacy).
4. [GLOSSARY.md](GLOSSARY.md) — Plain definitions of Indonesian governance terms (`PA/KPA`, `PPK`, `SPBE`) and engineering terms (`Three-Way Match`, `SoD`, `Hash Chain`).
5. [MEMES_AND_SATIRE.md](MEMES_AND_SATIRE.md) — *The Hall of Governance Bugs*: how programmer satire (`E0425: cannot find integrity`, `unsafe { power() }`) maps to real Rust controls.

### 2. "I am a Rust / Systems Engineer or AI Coding Agent"
1. [AGENTS.md](../AGENTS.md) — Mandatory agent/developer rules, invariants, and crate boundaries.
2. [GETTING_STARTED.md](GETTING_STARTED.md) — Prerequisites, running tests, starting `civitas-api-server`, and walking the API end-to-end with `curl`.
3. [architecture/ARCHITECTURE.md](architecture/ARCHITECTURE.md) — System context diagram, crate structure, policy boundary.
4. [domain/DOMAIN_MODEL.md](domain/DOMAIN_MODEL.md) — Strongly typed IDs, exact integer `Money`, and `ProjectState` state machine.
5. [architecture/API_CONTRACT.md](architecture/API_CONTRACT.md) & [architecture/DATABASE_SCHEMA.md](architecture/DATABASE_SCHEMA.md) — HTTP endpoints and PostgreSQL schema.
6. [development/CONVENTIONS.md](development/CONVENTIONS.md) & [development/TESTING_STRATEGY.md](development/TESTING_STRATEGY.md).

### 3. "I am a Security Reviewer / Adversarial Tester"
1. [security/THREAT_MODEL.md](security/THREAT_MODEL.md) — 13 threat vectors (`T-01`–`T-13`), including DBA compromise and prompt injection.
2. [security/TRUST_BOUNDARIES.md](security/TRUST_BOUNDARIES.md) — Trust zones from untrusted public/LLM inputs to deterministic policy core.
3. [security/AGENT_SECURITY.md](security/AGENT_SECURITY.md) — Class 1–4 restrictions and prompt-injection defenses.
4. [security/DATA_CLASSIFICATION.md](security/DATA_CLASSIFICATION.md) — `PUBLIC` vs `INTERNAL` vs `CONFIDENTIAL/PII` vs `RESTRICTED` (`UU KIP` & `UU PDP`).
5. [architecture/POLICY_CATALOG.md](architecture/POLICY_CATALOG.md) — Complete deterministic evaluation order and reason codes.
6. [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) — Explicit unmitigated gaps and current environment blockers.

### 4. "I am a Policy, Legal, or Governance Researcher"
1. [research/PROBLEM_DEFINITION.md](research/PROBLEM_DEFINITION.md) — Hypotheses vs verified facts vs design assumptions.
2. [research/INDONESIAN_CONTEXT.md](research/INDONESIAN_CONTEXT.md) & [research/EXISTING_SYSTEMS.md](research/EXISTING_SYSTEMS.md) — How CIVITAS relates to `LKPP`/`SPSE`/`SiRUP`/`E-Katalog v6`, `SIPD`/`SAKTI`/`SPAN`, `SPBE`/`INA Digital`, `DTSEN`, and `OSS`.
3. [research/REGULATORY_CONTEXT.md](research/REGULATORY_CONTEXT.md) & [research/RESEARCH_REFERENCES.md](research/RESEARCH_REFERENCES.md) — Primary-source register (`Perpres 46/2025`, `Permenkomdigi 6/2025`, `UU 17/2003`, `UU 15/2004`, `UU 14/2008`, `UU 27/2022`, etc.).
4. [research/FAILURE_MODE_ANALYSIS.md](research/FAILURE_MODE_ANALYSIS.md) — Systematic analysis of 8 institutional failure modes.

### 5. "I want to follow progress, inspect the AI factory workflow, or propose a major design change"
- [sandikodev/AGENTIC_FACTORY_WORKFLOW.md](sandikodev/AGENTIC_FACTORY_WORKFLOW.md) — How `sandikodev` coordinates Claude Opus, Claude Sonnet, Muse, Big-Pickle, Sculta-3D, Playwright, and `tmux` with cross-checked anti-slop gates.
- [sandikodev/UI_SPATIAL_AND_3D_SPEC.md](sandikodev/UI_SPATIAL_AND_3D_SPEC.md) — Complete Modals vs. Draggable Windows vs. Pinned HUD matrix & unified Three.js + Sculta + WASM 3D architecture.
- [PROJECT_STATUS.md](PROJECT_STATUS.md) · [ROADMAP.md](../ROADMAP.md) · [TASKS.md](../TASKS.md) · [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md)
- Architectural Decisions: [decisions/](decisions/) (`ADR-001`–`ADR-012`)
- Design Proposals: [rfcs/0000-template.md](rfcs/0000-template.md)
