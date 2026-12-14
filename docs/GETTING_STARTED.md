# Getting Started with the CIVITAS Public Works Simulator

This guide explains how to build, test, and exercise the initial Rust vertical slice of the **CIVITAS Public Works Simulator** locally.

> **Important:** All data, budgets (`IDR`), vendors, and actors in this simulator are **synthetic fixtures**. Never enter real government credentials or real citizen PII.

---

## 1. Prerequisites

### Required to Compile & Test Rust Workspace
- **Rust toolchain:** Stable Rust (`1.85+`, tested design against `1.95.0` / Rust 2024 edition) with `rustfmt` and `clippy` components.
- **C compiler & libc development headers:** Required by Cargo to build host `build.rs` scripts and proc-macro crates (`serde_derive`, `tokio-macros`, etc.):
  - **Debian / Ubuntu:** `sudo apt-get update && sudo apt-get install -y build-essential pkg-config`
  - **macOS:** `xcode-select --install`
  - *(Note: If running inside a minimal container lacking `gcc` / `libc6-dev`, `cargo fmt --check` will work, while `cargo check`/`cargo test` will fail at `linker 'cc' not found` — see [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).)*

### Optional (Target Authoritative PostgreSQL Setup)
- **Docker & Docker Compose** (for [docker-compose.yml](../docker-compose.yml) running PostgreSQL 16 with [migrations/0001_initial_schema.sql](../migrations/0001_initial_schema.sql)).
- Note: The current Phase 1–2 API server persists state atomically to a local JSON snapshot (`LocalFileRepository`) so you can run the full simulator without an external PostgreSQL daemon.

---

## 2. Verify Formatting, Lints, and Tests

From the repository root:

```bash
# 1. Check code formatting
cargo fmt --check

# 2. Compile all crates, binaries, and tests
cargo check --all-targets

# 3. Run strict Clippy lints
cargo clippy --all-targets -- -D warnings

# 4. Run unit, workflow invariant, and HTTP API integration tests
cargo test --workspace
```

---

## 3. Run the Simulator API Server

```bash
# Optional environment variables (defaults shown)
export CIVITAS_DATA_FILE="data/civitas_state.json"
export CIVITAS_BIND_ADDR="127.0.0.1:8080"
export RUST_LOG="info"

cargo run -p civitas-api-server
```

Verify liveness:

```bash
curl -s http://127.0.0.1:8080/api/v1/health
```

Expected response:
```json
{"status":"ok","service":"civitas-api-server","policy_version":"v1.0.0"}
```

---

## 4. Walk Through the 10-Step Vertical Slice via `curl`

Below is a complete synthetic simulation using distinct actor UUIDs (enforcing Separation of Duties). Generate fresh UUIDs (e.g., via `uuidgen` or Python `uuid.uuid4()`):

```bash
ORG_ID="11111111-1111-4111-8111-111111111111"
PROPOSER_ID="22222222-2222-4222-8222-222222222221"
BUDGET_AUTH_ID="22222222-2222-4222-8222-222222222222"
PROCUREMENT_ID="22222222-2222-4222-8222-222222222223"
CONTRACTING_ID="22222222-2222-4222-8222-222222222224"
SUBMITTER_ID="22222222-2222-4222-8222-222222222225"
VERIFIER_ID="22222222-2222-4222-8222-222222222226"
TREASURY_ID="22222222-2222-4222-8222-222222222227"
AUDITOR_ID="22222222-2222-4222-8222-222222222228"
```

### Seed Synthetic Budget Source & Vendor

```bash
# Save returned "id" as BUDGET_ID
curl -s -X POST http://127.0.0.1:8080/api/v1/simulation/budget-sources \
  -H "Content-Type: application/json" \
  -d "{\"organization_id\":\"$ORG_ID\",\"code\":\"APBD-INFRA-2026\",\"name\":\"Regional Infrastructure Fund\",\"fiscal_year\":2026,\"ceiling_idr\":500000000}"

# Save returned "id" as VENDOR_ID
curl -s -X POST http://127.0.0.1:8080/api/v1/simulation/vendors \
  -H "Content-Type: application/json" \
  -d '{"registration_code":"VND-001","name":"CV Karya Tirta Nusantara"}'
```

### Execute the 10-Stage Workflow

*(Replace `<PROJECT_ID>`, `<BUDGET_ID>`, and `<VENDOR_ID>` with the UUIDs returned above.)*

1. **Create Proposal (`Proposer`):**
   ```bash
   curl -s -X POST http://127.0.0.1:8080/api/v1/projects \
     -H "Content-Type: application/json" \
     -H "x-actor-id: $PROPOSER_ID" -H "x-org-id: $ORG_ID" -H "x-actor-role: Proposer" \
     -d '{"title":"Drainage repair","category":"Drainage","description":"Culvert repair","estimated_budget_idr":250000000}'
   ```
2. **Human Review (`BudgetAuthority` != Proposer):**
   *(Try calling this with `$PROPOSER_ID` first—the server rejects self-review with `403 Forbidden` and `SOD_PROPOSER_CANNOT_REVIEW`!)*
   ```bash
   curl -s -X POST http://127.0.0.1:8080/api/v1/projects/<PROJECT_ID>/review \
     -H "Content-Type: application/json" \
     -H "x-actor-id: $BUDGET_AUTH_ID" -H "x-org-id: $ORG_ID" -H "x-actor-role: BudgetAuthority" \
     -d '{"approve":true,"note":"Verified municipal drainage need"}'
   ```
3. **Reserve Budget (`BudgetAuthority`):**
   ```bash
   curl -s -X POST http://127.0.0.1:8080/api/v1/projects/<PROJECT_ID>/budget-reservations \
     -H "Content-Type: application/json" \
     -H "x-actor-id: $BUDGET_AUTH_ID" -H "x-org-id: $ORG_ID" -H "x-actor-role: BudgetAuthority" \
     -d '{"budget_source_id":"<BUDGET_ID>","amount_idr":250000000}'
   ```
4. **Select Vendor (`ProcurementOfficer`):**
   ```bash
   curl -s -X POST http://127.0.0.1:8080/api/v1/projects/<PROJECT_ID>/procurements \
     -H "Content-Type: application/json" \
     -H "x-actor-id: $PROCUREMENT_ID" -H "x-org-id: $ORG_ID" -H "x-actor-role: ProcurementOfficer" \
     -d '{"vendor_id":"<VENDOR_ID>","method":"EPurchasing","quoted_amount_idr":240000000}'
   ```
5. **Authorize Contract & PO (`ContractingOfficer`):**
   ```bash
   curl -s -X POST http://127.0.0.1:8080/api/v1/projects/<PROJECT_ID>/contracts \
     -H "Content-Type: application/json" \
     -H "x-actor-id: $CONTRACTING_ID" -H "x-org-id: $ORG_ID" -H "x-actor-role: ContractingOfficer" \
     -d '{"agreed_amount_idr":240000000,"ordered_quantity":100}'
   ```
6. **Submit Delivery Evidence (`DeliverySubmitter`):**
   ```bash
   curl -s -X POST http://127.0.0.1:8080/api/v1/projects/<PROJECT_ID>/deliveries \
     -H "Content-Type: application/json" \
     -H "x-actor-id: $SUBMITTER_ID" -H "x-org-id: $ORG_ID" -H "x-actor-role: DeliverySubmitter" \
     -d '{"delivered_quantity":100,"evidence_sha256":"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"}'
   ```
7. **Independent Verification (`IndependentVerifier`):**
   ```bash
   curl -s -X POST http://127.0.0.1:8080/api/v1/projects/<PROJECT_ID>/verifications \
     -H "Content-Type: application/json" \
     -H "x-actor-id: $VERIFIER_ID" -H "x-org-id: $ORG_ID" -H "x-actor-role: IndependentVerifier" \
     -d '{"accepted_quantity":100,"passed":true,"notes":"100 units inspected on site"}'
   ```
8. **Submit Invoice & Three-Way Match (`DeliverySubmitter`):**
   *(Try submitting `invoiced_quantity: 120` or `invoiced_amount_idr: 260000000` to watch the system automatically place the project into `OnHold` and open a `ReviewCase` instead of paying!)*
   ```bash
   curl -s -X POST http://127.0.0.1:8080/api/v1/projects/<PROJECT_ID>/invoices \
     -H "Content-Type: application/json" \
     -H "x-actor-id: $SUBMITTER_ID" -H "x-org-id: $ORG_ID" -H "x-actor-role: DeliverySubmitter" \
     -d '{"vendor_id":"<VENDOR_ID>","external_invoice_number":"INV-2026-001","invoiced_quantity":100,"invoiced_amount_idr":240000000}'
   ```
9. **Human Payment Authorization (`TreasuryApprover`):**
   ```bash
   curl -s -X POST http://127.0.0.1:8080/api/v1/projects/<PROJECT_ID>/payment-authorizations \
     -H "Content-Type: application/json" \
     -H "x-actor-id: $TREASURY_ID" -H "x-org-id: $ORG_ID" -H "x-actor-role: TreasuryApprover" \
     -d '{"rationale":"Three-way match verified against contract and BAST"}'
   ```
10. **Simulated Idempotent Settlement (`TreasuryApprover`):**
    ```bash
    curl -s -X POST http://127.0.0.1:8080/api/v1/projects/<PROJECT_ID>/settlements \
      -H "Content-Type: application/json" \
      -H "x-actor-id: $TREASURY_ID" -H "x-org-id: $ORG_ID" -H "x-actor-role: TreasuryApprover" \
      -d '{"idempotency_key":"settle-req-001"}'
    ```

### Inspect Audit Integrity & Public Transparency View

```bash
# Auditor verifies cryptographic hash chain
curl -s http://127.0.0.1:8080/api/v1/audit/verify \
  -H "x-actor-id: $AUDITOR_ID" -H "x-org-id: $ORG_ID" -H "x-actor-role: Auditor"

# Public Explorer reads sanitized summary (no actor PII or internal notes)
curl -s http://127.0.0.1:8080/api/v1/public/projects/<PROJECT_ID>
```
