# Problem Definition

**Document Status:** Initial Discovery Artifact (Phase 0)  
**Grounded In:** [MASTER_PROMPT.md](../../MASTER_PROMPT.md) Sections 1, 2, 3, 5

---

## 1. Concise Project Definition

CIVITAS is an open-source research and engineering initiative building a **programmable governance infrastructure** tested through an initial laboratory: the **CIVITAS Public Works Simulator**. Its core objective is to link public decisions, budgets, procurement, execution, independent verification, settlement, and institutional memory through explicit deterministic rules, least-privilege authorization, separation of duties, and traceable audit trails—while confining AI agents to bounded operational assistance under meaningful human authority.

## 2. Core Problem Hypothesis

> *"Public institutions process decisions, money, resources, and human needs through interconnected but potentially inconsistent workflows. CIVITAS explores an AI-operated system that connects these workflows, enforces explicit rules, reduces unnecessary human discretion, and makes consequential actions traceable and contestable."*  
> — `MASTER_PROMPT.md`, Section 5

**Epistemic Classification:** This statement is a **working hypothesis** to be tested empirically through institutional research and simulation, **not** an assertion that all public institutions share identical weaknesses or that software automation alone resolves governance challenges.

---

## 3. Separation of Facts, Hypotheses, Assumptions, and Open Questions

### Verified Facts (Institutional & Technical Baseline)
1. Indonesian public procurement and financial administration span multiple distinct legal instruments and digital platforms (e.g., LKPP/INAPROC/SPSE/SiRUP/E-Katalog for procurement; SIPD/SAKTI/SPAN for budgeting/treasury; BPK/APIP/SPIP for audit/internal control).
2. Under Perpres No. 16 Tahun 2018 and Perpres No. 46 Tahun 2025, procurement responsibilities are legally separated across distinct statutory roles (`PA/KPA`, `PPK`, `Pejabat Pengadaan`, `Pokja Pemilihan`, `UKPBJ`, `Penyedia`).
3. Under UU No. 14 Tahun 2008 (KIP) and UU No. 27 Tahun 2022 (PDP), public bodies must balance proactive public disclosure of budgets and policies against strict protection of personal data.
4. Under deterministic software engineering principles, LLMs are probabilistic text/tool predictors and cannot safely enforce security, authorization, or accounting invariants.

### Design Hypotheses (To Validate in Simulation)
1. **End-to-End Traceability Hypothesis:** Linking every downstream obligation (contract, PO, delivery receipt, invoice, payment) to verified upstream records and policy versions reduces undetected financial leakage and unexplained holds.
2. **Bounded Agent Hypothesis:** Narrowly scoped AI agents (Class 1 read-only / Class 2 conditional workflow actions) can reduce administrative friction (checking completeness, comparing bids, flagging anomalies) without weakening separation of duties or human accountability.
3. **Reviewable Hold Hypothesis:** Routing missing or inconsistent evidence to explicit, inspectable `OnHold` / `ReviewCase` states improves due process and auditability compared to silent failures or ad-hoc manual overrides.

### Explicit Design Assumptions
1. **Synthetic Simulator Scope:** All initial projects, budgets (`IDR`), contractors, officials, and audit events are synthetic test data; no real funds or citizen records are processed.
2. **Modular Monolith Sufficiency:** A single-deployment Rust modular monolith with strict crate boundaries provides sufficient isolation for the simulator without microservices overhead.
3. **Human Legitimacy Assumption:** Institutional rules, policy updates, contract awards, and payment releases require authorized human sign-off; AI never holds sovereign decision authority.

### Open Questions
Tracked in [docs/OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

---

## 4. Scope and Explicit Non-Goals

### In Scope (Initial MVP Laboratory)
- 18-stage public-works lifecycle (starting with the 10-step first vertical slice).
- Deterministic policy engine evaluating actor, role, scope, expiry/revocation, budget, evidence, and separation-of-duties constraints.
- Three-way invoice matching (PO/Contract vs. Verified Delivery Receipt vs. Invoice) with reviewable hold states.
- Tamper-evident structured audit logging.
- Three role-scoped UIs (Operator, Auditor, Public Explorer with strict public projection).

### Explicitly Out of Scope (Deferred / Prohibited)
- Native cryptocurrency, tokenomics, or proprietary blockchain.
- Autonomous lawmaking, AI judges, or automated punitive action.
- Social credit scoring, citizen profiling, or universal biometric identity.
- Unrestricted autonomous financial disbursements.
- Direct integration with production government systems (SPSE, SAKTI, SPAN, SIPD, IKD).
