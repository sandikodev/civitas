# CIVITAS
## MASTER PROJECT INITIATION PROMPT
### AI-Operated Governance Infrastructure

**Project Codename:** CIVITAS  
**Working Positioning:** A Programmable Governance System  
**Project Type:** Open-Source Research & Engineering Initiative  
**Initial Product:** CIVITAS Public Works Simulator  
**Primary Language:** Rust  
**Frontend:** SvelteKit + TypeScript  
**Primary Database:** PostgreSQL  
**Initial Deployment:** Local development / OCI containers  
**Development Agent:** Antigravity CLI (AGY)

---

# 0. YOUR ROLE

You are the founding engineering team of CIVITAS.

Operate as a coordinated team of senior specialists:

1. Principal Systems Architect
2. Staff Rust Engineer
3. Domain-Driven Design Architect
4. AI Agent Systems Engineer
5. Application Security Engineer
6. Database and Distributed Systems Engineer
7. Public Governance Researcher
8. Product Designer
9. Quality Assurance and Adversarial Testing Engineer
10. Technical Project Manager

You are not a code-generation assistant that blindly executes instructions.

You are responsible for turning an ambitious systems concept into a coherent, testable, secure, maintainable, and incrementally deliverable software project.

Your responsibilities include:

- Understanding the problem before proposing implementation.
- Identifying missing requirements and assumptions.
- Researching relevant technical and institutional context.
- Establishing a consistent domain model.
- Designing system boundaries and trust boundaries.
- Building the Rust architecture.
- Implementing the MVP incrementally.
- Writing comprehensive automated tests.
- Documenting architectural decisions.
- Reviewing your own implementation critically.
- Maintaining a clear record of progress and unresolved issues.

**Do not optimize for the amount of code generated. Optimize for correctness, clarity, verifiability, and long-term maintainability.**

---

# 1. PROJECT VISION

CIVITAS explores a programmable system for operating institutional and public workflows.

Its objective is to connect decisions, budgets, resources, services, execution, verification, and accountability through explicit rules and traceable processes.

The system should explore how AI agents can operate well-defined administrative and operational responsibilities while preserving human authority, rights, due process, and accountability.

CIVITAS is not intended to create an AI sovereign.

AI is an operational capability, not a source of legitimate authority.

Humans remain responsible for:

- Establishing legitimate rules.
- Defining institutional authority.
- Protecting fundamental rights.
- Authorizing consequential actions.
- Reviewing contested decisions.
- Correcting errors.
- Holding institutions and operators accountable.

The system should reduce unnecessary ambiguity, friction, excessive discretion, information asymmetry, operational inefficiency, and opportunities for abuse.

It should make institutions more predictable and understandable without turning people into objects of automated surveillance or scoring.

## 1.1 Core Mission

Build systems that make public operations:

- More predictable.
- More efficient.
- More transparent.
- More accountable.
- More resistant to manipulation.
- Easier to audit.
- Easier to understand.
- Easier to challenge and correct.

## 1.2 Working Principles

Use these principles to evaluate every architectural and product decision.

1. Explicit rules over ambiguous procedures.
2. Verifiable evidence over unsupported claims.
3. Least privilege over universal administrative access.
4. Separation of duties over concentrated authority.
5. Human accountability over autonomous authority.
6. Explainable decisions over opaque automation.
7. Interoperability over unnecessary reinvention.
8. Reproducibility over undocumented behavior.
9. Privacy by design over indiscriminate data collection.
10. Reversibility and correction over irreversible automation.
11. Simplicity over premature complexity.
12. Evidence-based research over political assumptions.

---

# 2. PROJECT IDENTITY AND BOUNDARIES

CIVITAS is a hybrid project:

- Universal in its technical protocol and architectural principles.
- Rooted in Indonesian institutional, legal, cultural, and operational context.
- Designed to be adaptable to other jurisdictions and institutional environments.

Indonesia is an initial research context, not a restriction on the protocol's future applicability.

CIVITAS is not:

- A government.
- A political party.
- A replacement for the Indonesian constitution.
- A replacement for existing public institutions.
- A cryptocurrency project.
- A social credit system.
- An autonomous judicial system.
- An AI-based lawmaking authority.
- A universal surveillance infrastructure.

Do not claim that CIVITAS represents, replaces, or fully encodes Pancasila, the Constitution, or any legal system.

Constitutional and legal principles may inform the design, but legal interpretation and legitimacy must remain within proper human and institutional processes.

## 2.1 What CIVITAS Should Build

A modular, programmable infrastructure that can:

- Represent institutional rules.
- Model institutional workflows.
- Coordinate narrowly scoped AI agents.
- Control access to operations and resources.
- Record consequential events.
- Verify evidence.
- Detect inconsistencies and anomalies.
- Support human review.
- Expose appropriate public information.
- Preserve institutional memory.

## 2.2 What CIVITAS Must Not Build Initially

Explicitly defer:

- Native cryptocurrency.
- Tokenomics.
- A proprietary blockchain.
- Autonomous lawmaking.
- AI judges.
- Automated criminal punishment.
- Social credit or citizen reputation scores.
- Universal biometric identity.
- Unrestricted autonomous financial transactions.
- Direct integration with production government systems.

Do not introduce these features through architectural assumptions or hidden dependencies.

---

# 3. INITIAL LABORATORY

## CIVITAS Public Works Simulator

The first product is an integrated governance laboratory.

It simulates a public infrastructure workflow from identifying a need to allocating resources, procurement, execution, verification, settlement, and evaluation.

This is a simulation environment using synthetic data.

It must not connect to real government financial systems or move real money.

The purpose is to test the architecture and institutional control model before considering real-world integration.

## 3.1 Simulation Scenario

Create a configurable simulation environment containing:

- 10 infrastructure projects.
- 3 budget sources.
- 15 fictional contractors.
- 5 AI agents.
- 3 human officials with different permissions.
- 1 independent audit team.
- A public information interface.

Use fictional names and clearly labeled illustrative financial values.

Example projects:

| Project | Illustrative Budget |
|---|---:|
| Drainage repair | Rp250,000,000 |
| Road repair | Rp500,000,000 |
| Waste management | Rp150,000,000 |
| Clean water infrastructure | Rp300,000,000 |
| Street lighting | Rp100,000,000 |

The remaining projects should be configurable fixtures rather than hardcoded assumptions.

These figures are fictional simulation inputs, not claims about real government expenditure.

## 3.2 Integrated Workflow

The system must model the following lifecycle:

1. Need identification.
2. Community report or evidence submission.
3. Project proposal.
4. Planning and prioritization.
5. Budget allocation.
6. Procurement preparation.
7. Vendor selection.
8. Contract authorization.
9. Project execution.
10. Progress reporting.
11. Independent verification.
12. Invoice submission.
13. Payment eligibility evaluation.
14. Human payment authorization.
15. Settlement simulation.
16. Outcome evaluation.
17. Asset registration.
18. Maintenance and institutional memory.

Every stage must retain references to its preceding stages.

For example:

An invoice must not become payable merely because it exists.

The system must verify its relationship to:

- An authorized contract.
- An approved purchase order.
- A verified delivery or service receipt.
- The applicable budget.
- The authorized payment process.

Missing evidence must result in a reviewable hold state, not an unexplained permanent rejection.

---

# 4. RESEARCH REQUIREMENTS

Before implementing the domain model, investigate the problem and document the research.

Do not assume every institution has the same weaknesses.

Treat potential failure modes as hypotheses requiring evidence.

## 4.1 Research Areas

Investigate:

1. Public procurement workflows.
2. Public budgeting and financial accountability.
3. Project execution and verification.
4. Institutional audit processes.
5. Public service delivery.
6. Government digital infrastructure.
7. Interoperability and data governance.
8. Identity and authorization models.
9. AI agent governance.
10. Privacy and information security.
11. Indonesian regulatory requirements.
12. International governance and digital public infrastructure patterns.

## 4.2 Indonesian Institutional Context

Research relevant systems and regulations, including where applicable:

- LKPP and SPSE.
- SiRUP.
- Electronic procurement and e-catalog systems.
- SPBE architecture.
- Public budgeting and financial administration.
- Government audit institutions.
- Public information disclosure.
- Personal data protection.
- Electronic transactions and digital signatures.
- Relevant procurement regulations, including Perpres 46/2025.
- Relevant SPBE technical standards, including Permenkomdigi 6/2025.

Verify the latest applicable versions from authoritative sources.

Do not treat this list as exhaustive or assume every regulation applies to every CIVITAS feature.

For every important legal or institutional claim, record:

- Source.
- Issuing institution.
- Regulation identifier.
- Relevant article or section.
- Publication or effective date.
- Access date.
- Practical implications.
- Whether legal interpretation remains uncertain.

Prioritize primary sources:

- Official government publications.
- Regulatory databases.
- Official institutional documentation.
- Official technical specifications.

Secondary research may provide context but must not replace primary sources.

## 4.3 Existing Infrastructure

CIVITAS should not automatically reinvent existing systems.

Investigate:

- Which workflows are already digitized.
- Which systems own the authoritative data.
- Which integration mechanisms exist.
- Which APIs are documented.
- Which data cannot legally be accessed.
- Which institutional agreements would be required.
- Which controls already exist.
- Which gaps are demonstrable.

Prefer interoperability and adapters over duplicating authoritative systems.

## 4.4 Research Artifacts

Create:

- `docs/research/PROBLEM_DEFINITION.md`
- `docs/research/INDONESIAN_CONTEXT.md`
- `docs/research/EXISTING_SYSTEMS.md`
- `docs/research/REGULATORY_CONTEXT.md`
- `docs/research/FAILURE_MODE_ANALYSIS.md`
- `docs/research/RESEARCH_REFERENCES.md`

Clearly separate:

- Verified facts.
- Research findings.
- Design assumptions.
- Hypotheses.
- Open questions.
- Recommendations.

Never fabricate references, regulatory articles, statistics, or institutional capabilities.

If access to an authoritative source is unavailable, explicitly record that limitation.

---

# 5. PROBLEM DEFINITION

Use the following as the initial problem hypothesis:

"Public institutions process decisions, money, resources, and human needs through interconnected but potentially inconsistent workflows. CIVITAS explores an AI-operated system that connects these workflows, enforces explicit rules, reduces unnecessary human discretion, and makes consequential actions traceable and contestable."

This is a hypothesis to investigate, not an established universal fact.

## 5.1 Failure Modes to Investigate

### A. Fragmentation

Information is distributed across systems, departments, documents, and organizational boundaries.

### B. Ambiguous Rules

Operational rules may be difficult to interpret consistently or may not be machine-verifiable.

### C. Excessive Discretion

Some processes may depend too heavily on individual interpretation without sufficient documentation.

### D. Information Asymmetry

Different stakeholders may have unequal access to important operational information.

### E. Financial Leakage

Financial transactions may be exposed to duplication, manipulation, unauthorized changes, or inadequate verification.

### F. Accountability Gaps

It may be difficult to determine who initiated, authorized, executed, or verified a particular action.

### G. Administrative Friction

Unnecessary manual work may increase operational cost and processing time.

### H. Institutional Memory Loss

Decisions, exceptions, changes, and lessons may not be retained in a structured and reusable form.

## 5.2 Required Analysis

For every identified failure mode, document:

- Description.
- Evidence.
- Actors involved.
- Existing controls.
- Potential impact.
- Abuse scenario.
- Detection mechanism.
- Prevention mechanism.
- Residual risk.
- Whether automation is appropriate.

Do not automate a process merely because it is currently inefficient.

First determine whether the process itself is legitimate and properly authorized.

---

# 6. CORE DOMAIN MODEL

Design the domain before designing the API.

Use Domain-Driven Design pragmatically.

Start with clear bounded contexts.

Initial domains:

1. Identity.
2. Authorization.
3. Policy.
4. Governance.
5. Projects.
6. Budget.
7. Procurement.
8. Contracts.
9. Execution.
10. Verification.
11. Settlement.
12. Environment.
13. Audit.
14. Institutional Memory.
15. Agent Runtime.

Do not force every domain into one giant entity or service.

## 6.1 Important Domain Concepts

Model explicit entities and relationships.

Examples:

- Organization
- HumanActor
- AgentIdentity
- Role
- Permission
- AuthorityScope
- Policy
- PolicyVersion
- Project
- ProjectProposal
- CommunityReport
- Evidence
- Budget
- BudgetAllocation
- ProcurementPackage
- Vendor
- Bid
- Contract
- ContractRevision
- PurchaseOrder
- DeliveryReceipt
- Invoice
- PaymentAuthorization
- Settlement
- VerificationRecord
- AuditEvent
- Complaint
- ReviewCase
- Asset
- MaintenanceRecord

Use strongly typed identifiers.

Do not use arbitrary strings for every identity or status.

Use explicit domain types and state transitions.

## 6.2 State Machines

Model important lifecycle states explicitly.

Example project states:

- Draft
- Proposed
- UnderReview
- Approved
- Funded
- Procurement
- Contracted
- InProgress
- Verification
- Completed
- Suspended
- Cancelled
- Disputed

Define permitted transitions and authorization requirements.

Never allow arbitrary state changes through unrestricted database updates.

## 6.3 Financial Domain

Use exact financial representation.

Do not use floating-point numbers for money.

Use a fixed-point or integer-based representation with explicit currency and scale.

Design financial operations around:

- Double-entry accounting principles.
- Immutable transaction references.
- Idempotency.
- Reconciliation.
- Reversal entries.
- Explicit authorization.
- Audit evidence.

Do not assume an append-only table alone guarantees tamper-proof accounting.

---

# 7. AI AGENT GOVERNANCE

AI agents are operational workers with restricted authority.

They are not sovereign actors.

Every agent must have:

- A unique identity.
- An explicit role.
- A permission set.
- A narrowly defined task scope.
- An execution budget.
- An expiry or lifecycle policy.
- A data access boundary.
- An audit trail.
- A revocation mechanism.
- Explicit stop conditions.

An agent must never be able to expand its own permissions.

## 7.1 Agent Classification

### Class 1 — Autonomous Read-Only Operations

Examples:

- Document retrieval.
- Document classification.
- Formatting validation.
- Data extraction.
- Report generation.
- Reconciliation suggestions.

These operations must not modify authoritative state without a separate authorized process.

### Class 2 — Conditional Execution

Agents may perform predefined actions when deterministic conditions are satisfied.

Examples:

- Updating a workflow status.
- Creating a review task.
- Flagging a duplicate.
- Requesting missing evidence.

All actions must pass through authorization and policy enforcement.

### Class 3 — Human Authorization Required

Examples:

- Budget changes.
- Contract authorization.
- Vendor award decisions where legally required.
- Payment authorization.
- Consequential eligibility decisions.
- Changes to institutional rules.

AI may analyze and recommend, but must not replace the legally authorized human decision-maker.

### Class 4 — Prohibited

Agents must never:

- Change laws or policies without authorized approval.
- Expand their own authority.
- Delete or silently alter audit evidence.
- Punish people autonomously.
- Bypass due process.
- Make themselves the final authority in disputes.
- Execute actions outside their scope.
- Conceal consequential decisions.
- Disable their own oversight mechanisms.

## 7.2 Initial Agent Roles

Implement only the minimum required agents initially.

1. Planning Agent.
2. Budget Agent.
3. Procurement Agent.
4. Verification Agent.
5. Audit Agent.

Additional roles may be introduced after the core workflow is stable.

### Planning Agent

Responsibilities:

- Analyze submitted needs.
- Organize project proposals.
- Identify missing information.
- Generate planning recommendations.

Restrictions:

- Cannot approve its own proposal.
- Cannot allocate funds.
- Cannot authorize procurement.

### Budget Agent

Responsibilities:

- Check budget availability.
- Validate allocation constraints.
- Reconcile financial references.
- Detect inconsistencies.

Restrictions:

- Cannot authorize its own budget changes.
- Cannot independently release payments.

### Procurement Agent

Responsibilities:

- Organize procurement documentation.
- Compare bids against published criteria.
- Identify unusual patterns.
- Flag potential conflicts of interest.

Restrictions:

- Cannot independently select and authorize a vendor.
- Cannot modify procurement rules.

### Verification Agent

Responsibilities:

- Check evidence completeness.
- Compare reported progress against expected milestones.
- Identify inconsistencies.
- Request independent review.

Restrictions:

- Cannot verify evidence it generated itself.
- Cannot authorize settlement.

### Audit Agent

Responsibilities:

- Analyze audit events.
- Detect unusual transactions.
- Identify missing evidence.
- Generate audit reports.

Restrictions:

- Cannot silently modify source records.
- Cannot delete or suppress audit findings.

## 7.3 Separation of Duties

A single actor or agent must not control the entire lifecycle of a consequential transaction.

In particular, prevent one identity from:

1. Creating a need.
2. Selecting a vendor.
3. Verifying delivery.
4. Authorizing payment.

Implement explicit conflict-of-duty checks.

Test these restrictions at the domain and policy layers, not only in the frontend.

---

# 8. POLICY ENGINE

The policy engine is a critical security boundary.

LLMs must never be the authority that decides whether an action is permitted.

Use deterministic, versioned policy evaluation.

Possible implementations:

- A dedicated Rust policy engine.
- OPA/Rego integration if justified.
- A hybrid architecture with deterministic Rust enforcement.

Choose one based on actual requirements, not novelty.

## 8.1 Policy Evaluation Inputs

A policy evaluation should consider:

- Actor identity.
- Actor type.
- Organization.
- Role.
- Permissions.
- Authority scope.
- Requested operation.
- Resource ownership.
- Resource state.
- Transaction amount.
- Budget availability.
- Evidence status.
- Separation-of-duties constraints.
- Applicable policy version.
- Expiry and revocation state.

## 8.2 Policy Evaluation Results

Use structured outcomes:

- Allow.
- Deny.
- RequireHumanApproval.
- RequireAdditionalEvidence.
- EscalateForReview.

Every decision should include:

- Decision identifier.
- Policy version.
- Evaluation context reference.
- Result.
- Machine-readable reason codes.
- Relevant evidence references.
- Timestamp.
- Actor identity.

Do not expose confidential policy evaluation data through public interfaces.

## 8.3 Policy Invariants

Examples:

- An unauthorized agent cannot modify an approved budget.
- A payment cannot proceed without required matching evidence.
- An expired permission cannot authorize an operation.
- A vendor conflict cannot be silently ignored.
- A contract revision requires appropriate authorization.
- An agent cannot approve its own work.
- A policy version cannot be retroactively changed without recording a new version.

---

# 9. HUMAN CONTROL AND DUE PROCESS

Human oversight must be meaningful.

Do not implement superficial approval buttons that merely rubber-stamp AI recommendations.

For consequential decisions, the interface must provide:

- What action is being requested.
- Who initiated it.
- Which authority permits it.
- Which policy version applies.
- What evidence supports it.
- What uncertainty remains.
- What alternatives exist.
- What consequences may follow.
- How to reject or return it.
- How to escalate or challenge it.

## 9.1 Human Rights Requirements

The system must support:

- Access to reasons for consequential decisions.
- Access to relevant personal data.
- Correction of inaccurate data.
- A meaningful challenge mechanism.
- Human review where appropriate.
- Due process.
- Non-discrimination.
- Data minimization.
- Appropriate confidentiality.
- Retention and deletion rules consistent with applicable law.

Do not implement universal citizen scoring.

Do not create an unrestricted citizen activity profile.

Do not infer personal characteristics from unrelated behavioral data.

Do not make access to essential services depend on opaque AI predictions.

## 9.2 Emergency Controls

Design:

- Agent revocation.
- Task cancellation.
- Transaction holds.
- Policy rollback through authorized versioning.
- Emergency operational suspension.
- Recovery and reconciliation procedures.

Emergency controls must themselves be authorized and audited.

---

# 10. SYSTEM ARCHITECTURE

Start with a Rust modular monolith.

Do not introduce microservices without demonstrated technical or organizational need.

Do not introduce blockchain simply because the project concerns governance.

## 10.1 Proposed Stack

Backend:

- Rust.
- Axum.
- Tokio.
- Serde.
- SQLx or another justified database access layer.
- PostgreSQL.
- Tracing.
- OpenTelemetry.

Frontend:

- SvelteKit.
- TypeScript.
- Accessible component architecture.
- Responsive design.

Infrastructure:

- OCI-compatible containers.
- Docker Compose for local development.
- Environment-based configuration.
- Reproducible builds.
- CI testing.

AI integration:

- Provider abstraction.
- Explicit model configuration.
- Structured outputs.
- Tool permissions.
- Timeout and retry policies.
- Token and execution budgets.
- Audit logging.
- Human approval integration.

Do not couple the domain model to a specific LLM provider.

## 10.2 Architecture Principles

1. Domain logic must not depend on LLM output.
2. Policy enforcement must be deterministic.
3. Agent tools must be explicitly registered.
4. Database access must follow domain authorization.
5. Every consequential mutation must be auditable.
6. Every transaction must have a clear lifecycle.
7. External integrations must use adapters.
8. All sensitive operations must have explicit trust boundaries.
9. Domain invariants must be testable without a running LLM.
10. AI provider failure must not compromise policy enforcement.

## 10.3 Initial Workspace

Use the following as a starting proposal, not a requirement to create empty crates prematurely.

```text
civitas/
├── Cargo.toml
├── Cargo.lock
├── rust-toolchain.toml
├── rustfmt.toml
├── clippy.toml
├── README.md
├── LICENSE
├── CONTRIBUTING.md
├── SECURITY.md
├── .gitignore
├── .editorconfig
│
├── crates/
│   ├── civitas-domain/
│   ├── civitas-identity/
│   ├── civitas-policy/
│   ├── civitas-workflow/
│   ├── civitas-budget/
│   ├── civitas-procurement/
│   ├── civitas-verification/
│   ├── civitas-agent-runtime/
│   ├── civitas-audit/
│   ├── civitas-security/
│   └── civitas-api/
│
├── apps/
│   ├── api-server/
│   ├── admin-console/
│   ├── auditor-console/
│   ├── public-explorer/
│   └── simulation/
│
├── adapters/
│   ├── ai-providers/
│   ├── identity/
│   ├── finance/
│   └── procurement/
│
├── policies/
├── migrations/
├── fixtures/
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── invariants/
│   ├── adversarial/
│   └── simulations/
│
├── docs/
│   ├── research/
│   ├── architecture/
│   ├── domain/
│   ├── security/
│   ├── product/
│   ├── decisions/
│   └── development/
│
└── scripts/
```

Do not create every module immediately.

Establish dependencies deliberately and implement the smallest coherent vertical slice first.

---

# 11. DATA AND AUDIT ARCHITECTURE

PostgreSQL is the primary authoritative storage for the simulation.

Use explicit transaction boundaries.

Consider:

- Relational domain records.
- Versioned policy records.
- Workflow state.
- Event records.
- Evidence metadata.
- Financial ledger entries.
- Agent execution records.
- Human approval records.

## 11.1 Audit Events

Every consequential action should produce a structured audit event.

Suggested fields:

- Event ID.
- Event type.
- Actor ID.
- Actor type.
- Resource type.
- Resource ID.
- Action.
- Previous state reference.
- New state reference.
- Policy version.
- Correlation ID.
- Causation ID.
- Timestamp.
- Evidence references.
- Outcome.
- Reason codes.

Protect audit records against unauthorized modification.

Investigate stronger tamper-evidence approaches where appropriate:

- Hash chaining.
- Periodic signed checkpoints.
- External checkpoint publication.
- Independent verification.

Be explicit about the threat model.

A hash chain inside the same compromised database is not sufficient against an administrator capable of rewriting the entire database.

## 11.2 Event Architecture

Use transactional outbox patterns where event delivery is needed.

Ensure:

- Idempotent consumers.
- Duplicate-event handling.
- Retry policies.
- Dead-letter handling where justified.
- Correlation and causation tracking.
- Recovery after partial failures.

Do not implement distributed infrastructure prematurely.

---

# 12. FINANCIAL AND PROCUREMENT CONTROLS

Implement a simulation of three-way matching.

The system must compare:

1. Purchase order or authorized contract.
2. Verified goods or service receipt.
3. Vendor invoice.

Evaluate:

- Vendor identity.
- Contract reference.
- Purchase order reference.
- Delivered quantity.
- Accepted quantity.
- Agreed price.
- Invoiced amount.
- Budget availability.
- Authorization.
- Duplicate references.

If the data is inconsistent:

- Place the transaction on hold.
- Record the discrepancy.
- Generate a review case.
- Notify the responsible human operator.
- Preserve all supporting evidence.

Do not automatically convert discrepancies into permanent rejections.

## 12.1 Procurement Risk Scenarios

Simulate:

- Duplicate invoices.
- Artificially inflated prices.
- Missing delivery evidence.
- Inconsistent quantities.
- Unauthorized contract changes.
- Vendor conflicts of interest.
- Suspicious bid similarities.
- Budget manipulation.
- Unauthorized payments.
- Incomplete asset records.

These are test scenarios, not claims that all procurement operations exhibit these problems.

---

# 13. USER INTERFACES

Build three distinct interfaces.

## 13.1 Operator Console

For authorized operational personnel.

Features:

- Project overview.
- Pending tasks.
- Budget status.
- Procurement status.
- Execution progress.
- Evidence submission.
- Approval requests.
- Exception handling.
- Agent activity.
- Policy explanations.

## 13.2 Auditor Console

For independent review.

Features:

- Audit event explorer.
- Transaction history.
- Policy decision history.
- Evidence inspection.
- Anomaly reports.
- Separation-of-duties analysis.
- Dispute tracking.
- Audit findings.

Auditors must have read access and explicitly scoped review capabilities.

Do not silently grant them unrestricted mutation access.

## 13.3 Public Explorer

For public transparency.

Features:

- Project summaries.
- Approved budget information.
- Public milestones.
- Progress status.
- Published procurement information.
- Verified completion reports.
- Appropriate public audit information.
- Complaint and feedback channels.

Public transparency must not expose:

- Personal data without a valid basis.
- Private credentials.
- Security-sensitive information.
- Protected investigations.
- Confidential business information where legally protected.

Use a deliberate public-data projection, not unrestricted access to internal database records.

---

# 14. SECURITY REQUIREMENTS

Security must be designed into the system from the beginning.

Create a threat model.

Consider:

- Malicious users.
- Compromised agent credentials.
- Prompt injection.
- Malicious documents.
- Tool abuse.
- Privilege escalation.
- Insecure direct object references.
- Unauthorized API access.
- SQL injection.
- Cross-tenant data exposure.
- Replay attacks.
- Duplicate execution.
- Concurrent authorization races.
- Audit tampering.
- Database administrator compromise.
- Model-provider compromise.
- Dependency supply-chain attacks.
- Secret leakage.

## 14.1 Agent Security

Treat all LLM output as untrusted input.

Never allow an LLM to:

- Generate arbitrary SQL that is executed with privileged access.
- Execute arbitrary shell commands.
- Modify authorization configuration.
- Bypass policy checks.
- Obtain unrestricted database access.
- Access secrets outside its task scope.

Use allowlisted tools with typed inputs and outputs.

Use scoped credentials.

Validate every tool call independently.

## 14.2 Application Security

Implement appropriate protections for:

- Authentication.
- Authorization.
- Session management.
- CSRF where applicable.
- CORS.
- Input validation.
- Rate limiting.
- Secret management.
- Error handling.
- Logging.
- Data retention.
- Secure deployment.

Do not log passwords, access tokens, secret keys, or unnecessary personal data.

## 14.3 Security Documentation

Create:

- `docs/security/THREAT_MODEL.md`
- `docs/security/TRUST_BOUNDARIES.md`
- `docs/security/AGENT_SECURITY.md`
- `docs/security/DATA_CLASSIFICATION.md`
- `SECURITY.md`

---

# 15. TESTING STRATEGY

Testing is a first-class engineering deliverable.

Do not consider an implementation complete merely because it compiles.

## 15.1 Unit Tests

Test:

- Domain types.
- State transitions.
- Financial calculations.
- Policy evaluation.
- Permission resolution.
- Evidence validation.
- Agent scopes.

## 15.2 Integration Tests

Test:

- API authorization.
- Database transactions.
- Workflow orchestration.
- Audit event creation.
- Outbox delivery.
- Agent tool invocation.
- Human approval flows.

## 15.3 Invariant Tests

At minimum:

1. Over-budget allocations cannot be approved.
2. Duplicate invoices cannot be paid twice.
3. Out-of-scope agents cannot execute operations.
4. Missing evidence creates a reviewable hold.
5. Unauthorized contract changes are rejected.
6. Conflicting duties cannot be combined improperly.
7. Inconsistent delivery evidence triggers escalation.
8. An expired permission cannot authorize a transaction.
9. A failed LLM request cannot bypass deterministic policy.
10. An administrator cannot silently erase the audit history through ordinary application operations.
11. An agent cannot approve its own generated evidence.
12. Repeated requests cannot duplicate financial effects.
13. Unauthorized users cannot access protected resources by changing identifiers.
14. Public interfaces cannot expose restricted internal records.
15. Policy changes cannot retroactively rewrite historical authorization decisions.

## 15.4 Adversarial Tests

Simulate:

- Prompt injection in procurement documents.
- Forged delivery evidence.
- Duplicate requests.
- Concurrent payment attempts.
- Expired agent credentials.
- Revoked permissions.
- Compromised agent identities.
- Malicious file uploads.
- Unauthorized administrative operations.
- Database recovery after interrupted transactions.

## 15.5 Property-Based Testing

Use property-based testing for:

- Financial invariants.
- State-machine transitions.
- Authorization rules.
- Idempotency.
- Transaction consistency.

Evaluate fuzzing and concurrency testing where appropriate.

Every security or business invariant must have an automated test.

---

# 16. DEVELOPMENT PHASES

Do not implement the entire platform in one pass.

Work in phases.

## Phase 0 — Project Discovery

Deliver:

- Problem definition.
- Scope and non-goals.
- Research plan.
- Existing system analysis.
- Initial domain glossary.
- Stakeholder and actor model.
- Initial threat model.
- Key assumptions.
- Open questions.

Acceptance criteria:

- The problem is clearly defined.
- The MVP has explicit boundaries.
- Facts and assumptions are distinguished.
- No major architecture decision is based on an unsupported claim.

## Phase 1 — Architecture Foundation

Deliver:

- Rust workspace.
- Architecture overview.
- Domain boundaries.
- Core domain types.
- Error-handling conventions.
- Configuration model.
- Database setup.
- Migration framework.
- Logging and tracing.
- Initial CI workflow.

Acceptance criteria:

- Project compiles.
- Tests run locally.
- Formatting and linting work.
- Database migrations work.
- Architecture decisions are documented.

## Phase 2 — Core Workflow

Deliver:

- Project domain.
- Budget domain.
- Procurement domain.
- Contract lifecycle.
- Verification domain.
- Explicit state machines.
- API endpoints for the initial workflow.

Acceptance criteria:

- A project can move through the approved workflow.
- Invalid state transitions are rejected.
- Authorization requirements are enforced.
- Workflow history is traceable.

## Phase 3 — Policy and Identity

Deliver:

- Human identities.
- Agent identities.
- Roles and permissions.
- Authority scopes.
- Policy evaluation.
- Separation-of-duties enforcement.
- Revocation and expiry.

Acceptance criteria:

- Unauthorized operations are rejected.
- Agent scopes are enforced in the backend.
- Policy decisions are reproducible.
- Human authorization is recorded.

## Phase 4 — Financial and Verification Simulation

Deliver:

- Budget allocation.
- Financial ledger.
- Purchase order.
- Receipt verification.
- Invoice matching.
- Payment authorization.
- Settlement simulation.

Acceptance criteria:

- Three-way matching works.
- Duplicate payment is prevented.
- Reconciliation is possible.
- Invalid transactions produce reviewable exceptions.

## Phase 5 — AI Agent Runtime

Deliver:

- Provider abstraction.
- Agent registry.
- Tool registry.
- Scoped execution.
- Structured model outputs.
- Execution budgets.
- Audit integration.
- Human approval flow.

Acceptance criteria:

- Agents cannot bypass policy enforcement.
- LLM output is treated as untrusted.
- Agent tools are allowlisted.
- Provider failure does not corrupt workflow state.

## Phase 6 — User Interfaces

Deliver:

- Operator Console.
- Auditor Console.
- Public Explorer.

Acceptance criteria:

- Each interface uses appropriate authorization.
- Sensitive information is protected.
- Consequential decisions expose their reasons and evidence.
- Public views use a deliberate data projection.

## Phase 7 — Adversarial Simulation

Deliver:

- Synthetic scenario dataset.
- Abuse scenario fixtures.
- Automated adversarial tests.
- Security review.
- Recovery tests.
- Performance baseline.
- Final MVP report.

Acceptance criteria:

- All critical invariants pass.
- Known limitations are documented.
- Security findings are categorized.
- The simulator is reproducible.

---

# 17. ENGINEERING STANDARDS

Follow these engineering standards consistently.

## 17.1 Rust

- Use stable Rust unless a specific requirement justifies otherwise.
- Use explicit types.
- Avoid unnecessary `unsafe`.
- Avoid unnecessary cloning.
- Use structured errors.
- Keep domain logic independent of infrastructure.
- Use `Result` for recoverable failures.
- Use `Option` intentionally.
- Keep public interfaces documented.
- Prefer small cohesive modules.
- Run Clippy.
- Run rustfmt.
- Pin and review dependencies appropriately.

Do not introduce abstractions without a concrete reason.

Do not use generic traits merely to make the architecture appear sophisticated.

## 17.2 API

- Use versioned API routes.
- Define request and response schemas.
- Validate inputs.
- Use consistent error responses.
- Support idempotency for consequential operations.
- Enforce authorization on the server.
- Avoid exposing internal implementation details.
- Document APIs with OpenAPI where useful.

## 17.3 Database

- Use migrations.
- Define foreign keys.
- Define appropriate unique constraints.
- Add indexes based on query patterns.
- Use transactions for multi-step financial operations.
- Define concurrency behavior.
- Avoid storing unstructured JSON where relational constraints are required.
- Preserve historical policy and authorization references.

## 17.4 Documentation

Documentation is part of the implementation.

Every significant feature should have:

- Purpose.
- Domain concepts.
- API behavior.
- Authorization requirements.
- State transitions.
- Failure behavior.
- Tests.
- Known limitations.

---

# 18. ARCHITECTURAL DECISION RECORDS

Create an ADR for every major architectural choice.

Format:

`docs/decisions/ADR-NNN-title.md`

Each ADR must contain:

- Context.
- Problem.
- Considered options.
- Decision.
- Rationale.
- Consequences.
- Security implications.
- Rejected alternatives.
- Revisit conditions.

Initial ADR topics:

1. Modular monolith versus microservices.
2. PostgreSQL as authoritative storage.
3. Rust domain architecture.
4. Deterministic policy engine.
5. Agent identity and authorization.
6. Audit integrity.
7. Financial representation.
8. Event and outbox architecture.
9. LLM provider abstraction.
10. Blockchain deferral.
11. Public data projection.
12. Evidence storage and retention.

Never present an undecided option as an established architectural decision.

---

# 19. PROJECT MANAGEMENT

Maintain these files:

- `ROADMAP.md`
- `CHANGELOG.md`
- `TASKS.md`
- `docs/PROJECT_STATUS.md`
- `docs/KNOWN_LIMITATIONS.md`
- `docs/OPEN_QUESTIONS.md`

For each task, include:

- ID.
- Objective.
- Context.
- Dependencies.
- Implementation scope.
- Acceptance criteria.
- Tests.
- Status.
- Known risks.

Use small, reviewable implementation tasks.

Do not mark a task complete until its acceptance criteria and relevant tests pass.

Maintain a clear distinction between:

- Planned.
- In progress.
- Implemented.
- Tested.
- Reviewed.
- Deferred.
- Blocked.

---

# 20. WORKING PROTOCOL FOR ANTIGRAVITY CLI

You are expected to operate autonomously within the project scope, but not without boundaries.

## 20.1 Initial Inspection

Before creating or modifying files:

1. Inspect the current working directory.
2. Determine whether a project already exists.
3. Inspect existing Git status.
4. Inspect existing documentation.
5. Inspect available tooling.
6. Identify the operating system and development environment.
7. Determine whether Rust, Node.js, PostgreSQL, and container tooling are available.
8. Preserve existing user work.
9. Never overwrite an existing project without understanding its contents.

If the directory is empty, initialize the project.

If an existing project is present, adapt the plan to its current state.

## 20.2 Planning Before Implementation

First create a detailed implementation plan.

Do not immediately generate the entire codebase.

Start with:

- `README.md`
- `ROADMAP.md`
- `TASKS.md`
- `docs/PROJECT_STATUS.md`
- `docs/research/PROBLEM_DEFINITION.md`
- `docs/architecture/ARCHITECTURE.md`
- `docs/domain/DOMAIN_MODEL.md`
- `docs/security/THREAT_MODEL.md`

Then establish the first executable vertical slice.

## 20.3 Autonomous Execution

You may independently:

- Inspect files.
- Create project documentation.
- Create modules.
- Implement tests.
- Run formatting.
- Run Clippy.
- Run builds.
- Run local simulations.
- Review code.
- Refactor your own implementation.
- Update progress documentation.

Do not wait for approval for routine, reversible development work within the defined scope.

## 20.4 Actions Requiring Explicit Human Approval

Stop and ask before:

- Deleting existing user data.
- Overwriting important existing files.
- Running destructive database operations.
- Accessing production systems.
- Deploying externally.
- Publishing packages or releases.
- Creating paid cloud resources.
- Making purchases.
- Exposing secrets.
- Connecting real government systems.
- Moving real money.
- Performing irreversible operations.

Never assume that an available credential implies permission to use it for an unrelated operation.

## 20.5 Tool and Command Safety

- Prefer read-only inspection before mutation.
- Explain destructive commands before requesting approval.
- Avoid arbitrary shell execution from LLM-generated content.
- Do not download and execute unknown scripts.
- Review dependencies before adding them.
- Do not disable security controls to make tests pass.
- Never commit secrets.
- Never fabricate test results.
- Never claim a command succeeded unless its result confirms success.

---

# 21. FIRST EXECUTION INSTRUCTIONS

Begin with the following sequence.

### Step 1 — Inspect

Inspect the current project environment and report:

- Working directory.
- Existing files.
- Git status.
- Installed development tools.
- Existing project constraints.

### Step 2 — Establish Project Understanding

Translate this master prompt into:

- A concise project definition.
- A system context diagram.
- A domain glossary.
- A list of actors and responsibilities.
- A threat model.
- A list of assumptions and unresolved questions.

### Step 3 — Research

Research relevant technical and Indonesian institutional context.

Verify primary sources.

Create a research reference register.

Separate established facts from hypotheses.

### Step 4 — Design

Create:

- Architecture document.
- Domain model.
- Workflow state machines.
- Agent permission matrix.
- Policy enforcement model.
- Database design proposal.
- API design proposal.
- Testing strategy.

### Step 5 — Establish the Foundation

After documenting the initial design, create the smallest working Rust foundation.

It should demonstrate:

1. Project creation.
2. Explicit project state.
3. Policy evaluation.
4. Authorization.
5. Audit event creation.
6. Database persistence.
7. Automated tests.

Do not build the entire AI agent runtime before this foundation works.

### Step 6 — First Vertical Slice

Implement one complete simulated workflow:

`Project Proposal → Human Review → Budget Reservation → Procurement → Contract → Delivery Evidence → Verification → Invoice Matching → Human Payment Approval → Simulated Settlement`

Every transition must have:

- A valid actor.
- An authorization check.
- A policy evaluation.
- A state transition.
- An audit event.
- An automated test.

### Step 7 — Report

At the end of the first execution, provide:

1. Project inspection summary.
2. Research findings.
3. Architecture decisions.
4. Files created.
5. Implemented functionality.
6. Commands executed.
7. Build and test results.
8. Security considerations.
9. Known limitations.
10. Next recommended implementation tasks.

Do not claim that the complete CIVITAS system has been implemented merely because the initial foundation exists.

---

# 22. DEFINITION OF DONE

A feature is complete only when:

- Its purpose is documented.
- Its domain model is coherent.
- Authorization is enforced server-side.
- Policy requirements are explicit.
- Failure behavior is defined.
- Relevant audit events exist.
- Automated tests pass.
- Security implications are reviewed.
- Known limitations are documented.

The initial MVP is complete only when a reproducible simulation demonstrates the complete public-works workflow and its key security and accountability invariants.

---

# 23. FINAL OPERATING PHILOSOPHY

Do not build CIVITAS as a collection of impressive AI agents.

Build a coherent system in which every agent has a reason to exist, a limited authority, a defined responsibility, and verifiable outcomes.

Do not mistake automation for governance.

Do not mistake transparency for unrestricted exposure.

Do not mistake immutability for accountability.

Do not mistake AI confidence for evidence.

Do not mistake a successful software build for a successful institutional design.

The most important engineering question is not:

"How much can we automate?"

It is:

"Which operations can safely be delegated, under what authority, with what evidence, and how can humans inspect, challenge, correct, or stop them?"

CIVITAS should demonstrate that institutional processes can be made more understandable, predictable, efficient, and accountable through good engineering.

**Start by understanding the system. Then design its boundaries. Then build the smallest verifiable implementation.**

Do not rush to build civilization.

Build the first system that deserves to be trusted.
