# Failure Mode Analysis

**Document Status:** Phase 0 Research Artifact  
**Methodology:** Section 5.1 & 5.2 of [MASTER_PROMPT.md](../../MASTER_PROMPT.md).  
Every failure mode below is treated as an institutional/technical hypothesis requiring explicit detection, prevention, residual-risk analysis, and an evaluation of whether automation is appropriate.

---

## Mode A — Fragmentation
- **Description:** Information and workflow state are scattered across disconnected systems (planning, budgeting, procurement, delivery inspection, invoicing, treasury, asset registry), documents, and organizational units.
- **Evidence / Grounding:** Recognized as a primary driver behind Perpres 95/2018 (SPBE), Perpres 132/2022 (Arsitektur SPBE Nasional), and Perpres 82/2023 (integrating siloed government apps).
- **Actors Involved:** PA/KPA, PPK, UKPBJ/Pokja, Finance/Treasury, Vendors, Auditors.
- **Existing Controls:** SiRUP-SPSE linking, SAKTI/SPAN integration at central level, SIPD at regional level, manual reconciliation checklists.
- **Potential Impact:** Orphaned contracts, duplicate payments, delayed project handovers, inability to trace why a payment occurred.
- **Abuse Scenario:** An actor submits an invoice referencing a cancelled or unapproved project phase across a disconnected finance channel where procurement status is not checked.
- **Detection Mechanism:** Mandatory foreign-key / correlation lineage checks (`Project -> BudgetAllocation -> Procurement -> Contract -> PO -> DeliveryReceipt -> Invoice`); automated anomaly checks flagging unlinked records.
- **Prevention Mechanism:** Single transactional workflow state machine enforcing prerequisite stage references before transition; deterministic policy rejection when upstream records are missing or invalid.
- **Residual Risk:** External offline paper records or off-system side agreements cannot be observed by software alone.
- **Automation Appropriate?** **Yes (for lineage checking and blocking unlinked transitions)**; **No** for overriding missing upstream records (requires human review).

---

## Mode B — Ambiguous Rules
- **Description:** Operational policies are written only as prose guidelines subject to inconsistent interpretation rather than versioned, machine-verifiable predicates.
- **Evidence / Grounding:** Frequent divergence in procurement threshold interpretation and documentation completeness noted across audit compliance guidance (e.g., Perpres 46/2025 emphasis on syncing PPK specs and documentation to mitigate audit findings).
- **Actors Involved:** PPK, Procurement Officers, Finance Approvers, Auditors, AI Agents.
- **Existing Controls:** Standard operating procedures (SOPs), legal circulars, post-hoc APIP/BPK review.
- **Potential Impact:** Inconsistent approvals, retroactive disputes over which rule applied at transaction time, unintended non-compliance.
- **Abuse Scenario:** An operator or agent interprets a threshold exception loosely to bypass competitive bidding without recording policy justification.
- **Detection Mechanism:** Policy decision logging capturing `PolicyVersion`, `reason_codes`, and evaluation inputs on every decision.
- **Prevention Mechanism:** Deterministic, immutable-versioned Rust policy engine evaluating structured predicates; historical decisions remain bound to the `PolicyVersion` active at evaluation time.
- **Residual Risk:** Legal ambiguity in real-world statutes cannot always be fully formalized; edge cases still require human legal interpretation.
- **Automation Appropriate?** **Yes** for deterministic threshold/completeness checks; **No** for legal interpretation of ambiguous statutory clauses (`EscalateForReview`).

---

## Mode C — Excessive Discretion
- **Description:** Individual actors exercise unrecorded or unchecked discretion (e.g., arbitrary vendor selection, unverified acceptance, unlogged manual overrides).
- **Evidence / Grounding:** Core rationale for statutory separation of duties in Perpres 16/2018 (PA/KPA vs. PPK vs. Pokja) and SPIP (PP 60/2008).
- **Actors Involved:** Human Officials, Procurement Committees, AI Agents (if over-privileged).
- **Existing Controls:** Multi-role approval hierarchies, tender committees (Pokja min. 3 members), administrative review.
- **Potential Impact:** Favoritism, unjustified budget shifts, rubber-stamped approvals.
- **Abuse Scenario:** One official creates a project, picks a friendly vendor without published comparison criteria, marks delivery complete, and approves payment.
- **Detection Mechanism:** Separation-of-duties (SoD) audit queries, conflict-of-interest flagging, mandatory structured justification fields on approvals/rejections.
- **Prevention Mechanism:** Hard domain & policy enforcement rejecting conflicting duty combinations across a single project/transaction lifecycle; mandatory human review UI presenting evidence and alternatives (preventing blind rubber-stamping).
- **Residual Risk:** Off-platform collusion between separate human accounts cannot be prevented by identity checks alone.
- **Automation Appropriate?** **Yes** for enforcing SoD invariants and requiring structured reasons; **No** for removing legitimate human judgment on complex trade-offs.

---

## Mode D — Information Asymmetry
- **Description:** Citizens, auditors, and oversight bodies lack timely, structured access to project budgets, milestones, and procurement outcomes, while insiders hold opaque visibility—or conversely, excessive disclosure risks leaking PII.
- **Evidence / Grounding:** Addressed legally by UU 14/2008 (KIP) vs. UU 27/2022 (PDP) and internationally by OCDS.
- **Actors Involved:** Citizens, Civil Society, Auditors, Operators, Vendors.
- **Existing Controls:** SiRUP public announcements, LPSE portals, PPID information requests under UU KIP.
- **Potential Impact:** Delayed detection of stalled public works, public distrust, or accidental PII leaks during ad-hoc disclosures.
- **Abuse Scenario:** Internal operators withhold stalled project status from public view, or conversely dump raw database exports containing citizen reporter PII.
- **Detection Mechanism:** Public-projection schema validation tests; automated checks verifying zero PII/internal tokens in public API responses.
- **Prevention Mechanism:** Explicit `PublicProjectSummary` projection endpoints separated from internal and auditor models; dedicated read-only Auditor Console.
- **Residual Risk:** Public summaries depend on timely submission of underlying milestone and verification records.
- **Automation Appropriate?** **Yes** for generating sanitized public projections; **No** for unreviewed publication of sensitive dispute/investigation files.

---

## Mode E — Financial Leakage
- **Description:** Public funds lost or misallocated through duplicate invoices, inflated pricing, phantom deliveries, unauthorized contract variations, or concurrent payment races.
- **Evidence / Grounding:** Standard public financial management risk addressed by three-way matching controls under UU 1/2004 (Perbendaharaan Negara) and SPIP (PP 60/2008).
- **Actors Involved:** Vendors, PPK, Verifiers, Finance/Treasury Officers.
- **Existing Controls:** Three-way matching (PO/Contract, BAST/Delivery Receipt, Invoice), SPM/SP2D verification, budget ceiling checks.
- **Potential Impact:** Direct financial loss, budget overruns, uncompleted infrastructure.
- **Abuse Scenario:** Vendor submits the same invoice ID twice, or invoices 120% of contracted price, or two concurrent API calls trigger double settlement.
- **Detection Mechanism:** Duplicate invoice detection, price/quantity variance checks, concurrency conflict detection, double-entry reconciliation.
- **Prevention Mechanism:** Unique invoice constraints, deterministic three-way matching placing discrepancies into `OnHold` + `ReviewCase`, integer fixed-point `Money`, database/storage optimistic locking + idempotency keys, explicit human payment authorization.
- **Residual Risk:** Collusive falsification of physical delivery inspections requires off-system field audits.
- **Automation Appropriate?** **Yes** for arithmetic matching, idempotency, and placing mismatches on hold; **No** for auto-paying or auto-rejecting discrepancies without human review.

---

## Mode F — Accountability Gaps
- **Description:** Inability to reconstruct conclusively *who* initiated, evaluated, approved, verified, or overrode a decision, under *which* policy version, and based on *what* evidence.
- **Evidence / Grounding:** Core auditability requirement under UU 15/2004 (BPK) and PP 71/2019 (electronic system accountability).
- **Actors Involved:** All human actors, AI agents, system administrators.
- **Existing Controls:** Application logs, paper signature trails, database timestamps.
- **Potential Impact:** Impunity for errors or abuse, inability to resolve vendor/citizen disputes fairly.
- **Abuse Scenario:** An admin or compromised agent alters a project approval status or deletes an unfavorable audit finding without trace.
- **Detection Mechanism:** Hash-chained structured `AuditEvent` records capturing `actor_id`, `actor_type`, `policy_version`, `correlation_id`, `causation_id`, `prev_state`, `new_state`, `evidence_refs`, and `reason_codes`.
- **Prevention Mechanism:** No deletion/update endpoints for audit logs; mandatory audit emission inside the same atomic transaction as state mutation; future external signed checkpoints.
- **Residual Risk:** A compromised host/DB administrator with full storage write privileges can rewrite both state and an internal hash chain unless external checkpoints exist (explicitly documented in `THREAT_MODEL.md` and `ADR-006`).
- **Automation Appropriate?** **Yes** for mandatory structured audit capture on every state transition.

---

## Mode G — Administrative Friction
- **Description:** Repetitive manual data entry, document completeness checks, and cross-document comparisons delay legitimate public works and overload officials.
- **Evidence / Grounding:** Administrative bottlenecks cited as a key motivation for SPSE/E-Katalog v6 modernization and Perpres 82/2023 service integration.
- **Actors Involved:** PPK, Pokja, Verification Staff, Budget Analysts, Vendors.
- **Existing Controls:** Electronic forms, standardized templates.
- **Potential Impact:** Delayed infrastructure delivery, rushed end-of-year spending, human fatigue leading to rubber-stamping.
- **Abuse Scenario:** Overworked officials approve incomplete verification packets just to clear backlogs.
- **Detection Mechanism:** Queue aging metrics, automated completeness pre-checks before routing to human approvers.
- **Prevention Mechanism:** Class 1/2 AI operational assistants (in Phase 5) and deterministic pre-validation organize evidence, check required fields, and surface discrepancies clearly before human review.
- **Residual Risk:** Over-automating friction away can accidentally weaken deliberate "speed bumps" (cooling-off / human review gates) required for due process.
- **Automation Appropriate?** **Yes** for document organization and completeness validation; **No** for removing mandatory human authorization gates.

---

## Mode H — Institutional Memory Loss
- **Description:** Rationales for exceptions, disputed deliveries, contract revisions, vendor performance histories, and maintenance histories vanish when staff rotate or documents sit in siloed files.
- **Evidence / Grounding:** Common organizational risk in public-sector rotations; addressed conceptually in SPBE knowledge management and asset lifecycle management.
- **Actors Involved:** Agency Leadership, PPK, Auditors, Maintenance Teams.
- **Existing Controls:** Archival folders, periodic annual reports.
- **Potential Impact:** Repeating failed vendor selections, losing maintenance context for public assets, repeating resolved policy disputes.
- **Abuse Scenario:** A contractor with prior unresolved verification disputes wins a new contract because past review cases and maintenance records are unlinked.
- **Detection Mechanism:** Queryable institutional memory linking `Project`, `ContractRevision`, `ReviewCase`, `AuditFinding`, `Asset`, and `MaintenanceRecord`.
- **Prevention Mechanism:** Structured relational retention of decisions, exceptions, policy versions, and post-completion asset/maintenance records (subject to UU PDP retention limits on personal data).
- **Residual Risk:** Tacit human context not entered into structured records remains outside system memory.
- **Automation Appropriate?** **Yes** for structured indexing, lineage retention, and historical summarization; **No** for automated blacklisting or punitive vendor scoring without due process.
