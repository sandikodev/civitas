# CIVITAS Domain Model

**Document Status:** Phase 0/1 Domain Architecture (`MASTER_PROMPT.md` Section 6)

---

## 1. Domain Glossary

| Term | Definition |
|---|---|
| **HumanActor** | An authenticated human participant with an assigned institutional `Role`, `OrganizationId`, `AuthorityScope`, and credential validity window. |
| **AgentIdentity** | A non-sovereign AI worker identity bound to an explicit role, allowlisted permissions, execution budget, expiry, revocation status, and strict prohibition against self-escalation. |
| **AuthorityScope** | Bounded authorization constraints (allowed operations, maximum monetary ceiling, organization/project scope, validity timestamps). |
| **PolicyVersion** | An immutable versioned ruleset identifier (`v1.0.0`, etc.) bound permanently to every `PolicyDecision` so historical decisions are never retroactively re-evaluated. |
| **Project** | A public-works initiative traversing an explicit lifecycle state machine from `Draft`/`Proposed` through `Completed`, `OnHold`, `Suspended`, `Cancelled`, or `Disputed`. |
| **BudgetSource / BudgetAllocation** | A synthetic funding pool with exact integer IDR ceiling, reserved amount, committed amount, and disbursed amount. |
| **ProcurementPackage & Vendor** | Competitive or catalog selection record linking eligible vendors, bid evaluations, and conflict-of-interest checks. |
| **Contract & PurchaseOrder** | Binding agreement (synthetic) recording agreed price, vendor ID, project ID, and authorized contracting officer. |
| **DeliveryReceipt / Evidence** | Verifiable proof of physical or service delivery (quantities, milestones, content hashes) submitted prior to independent verification. |
| **VerificationRecord** | Independent confirmation by a non-conflicting verifier attesting accepted quantity and conformance against contract specs. |
| **Invoice** | Vendor payment request referencing Contract, PurchaseOrder, DeliveryReceipt, and requested IDR amount. |
| **Three-Way Match** | Deterministic comparison of `(Contract/PO, Verified DeliveryReceipt, Invoice)`. Any discrepancy yields an `OnHold` state and `ReviewCase` rather than silent rejection or payment. |
| **PaymentAuthorization & Settlement** | Explicit human sign-off (`HumanOfficial`) followed by an idempotent simulated financial settlement entry. |
| **ReviewCase** | Structured exception/hold record created when evidence is missing, quantities/prices mismatch, or anomalies are flagged. |
| **AuditEvent** | Immutable, hash-chained record capturing actor, action, state references, policy version, correlation/causation IDs, outcome, and reason codes. |

---

## 2. Bounded Contexts (Section 6)

| # | Bounded Context | Core Responsibilities | Vertical Slice Crate Mapping |
|---|---|---|---|
| 1 | **Identity** | Human & Agent identities, organizations, credentials, revocation | `civitas-domain` (expanded to `civitas-identity` in Phase 3) |
| 2 | **Authorization** | Role bindings, permission sets, authority scopes, expiry checks | `civitas-domain` + `civitas-policy` |
| 3 | **Policy** | Deterministic rule evaluation, structured outcomes, SoD invariants | `civitas-policy` |
| 4 | **Governance** | Human approvals, challenges, review cases, emergency holds | `civitas-domain` + `civitas-workflow` |
| 5 | **Projects** | Project proposals, lifecycle state machine, milestones | `civitas-domain` + `civitas-workflow` |
| 6 | **Budget** | Budget sources, ceilings, reservations, commitments, ledger | `civitas-domain` + `civitas-workflow` (`civitas-budget` in Phase 4) |
| 7 | **Procurement** | Packages, vendor registry, bids, conflict-of-interest flags | `civitas-domain` + `civitas-workflow` |
| 8 | **Contracts** | Contracts, purchase orders, revisions | `civitas-domain` + `civitas-workflow` |
| 9 | **Execution** | Delivery evidence & progress reporting | `civitas-domain` + `civitas-workflow` |
| 10 | **Verification** | Independent delivery/quality verification records | `civitas-domain` + `civitas-workflow` |
| 11 | **Settlement** | Invoice matching, payment authorization, idempotent settlement | `civitas-domain` + `civitas-workflow` |
| 12 | **Environment** | Synthetic simulation fixtures and scenario runner | `apps/simulation` (Phase 4) |
| 13 | **Audit** | Structured audit events, hash chaining, anomaly queries | `civitas-audit` |
| 14 | **Institutional Memory** | Post-completion evaluation, asset registry, maintenance history | Phase 4 expansion |
| 15 | **Agent Runtime** | LLM adapter abstraction, allowlisted tools, token/execution budgets | Deferred to Phase 5 |

---

## 3. Actors and Responsibilities

| Actor Type / Role | Primary Responsibilities | Explicit Prohibitions |
|---|---|---|
| **Proposer / Citizen Reporter** | Submit community needs and project proposals (`Draft -> Proposed`). | Cannot approve own proposal, reserve budget, select vendor, or authorize payment. |
| **BudgetAuthority (`PA/KPA` model)** | Review proposals (`Proposed -> Approved`), authorize budget reservations (`Approved -> Funded`). | Cannot verify physical delivery or act as vendor; cannot bypass ceiling checks. |
| **ProcurementOfficer (`Pokja/Pejabat Pengadaan` model)** | Conduct vendor selection, check bids, flag conflicts (`Funded -> ProcurementSelected`). | Cannot authorize contracts on behalf of PPK if separated, cannot verify delivery, cannot approve payment. |
| **ContractingOfficer (`PPK` model)** | Authorize contract & PO (`ProcurementSelected -> Contracted`), oversee execution (`InProgress`). | Cannot act as sole independent verifier of own contract's delivery or disburse funds. |
| **DeliverySubmitter / Contractor** | Submit delivery evidence & vendor invoices. | Cannot verify own delivery, approve own invoice, or mutate project state directly. |
| **IndependentVerifier** | Independently verify delivery evidence (`DeliverySubmitted -> Verified`). | Cannot verify evidence they submitted; cannot authorize payment. |
| **TreasuryApprover (`Finance/SPM` model)** | Review matched invoices, resolve/approve human payment authorization (`InvoiceMatched -> PaymentAuthorized`), execute simulated settlement (`Settled`). | Cannot initiate proposal, select vendor, or verify delivery on the same project. |
| **AuditTeam (`APIP/BPK` model)** | Read audit trails, inspect evidence, record audit findings or trigger emergency holds. | Cannot silently alter/delete audit records or execute financial settlements. |
| **AI Agents (Classes 1–2)** | Draft summaries, check completeness, run deterministic reconciliations (Phase 5). | Class 4 prohibited actions: never change policy, expand own scope, approve own work, or bypass human gates. |

---

## 4. Strongly Typed Identifiers

Arbitrary bare strings are rejected at domain boundaries. Every core aggregate uses a dedicated newtype wrapping `Uuid` (or typed domain key):
- `OrganizationId`, `ActorId`, `PolicyVersionId`, `PolicyDecisionId`
- `ProjectId`, `BudgetSourceId`, `BudgetAllocationId`
- `ProcurementId`, `VendorId`, `ContractId`, `PurchaseOrderId`
- `EvidenceId`, `DeliveryReceiptId`, `VerificationId`
- `InvoiceId`, `PaymentAuthorizationId`, `SettlementId`, `ReviewCaseId`, `AuditEventId`

---

## 5. Project Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Proposed : submit_proposal
    Proposed --> UnderReview : begin_review
    Proposed --> Approved : human_review_approve
    UnderReview --> Approved : human_review_approve
    UnderReview --> OnHold : hold_missing_info
    Approved --> Funded : reserve_budget
    Funded --> Procurement : select_vendor
    Procurement --> Contracted : authorize_contract
    Contracted --> InProgress : submit_delivery_evidence
    InProgress --> Verification : verify_delivery
    Verification --> InvoiceMatched : match_invoice_ok
    Verification --> OnHold : match_invoice_discrepancy
    OnHold --> Verification : resolve_hold_to_verification
    OnHold --> Disputed : escalate_dispute
    InvoiceMatched --> PaymentAuthorized : human_authorize_payment
    PaymentAuthorized --> Completed : settle_payment
    Approved --> Cancelled : cancel_authorized
    InProgress --> Suspended : emergency_suspend
```

### Permitted Transitions & Guards (Vertical Slice Core)
1. `Draft -> Proposed`: Valid proposer actor; non-empty title, scope, and positive estimated budget (`Money > 0`).
2. `Proposed -> Approved`: Distinct human reviewer (`BudgetAuthority`); policy evaluates `Allow`.
3. `Approved -> Funded`: `BudgetAuthority`; target `BudgetSource` has `available >= requested_amount`; atomic reservation created.
4. `Funded -> Procurement`: `ProcurementOfficer`; cannot be same `ActorId` as proposer or verifier; vendor active and non-conflicted.
5. `Procurement -> Contracted`: `ContractingOfficer`; contract amount <= reserved budget allocation; PO issued.
6. `Contracted -> InProgress`: Delivery evidence / `DeliveryReceipt` submitted referencing valid `ContractId` & `PurchaseOrderId` with SHA-256 evidence digest.
7. `InProgress -> Verification`: `IndependentVerifier` (distinct from proposer, vendor selector, and evidence submitter) records `VerificationRecord` with accepted quantity.
8. `Verification -> InvoiceMatched` **OR** `OnHold`:
   - Three-way matching compares `(Contract/PO, VerificationRecord, Invoice)`:
     - Vendor ID matches contract
     - Contract & PO references match
     - Invoice not previously submitted/paid (duplicate check)
     - Invoiced amount <= agreed contract/PO amount AND invoiced quantity <= accepted quantity
   - On exact match -> `InvoiceMatched`.
   - On **any** discrepancy or missing evidence -> `OnHold` + `ReviewCase` created (never silently rejected or auto-paid).
9. `InvoiceMatched -> PaymentAuthorized`: `TreasuryApprover` (distinct from proposer, procurement selector, contracting officer, and verifier) signs explicit `PaymentAuthorization` referencing `PolicyDecisionId` and evidence summary.
10. `PaymentAuthorized -> Completed`: Idempotent simulated `Settlement` executes using `idempotency_key`; repeated calls with the same key return the existing settlement without double-debiting.

---

## 6. Financial Domain Representation (Section 6.3)

- **Exact Integer Representation:** `Money { amount: i64, currency: Currency::IDR, scale: 0 }` (minor units / integer Rupiah; zero floating-point arithmetic anywhere in domain or ledger).
- **Checked Arithmetic:** All additions, subtractions, and comparisons use checked integer operations (`checked_add`, `checked_sub`) returning structured `DomainError::ArithmeticOverflow` or `DomainError::InsufficientBudget`.
- **Invariants:**
  - `budget.reserved + budget.disbursed <= budget.ceiling`
  - `contract.amount <= allocation.reserved_amount`
  - `settlement.amount == invoice.amount <= contract.amount`
  - Idempotency key uniqueness prevents double settlement on retry or concurrent race.
