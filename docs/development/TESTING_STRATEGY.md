# Testing Strategy

**Document Status:** Phase 0/1 Quality Assurance Plan (`MASTER_PROMPT.md` Section 15)

---

## 1. Verification Philosophy

> *"Do not consider an implementation complete merely because it compiles. Every security or business invariant must have an automated test."*

## 2. Test Layers

| Layer | Scope | Tooling | Location |
|---|---|---|---|
| **Unit Tests** | Strongly typed IDs, integer `Money` overflow/underflow, `ProjectState` transitions, `PolicyEngine` outcomes, SoD rules, expiry/revocation, SHA-256 audit hash-chain verification | `cargo test` | Inline `#[cfg(test)]` modules in `civitas-domain`, `civitas-policy`, `civitas-audit` |
| **Integration Tests** | End-to-end 10-step vertical slice (`Proposal -> Settlement`), three-way matching hold & resolution, `LocalFileRepository` persistence across reload, Axum `/api/v1` HTTP routes & status codes | `cargo test`, `tower::ServiceExt` | `crates/civitas-workflow/tests/`, `apps/api-server/tests/` |
| **Invariant Tests** | Automated verification of Section 15.3 security & financial invariants (see checklist below) | `cargo test` | `crates/civitas-workflow/tests/invariants.rs` |
| **Adversarial Tests** | Concurrent/duplicate settlements, forged/mismatched delivery quantities, out-of-scope agent attempts, prompt-injection text payloads in descriptions, expired/revoked actors, IDOR/public projection checks | `cargo test` | `crates/civitas-workflow/tests/adversarial.rs` (expanded in Phase 7) |
| **Property-Based Testing** | Randomized money arithmetic & state-machine transition invariants (Phase 4/7 once `proptest` is added) | `proptest` (Planned) | `tests/` (Phase 4/7) |

---

## 3. Section 15.3 Mandatory Invariant Coverage Matrix

| # | Invariant | Target Status in First Vertical Slice |
|---|---|---|
| 1 | Over-budget allocations cannot be approved | Automated test |
| 2 | Duplicate invoices cannot be paid twice | Automated test |
| 3 | Out-of-scope agents cannot execute operations | Automated test |
| 4 | Missing or mismatched evidence creates a reviewable hold (`OnHold`) | Automated test |
| 5 | Unauthorized contract changes/authorizations are rejected | Automated test |
| 6 | Conflicting duties (SoD) cannot be combined improperly | Automated test |
| 7 | Inconsistent delivery evidence/quantities trigger escalation/hold | Automated test |
| 8 | An expired or revoked permission cannot authorize a transaction | Automated test |
| 9 | A failed/absent LLM request cannot bypass deterministic policy | Architectural invariant + deterministic test |
| 10 | An administrator cannot silently erase audit history via application ops | No delete API + chain verification tamper test |
| 11 | An agent cannot approve its own generated evidence | Automated test (Policy SoD test) |
| 12 | Repeated requests cannot duplicate financial effects (idempotency) | Automated test |
| 13 | Unauthorized users cannot access/mutate protected resources across orgs | Automated test |
| 14 | Public interfaces cannot expose restricted internal records | Automated test (`PublicProjectView` API test) |
| 15 | Policy changes cannot retroactively rewrite historical decisions | Automated test (decision bound to `PolicyVersion`) |
