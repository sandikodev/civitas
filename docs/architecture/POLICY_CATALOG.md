# Policy & Reason Code Catalog

**Active Policy Version:** `v1.0.0` (`PolicyVersion::v1_default()` in `crates/civitas-policy/src/types.rs`)  
**Engine Implementation:** `crates/civitas-policy/src/engine.rs` & three-way match checks in `crates/civitas-workflow/src/service.rs`.

---

## 1. Evaluation Order (Deterministic Pipeline)

`PolicyEngine::evaluate(&PolicyContext)` executes the following predicates in fixed sequential order, stopping at the first rule violation:

1. **Revocation Check (`ACTOR_REVOKED`)** -> `Deny`
2. **Expiry Check (`CREDENTIAL_EXPIRED`)** -> `Deny`
3. **Organization Tenant Boundary (`CROSS_ORG_ACCESS_DENIED`)** -> `Deny`
4. **Project Scope Boundary (`ACTOR_OUT_OF_PROJECT_SCOPE`)** -> `Deny`
5. **Permission Check (`MISSING_PERMISSION_<PERMISSION>`)** -> `Deny`
6. **AI Agent Class 3 Human Gate (`AGENT_CLASS3_HUMAN_APPROVAL_REQUIRED`)** -> `RequireHumanApproval`
7. **Monetary Scope Ceiling (`EXCEEDS_ACTOR_MONETARY_SCOPE`)** -> `RequireHumanApproval`
8. **State Machine Precondition (`INVALID_STATE_FOR_OPERATION`)** -> `Deny`
9. **Separation of Duties & Vendor Conflicts** -> `Deny`
10. **Budget Availability / Ceiling Checks** -> `Deny`
11. **Evidence & Verification Completeness** -> `RequireAdditionalEvidence`
12. **All Checks Passed (`POLICY_CHECKS_PASSED`)** -> `Allow`

---

## 2. Operation -> Permission & State Precondition Matrix

| Operation | Required `Permission` | Class 3 (Human Required)? | Allowed `resource_state` |
|---|---|---|---|
| `CreateProposal` | `ProposeProject` | No | `None` |
| `ReviewProject` | `ReviewProject` | **Yes** | `Proposed`, `UnderReview` |
| `ReserveBudget` | `ReserveBudget` | **Yes** | `Approved` |
| `SelectVendor` | `SelectVendor` | **Yes** | `Funded` |
| `AuthorizeContract` | `AuthorizeContract` | **Yes** | `Procurement` |
| `SubmitDeliveryEvidence` | `SubmitDelivery` | No | `Contracted` |
| `VerifyDelivery` | `VerifyDelivery` | No | `InProgress` |
| `SubmitInvoice` | `SubmitInvoice` | No | `Verification` |
| `ResolveReviewCase` | `ResolveReviewCase` | **Yes** | `OnHold` |
| `AuthorizePayment` | `AuthorizePayment` | **Yes** | `InvoiceMatched` |
| `ExecuteSettlement` | `ExecuteSettlement` | **Yes** | `PaymentAuthorized` |
| `EvaluateOutcome` | `EvaluateOutcome` | No | `Completed` |
| `RegisterAsset` | `RegisterAsset` | No | `Completed` |
| `RecordMaintenance` | `RecordMaintenance` | No | `Completed` |
| `CastGovernanceVote` | `CastGovernanceVote` | **Yes** | `Proposed`, `UnderReview` |
| `SubmitChallenge` | `SubmitChallenge` | No | Any |
| `ResolveChallenge` | `ResolveChallenge` | **Yes** | Any |
| `RecordEnvironmentalMetrics` | `RecordEnvironmentalMetrics` | No | `InProgress`, `Verification`, `Completed` |
| `RecordAuditFinding` | `RecordAuditFinding` | No | Any |
| `ReadInternal` | `ReadInternal` | No | Any |
| `ReadAudit` | `ReadAudit` | No | Any |

---

## 3. Separation-of-Duties (SoD) Rules

| Operation | Disqualified Actors (`StageActors` / `Vendor`) | Reason Code |
|---|---|---|
| `ReviewProject` | `prior_actors.proposer` | `SOD_PROPOSER_CANNOT_REVIEW` |
| `SelectVendor` | `vendor.conflicted_actors` | `VENDOR_CONFLICT_OF_INTEREST` |
| `AuthorizeContract` | `vendor.conflicted_actors` | `VENDOR_CONFLICT_OF_INTEREST` |
| `VerifyDelivery` | `prior_actors.delivery_submitter` | `SOD_SELF_VERIFICATION_FORBIDDEN` |
| `VerifyDelivery` | `prior_actors.proposer`, `procurement_selector`, `contract_authorizer` | `SOD_CONFLICTING_VERIFIER` |
| `AuthorizePayment` | `prior_actors.proposer`, `procurement_selector`, `contract_authorizer`, `delivery_submitter`, `verifier` | `SOD_PAYMENT_CONFLICT_OF_DUTY` |

---

## 4. Complete Reason Code Registry

### Policy Engine Reason Codes (`civitas-policy`)
| Reason Code | `PolicyOutcome` | Trigger Condition |
|---|---|---|
| `POLICY_CHECKS_PASSED` | `Allow` | All deterministic predicates succeeded. |
| `ACTOR_REVOKED` | `Deny` | `actor.revoked == true`. |
| `CREDENTIAL_EXPIRED` | `Deny` | `actor.expires_at <= now`. |
| `CROSS_ORG_ACCESS_DENIED` | `Deny` | `actor.organization_id != resource_org_id` or `scope.organization_id != resource_org_id`. |
| `ACTOR_OUT_OF_PROJECT_SCOPE` | `Deny` | `actor.scope.allowed_projects` does not contain `project_id`. |
| `MISSING_PERMISSION_<PERM>` | `Deny` | Actor lacks the operation's `required_permission`. |
| `AGENT_CLASS3_HUMAN_APPROVAL_REQUIRED` | `RequireHumanApproval` | `actor_type == Agent` attempting a Class 3 human-authority operation. |
| `EXCEEDS_ACTOR_MONETARY_SCOPE` | `RequireHumanApproval` | `transaction_amount > actor.scope.max_transaction_amount`. |
| `INVALID_STATE_FOR_OPERATION` | `Deny` | Project `state` is invalid for the requested operation. |
| `SOD_PROPOSER_CANNOT_REVIEW` | `Deny` | Proposer attempted to review their own proposal. |
| `VENDOR_CONFLICT_OF_INTEREST` | `Deny` | Actor appears in `vendor.conflicted_actors`. |
| `SOD_SELF_VERIFICATION_FORBIDDEN` | `Deny` | Delivery submitter attempted to verify their own evidence. |
| `SOD_CONFLICTING_VERIFIER` | `Deny` | Proposer, vendor selector, or contract authorizer attempted verification. |
| `SOD_PAYMENT_CONFLICT_OF_DUTY` | `Deny` | Proposer, selector, contract officer, submitter, or verifier attempted payment approval. |
| `INSUFFICIENT_BUDGET_SOURCE` | `Deny` | `ReserveBudget` requested amount exceeds `budget_available`. |
| `CONTRACT_EXCEEDS_RESERVED_BUDGET` | `Deny` | `AuthorizeContract` agreed amount exceeds `reserved_budget`. |
| `MISSING_DELIVERY_EVIDENCE` | `RequireAdditionalEvidence` | `VerifyDelivery` called with `evidence_present == false`. |
| `MISSING_DELIVERY_VERIFICATION` | `RequireAdditionalEvidence` | `SubmitInvoice` called when `verification_passed == false`. |

### Workflow & Three-Way Matching Hold Reason Codes (`civitas-workflow`)
| Reason Code | Resulting State / Effect | Trigger Condition |
|---|---|---|
| `HUMAN_REVIEW_HOLD` | `OnHold` + `ReviewCase` | Reviewer sets `approve: false` during `review_project_proposal`. |
| `VERIFICATION_FAILED` | `OnHold` + `ReviewCase` | Independent verifier sets `passed: false` during `verify_delivery`. |
| `VENDOR_MISMATCH` | `OnHold` + `ReviewCase` | `invoice.vendor_id != contract.vendor_id`. |
| `QUANTITY_EXCEEDS_PO` | `OnHold` + `ReviewCase` | `invoice.invoiced_quantity > po.ordered_quantity`. |
| `QUANTITY_EXCEEDS_VERIFIED_DELIVERY` | `OnHold` + `ReviewCase` | `invoice.invoiced_quantity > verification.accepted_quantity`. |
| `AMOUNT_EXCEEDS_CONTRACT` | `OnHold` + `ReviewCase` | `invoice.invoiced_amount > contract.agreed_amount`. |
| `VERIFICATION_NOT_PASSED` | `OnHold` + `ReviewCase` | Underlying `verification.passed == false`. |
| `DUPLICATE_INVOICE` | `409 Conflict` (`WorkflowError::DuplicateInvoice`) | `external_invoice_number` already exists for the same `contract_id` or `vendor_id`. |
