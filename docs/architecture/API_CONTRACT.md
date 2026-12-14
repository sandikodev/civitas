# CIVITAS HTTP API Contract (`/api/v1`)

**Implementation:** `apps/api-server/src/lib.rs`  
**Content Type:** `application/json`

---

## 1. Authentication & Actor Headers (Phase 1 Simulator Contract)

All authenticated `/api/v1/*` routes (all routes except `/api/v1/health`, `/api/v1/simulation/*`, and `/api/v1/public/*`) extract an `ActorContext` server-side from explicit headers:

| Header | Required | Format / Allowed Values |
|---|---|---|
| `x-actor-id` | Yes | UUID (`ActorId`) |
| `x-org-id` | Yes | UUID (`OrganizationId`) |
| `x-actor-role` | Yes | `Proposer`, `BudgetAuthority`, `ProcurementOfficer`, `ContractingOfficer`, `DeliverySubmitter`, `IndependentVerifier`, `TreasuryApprover`, `Auditor`, `AgentPlanning`, `AgentBudget`, `AgentProcurement`, `AgentVerification`, `AgentAudit` |
| `x-actor-type` | No (default `human`) | `human` \| `agent` |

> **Security Limitation:** Header-based actor binding is strictly for Phase 1–2 local simulation testing (`docs/KNOWN_LIMITATIONS.md`). Phase 3 replaces this extractor with cryptographic OIDC/JWT token verification.

---

## 2. Standard Error Response Schema

All non-2xx responses return JSON matching `ErrorBody`:

```json
{
  "error_code": "POLICY_BLOCKED",
  "message": "policy outcome: Deny",
  "reason_codes": ["SOD_PAYMENT_CONFLICT_OF_DUTY"]
}
```

| HTTP Status | `error_code` | Meaning |
|---|---|---|
| `400 Bad Request` | `BAD_REQUEST` / `DOMAIN_VALIDATION_ERROR` | Malformed UUID, negative money, empty required text, or invalid state transition. |
| `401 Unauthorized` | `UNAUTHORIZED` | Missing or invalid actor headers. |
| `403 Forbidden` | `POLICY_BLOCKED` | Policy outcome `Deny` or `RequireHumanApproval`. |
| `404 Not Found` | `NOT_FOUND` | Unknown project, vendor, budget source, or review case. |
| `409 Conflict` | `DUPLICATE_INVOICE` / `CONFLICT` | Duplicate invoice number or missing upstream workflow artifact. |
| `422 Unprocessable Entity` | `POLICY_BLOCKED` | Policy outcome `RequireAdditionalEvidence` or `EscalateForReview`. |
| `500 Internal Server Error` | `AUDIT_INTEGRITY_FAILURE` / `STORAGE_ERROR` | Storage fault or audit hash-chain verification failure. |

---

## 3. Endpoint Reference

### Health & Simulation Setup
- `GET /api/v1/health` -> `200 OK`
  - Response: `{ "status": "ok", "service": "civitas-api-server", "policy_version": "v1.0.0" }`
- `POST /api/v1/simulation/budget-sources` -> `201 Created`
  - Body: `{ "organization_id": "<uuid>", "code": "APBD-INFRA-2026", "name": "...", "fiscal_year": 2026, "ceiling_idr": 500000000 }`
- `POST /api/v1/simulation/vendors` -> `201 Created`
  - Body: `{ "registration_code": "VND-001", "name": "CV Karya Tirta", "conflicted_actors": ["<uuid>"] }`

### Workflow Endpoints (Authenticated)
1. `POST /api/v1/projects` -> `201 Created` (Requires `Proposer` / `ProposeProject`)
   - Body: `{ "title": "...", "category": "...", "description": "...", "estimated_budget_idr": 250000000 }`
2. `GET /api/v1/projects/{id}` -> `200 OK` (Requires `ReadInternal` + matching `x-org-id`)
3. `POST /api/v1/projects/{id}/review` -> `200 OK` (Requires `BudgetAuthority` != Proposer)
   - Body: `{ "approve": true, "note": "..." }`
4. `POST /api/v1/projects/{id}/budget-reservations` -> `200 OK` (Requires `BudgetAuthority`)
   - Body: `{ "budget_source_id": "<uuid>", "amount_idr": 250000000 }`
5. `POST /api/v1/projects/{id}/procurements` -> `200 OK` (Requires `ProcurementOfficer`, not conflicted with vendor)
   - Body: `{ "vendor_id": "<uuid>", "method": "EPurchasing" | "MiniCompetition" | "Tender" | "DirectProcurement", "quoted_amount_idr": 240000000 }`
6. `POST /api/v1/projects/{id}/contracts` -> `200 OK` (Requires `ContractingOfficer`, `agreed_amount_idr <= reserved`, `ordered_quantity > 0`)
   - Body: `{ "agreed_amount_idr": 240000000, "ordered_quantity": 100 }`
7. `POST /api/v1/projects/{id}/deliveries` -> `200 OK` (Requires `DeliverySubmitter`)
   - Body: `{ "delivered_quantity": 100, "evidence_sha256": "<hex>" }`
8. `POST /api/v1/projects/{id}/verifications` -> `200 OK` (Requires `IndependentVerifier` != Proposer/Procurement/Contracting/Submitter)
   - Body: `{ "accepted_quantity": 100, "passed": true, "notes": "..." }`
9. `POST /api/v1/projects/{id}/invoices` -> `200 OK` (Requires `DeliverySubmitter`)
   - Body: `{ "vendor_id": "<uuid>", "external_invoice_number": "INV-2026-001", "invoiced_quantity": 100, "invoiced_amount_idr": 240000000 }`
   - Response (`InvoiceSubmissionOutcome`): tagged by `"match_status": "matched"` (`state: "InvoiceMatched"`) OR `"match_status": "placed_on_hold"` (`state: "OnHold"` + `review_case`).
10. `POST /api/v1/projects/{id}/review-cases/{case_id}/resolve` -> `200 OK` (Requires `ContractingOfficer` or `TreasuryApprover`)
    - Body: `{ "return_to_verification": true, "resolution_note": "..." }`
11. `POST /api/v1/projects/{id}/payment-authorizations` -> `200 OK` (Requires `TreasuryApprover` != Proposer/Procurement/Contracting/Submitter/Verifier)
    - Body: `{ "rationale": "..." }`
12. `POST /api/v1/projects/{id}/settlements` -> `200 OK` (Requires `TreasuryApprover`, idempotent per `idempotency_key`)
    - Body: `{ "idempotency_key": "settle-req-001" }`

### Governance Deliberation, Challenges & Environmental Metrics (Authenticated)
- `GET/POST /api/v1/projects/{id}/votes` -> `200 OK` (Cast/list pluggable governance votes; SoD prevents proposer self-vote and duplicate votes)
- `GET/POST /api/v1/projects/{id}/challenges` -> `200 OK` / `201 Created` (Submit or list due-process challenge & data correction requests)
- `POST /api/v1/projects/{id}/challenges/{challenge_id}/resolve` -> `200 OK` (Resolve challenge; enforces challenger != resolver SoD)
- `POST /api/v1/projects/{id}/environmental-metrics` -> `200 OK` (Record waste & energy sustainability accountability metrics)

### Auditor Endpoints
- `GET /api/v1/ledger/trial-balance` -> `200 OK` (Requires `ReadAudit`) -> `{ "trial_balance_net_idr": 0, "balanced": true }`
- `POST /api/v1/projects/{id}/outcome-evaluations` -> `200 OK` (Requires `EvaluateOutcome` on `Completed` project)
- `POST /api/v1/projects/{id}/assets` -> `201 Created` (Requires `RegisterAsset` on `Completed` project)
- `GET /api/v1/assets` -> `200 OK` (Authenticated internal read)
- `POST /api/v1/assets/{asset_id}/maintenance` -> `201 Created` (Requires `RecordMaintenance`)
- `GET /api/v1/audit/events` -> `200 OK` (Requires `ReadAudit` e.g. `Auditor`)
- `GET /api/v1/audit/verify` -> `200 OK` (Requires `ReadAudit`) -> `{ "valid": true, "event_count": 10 }`
- `GET /api/v1/audit/checkpoint` -> `200 OK` (Requires `ReadAudit`) -> Signed RFC 2104 HMAC-SHA256 `AuditCheckpoint`
- `GET /api/v1/audit/findings` & `POST /api/v1/audit/findings` -> `200 OK` / `201 Created` (Requires `ReadAudit` / `RecordAuditFinding`)
- `GET /api/v1/openapi.json` -> `200 OK` -> OpenAPI 3.1 JSON specification

### Public Explorer Endpoints (Deliberate Sanitized Projection)
- `GET /api/v1/public/ocds` -> `200 OK` -> Sanitized OCDS 1.1 public procurement release package (no internal actor PII)
- `GET /api/v1/public/reports` & `POST /api/v1/public/reports` -> `200 OK` / `201 Created` (Sanitized `CommunityReport` submissions without citizen PII)
- `GET /api/v1/public/projects` -> `200 OK` -> Array of `PublicProjectView`
- `GET /api/v1/public/projects/{id}` -> `200 OK` -> Single `PublicProjectView`:
  ```json
  {
    "project_id": "<uuid>",
    "title": "Street lighting",
    "category": "Lighting",
    "state": "Completed",
    "estimated_budget": { "amount": 100000000, "currency": "IDR", "scale": 0 },
    "contracted_amount": { "amount": 95000000, "currency": "IDR", "scale": 0 },
    "settled_amount": { "amount": 95000000, "currency": "IDR", "scale": 0 },
    "updated_at": "2026-12-14T06:00:00Z"
  }
  ```
  *Omits `created_by`, `stage_actors`, internal notes, `review_cases`, and `audit_events`.*
