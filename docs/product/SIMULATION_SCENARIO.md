# CIVITAS Public Works Simulator — Product & Scenario Specification

**Document Status:** Phase 0/1 Product Specification  
**Grounded In:** [MASTER_PROMPT.md](../../MASTER_PROMPT.md) Section 3

---

## 1. Purpose

The **CIVITAS Public Works Simulator** is a synthetic governance laboratory designed to exercise end-to-end public infrastructure workflows, deterministic policy controls, three-way financial verification, separation of duties, and human oversight—**without** real money, real government APIs, or real citizen personal data.

---

## 2. Configurable Simulation Entities (Target MVP Dataset)

| Entity Type | Target Count | Illustrative Synthetic Fixtures |
|---|---|---|
| **Infrastructure Projects** | 10 configurable | 5 baseline examples (`Drainage repair` Rp250,000,000; `Road repair` Rp500,000,000; `Waste management` Rp150,000,000; `Clean water infrastructure` Rp300,000,000; `Street lighting` Rp100,000,000) + 5 configurable fixtures (e.g., Bridge Deck Maintenance, Public Market Sanitation, Flood Retention Basin, School Roof Rehabilitation, Community Health Post Renovation). |
| **Budget Sources** | 3 | e.g., `APBD-INFRA-2026` (Regional Infrastructure Fund), `DAK-SANITASI-2026` (Specific Allocation Grant), `RESERVE-MAINT-2026` (Municipal Maintenance Reserve). |
| **Fictional Contractors (Vendors)** | 15 | Synthetic entities (`CV Karya Tirta Nusantara`, `PT Jalan Mandiri Jaya`, etc.), including seeded conflict-of-interest test fixtures. |
| **AI Agents (Scoped Workers)** | 5 | Planning Agent, Budget Agent, Procurement Agent, Verification Agent, Audit Agent (implemented in Phase 5; identities/scopes modeled in policy engine from Phase 1). |
| **Human Officials** | 3 distinct roles | `BudgetOfficer` (PA/KPA-equivalent), `ContractingOfficer` (PPK-equivalent), `TreasuryApprover` (Payment authorization officer). |
| **Independent Audit Team** | 1 | `AuditTeam` (`Auditor` role: read-only on transactional records + scoped finding/review-case annotation). |
| **Public Information Interface** | 1 | `PublicExplorer` consuming a strict sanitized public-data projection. |

*All monetary figures are illustrative synthetic IDR simulation inputs.*

---

## 3. 18-Stage Integrated Lifecycle vs. First Vertical Slice

### Full 18-Stage Target Lifecycle (Section 3.2)
1. Need identification
2. Community report or evidence submission
3. Project proposal
4. Planning and prioritization
5. Budget allocation
6. Procurement preparation
7. Vendor selection
8. Contract authorization
9. Project execution
10. Progress reporting
11. Independent verification
12. Invoice submission
13. Payment eligibility evaluation (Three-Way Matching)
14. Human payment authorization
15. Settlement simulation
16. Outcome evaluation
17. Asset registration
18. Maintenance and institutional memory

### Step 6 First Vertical Slice (Implemented First)
To establish end-to-end architectural integrity before expanding to all 18 stages and live LLMs, the initial vertical slice executes the core 10-stage path:

```text
Project Proposal
  -> Human Review (Approval)
  -> Budget Reservation
  -> Procurement (Vendor Selection)
  -> Contract Authorization
  -> Delivery Evidence Submission
  -> Independent Verification
  -> Invoice Submission & Three-Way Matching (or OnHold ReviewCase on mismatch)
  -> Human Payment Approval
  -> Simulated Settlement
```

Every stage transition enforces:
1. Valid authenticated actor context (`ActorContext`)
2. Server-side authorization & Separation-of-Duties check
3. Deterministic `PolicyEngine` evaluation (with explicit `PolicyVersion` and reason codes)
4. Explicit state-machine transition preserving upstream references
5. Structured hash-chained `AuditEvent` emission
