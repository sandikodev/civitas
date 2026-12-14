# RFC-0000: [Title]

- **Status:** Draft | Under Review | Accepted | Rejected | Superseded
- **Author(s):** [Name / Handle]
- **Created:** YYYY-MM-DD
- **Related ADRs / Tasks:** [links]

---

## 1. Summary
A brief 2–3 sentence explanation of the proposed architectural, protocol, or workflow change.

## 2. Motivation & Problem Statement
What concrete limitation, failure mode, or milestone requirement does this RFC address? Ground claims in evidence, tests, or primary research rather than speculation.

## 3. Alignment with CIVITAS Principles
Check against [MASTER_PROMPT.md](../../MASTER_PROMPT.md) Section 1.2 & Section 2.2 and [PROJECT_CONTEXT.md](../../PROJECT_CONTEXT.md):
- Does it preserve human authority and due process?
- Does it introduce forbidden scope (tokens, universal scoring, sovereign AI)?
- Does it keep domain logic independent of LLMs and specific infrastructure?

## 4. Detailed Design
Describe domain types, state transitions, policy predicates, API endpoints, database schema changes, or adapter interfaces.

## 5. Security, Threat Model & Privacy Impact
- Trust boundaries crossed ([TRUST_BOUNDARIES.md](../security/TRUST_BOUNDARIES.md))
- New attack surfaces or privilege-escalation paths
- Data classification impact ([DATA_CLASSIFICATION.md](../security/DATA_CLASSIFICATION.md), `UU PDP` / `UU KIP`)
- Audit events and Separation-of-Duties impact

## 6. Testing & Verification Plan
List the exact unit, integration, invariant, and adversarial tests required before marking the change complete.

## 7. Alternatives Considered & Trade-Offs
What simpler or alternative designs were evaluated, and why were they rejected?

## 8. Open Questions & Unresolved Risks
List remaining uncertainties explicitly.
