use axum::body::Body;
use civitas_api_server::build_router;
use civitas_domain::{ActorId, OrganizationId};
use civitas_policy::PolicyEngine;
use civitas_workflow::{InMemoryRepository, WorkflowService};
use http::{Request, StatusCode};
use http_body_util::BodyExt;
use serde_json::{Value, json};
use tower::ServiceExt;

async fn send_json(
    app: &axum::Router,
    method: &str,
    uri: &str,
    headers: &[(&str, String)],
    body: Option<Value>,
) -> (StatusCode, Value) {
    let mut builder = Request::builder().method(method).uri(uri);
    for (k, v) in headers {
        builder = builder.header(*k, v.as_str());
    }
    let req = match body {
        Some(b) => builder
            .header("content-type", "application/json")
            .body(Body::from(b.to_string()))
            .expect("req"),
        None => builder.body(Body::empty()).expect("req"),
    };
    let resp = app.clone().oneshot(req).await.expect("response");
    let status = resp.status();
    let bytes = resp.into_body().collect().await.expect("body").to_bytes();
    let parsed: Value = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
    (status, parsed)
}

#[tokio::test]
async fn api_vertical_slice_and_public_projection() {
    let svc = WorkflowService::new(InMemoryRepository::new(), PolicyEngine::default());
    let app = build_router(svc);

    let org = OrganizationId::new_v4().to_string();
    let proposer = ActorId::new_v4().to_string();
    let budget_auth = ActorId::new_v4().to_string();
    let procurement = ActorId::new_v4().to_string();
    let contracting = ActorId::new_v4().to_string();
    let submitter = ActorId::new_v4().to_string();
    let verifier = ActorId::new_v4().to_string();
    let treasury = ActorId::new_v4().to_string();
    let auditor = ActorId::new_v4().to_string();

    // Health check
    let (status, health) = send_json(&app, "GET", "/api/v1/health", &[], None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(health["status"], "ok");

    // Seed budget source & vendor
    let (status, budget) = send_json(
        &app,
        "POST",
        "/api/v1/simulation/budget-sources",
        &[],
        Some(json!({
            "organization_id": org,
            "code": "APBD-2026",
            "name": "Infrastructure Pool",
            "fiscal_year": 2026,
            "ceiling_idr": 500_000_000
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    let budget_id = budget["id"].as_str().expect("budget id");

    let (status, vendor) = send_json(
        &app,
        "POST",
        "/api/v1/simulation/vendors",
        &[],
        Some(json!({
            "registration_code": "VND-100",
            "name": "PT Jalan Mandiri"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    let vendor_id = vendor["id"].as_str().expect("vendor id");

    // 1. Create Proposal
    let (status, proj) = send_json(
        &app,
        "POST",
        "/api/v1/projects",
        &[
            ("x-actor-id", proposer.clone()),
            ("x-org-id", org.clone()),
            ("x-actor-role", "Proposer".to_string()),
        ],
        Some(json!({
            "title": "Street lighting",
            "category": "Lighting",
            "description": "Install solar LED street lamps",
            "estimated_budget_idr": 100_000_000
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    let pid = proj["id"].as_str().expect("pid");

    // Unauthorized self-review fails with 403
    let (status, _) = send_json(
        &app,
        "POST",
        &format!("/api/v1/projects/{pid}/review"),
        &[
            ("x-actor-id", proposer.clone()),
            ("x-org-id", org.clone()),
            ("x-actor-role", "Proposer".to_string()),
        ],
        Some(json!({ "approve": true, "note": "Self-approve" })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // 2. Human Review
    let (status, _) = send_json(
        &app,
        "POST",
        &format!("/api/v1/projects/{pid}/review"),
        &[
            ("x-actor-id", budget_auth.clone()),
            ("x-org-id", org.clone()),
            ("x-actor-role", "BudgetAuthority".to_string()),
        ],
        Some(json!({ "approve": true, "note": "Approved for funding" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // 3. Budget Reservation
    let (status, _) = send_json(
        &app,
        "POST",
        &format!("/api/v1/projects/{pid}/budget-reservations"),
        &[
            ("x-actor-id", budget_auth.clone()),
            ("x-org-id", org.clone()),
            ("x-actor-role", "BudgetAuthority".to_string()),
        ],
        Some(json!({ "budget_source_id": budget_id, "amount_idr": 100_000_000 })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // 4. Procurement
    let (status, _) = send_json(
        &app,
        "POST",
        &format!("/api/v1/projects/{pid}/procurements"),
        &[
            ("x-actor-id", procurement.clone()),
            ("x-org-id", org.clone()),
            ("x-actor-role", "ProcurementOfficer".to_string()),
        ],
        Some(json!({
            "vendor_id": vendor_id,
            "method": "EPurchasing",
            "quoted_amount_idr": 95_000_000
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // 5. Contract
    let (status, _) = send_json(
        &app,
        "POST",
        &format!("/api/v1/projects/{pid}/contracts"),
        &[
            ("x-actor-id", contracting.clone()),
            ("x-org-id", org.clone()),
            ("x-actor-role", "ContractingOfficer".to_string()),
        ],
        Some(json!({ "agreed_amount_idr": 95_000_000, "ordered_quantity": 25 })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // 6. Delivery Evidence
    let (status, _) = send_json(
        &app,
        "POST",
        &format!("/api/v1/projects/{pid}/deliveries"),
        &[
            ("x-actor-id", submitter.clone()),
            ("x-org-id", org.clone()),
            ("x-actor-role", "DeliverySubmitter".to_string()),
        ],
        Some(json!({
            "delivered_quantity": 25,
            "evidence_sha256": "deadbeef0123456789"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // 7. Verification
    let (status, _) = send_json(
        &app,
        "POST",
        &format!("/api/v1/projects/{pid}/verifications"),
        &[
            ("x-actor-id", verifier.clone()),
            ("x-org-id", org.clone()),
            ("x-actor-role", "IndependentVerifier".to_string()),
        ],
        Some(json!({
            "accepted_quantity": 25,
            "passed": true,
            "notes": "25 poles installed and tested"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // 8. Invoice Matching
    let (status, inv_res) = send_json(
        &app,
        "POST",
        &format!("/api/v1/projects/{pid}/invoices"),
        &[
            ("x-actor-id", submitter.clone()),
            ("x-org-id", org.clone()),
            ("x-actor-role", "DeliverySubmitter".to_string()),
        ],
        Some(json!({
            "vendor_id": vendor_id,
            "external_invoice_number": "INV-SL-01",
            "invoiced_quantity": 25,
            "invoiced_amount_idr": 95_000_000
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(inv_res["match_status"], "matched");

    // 9. Human Payment Approval
    let (status, _) = send_json(
        &app,
        "POST",
        &format!("/api/v1/projects/{pid}/payment-authorizations"),
        &[
            ("x-actor-id", treasury.clone()),
            ("x-org-id", org.clone()),
            ("x-actor-role", "TreasuryApprover".to_string()),
        ],
        Some(json!({ "rationale": "3-way match verified" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // 10. Settlement
    let (status, settle_res) = send_json(
        &app,
        "POST",
        &format!("/api/v1/projects/{pid}/settlements"),
        &[
            ("x-actor-id", treasury.clone()),
            ("x-org-id", org.clone()),
            ("x-actor-role", "TreasuryApprover".to_string()),
        ],
        Some(json!({ "idempotency_key": "api-settle-1" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(settle_res["project"]["state"], "Completed");

    // Auditor chain check
    let (status, verify_res) = send_json(
        &app,
        "GET",
        "/api/v1/audit/verify",
        &[
            ("x-actor-id", auditor),
            ("x-org-id", org.clone()),
            ("x-actor-role", "Auditor".to_string()),
        ],
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(verify_res["valid"], Value::Bool(true));

    // Public Explorer projection must NOT expose internal stage_actors or created_by
    let (status, pub_res) = send_json(
        &app,
        "GET",
        &format!("/api/v1/public/projects/{pid}"),
        &[],
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(pub_res["state"], "Completed");
    assert!(pub_res.get("created_by").is_none());
    assert!(pub_res.get("stage_actors").is_none());

    // Post-completion Stage 16–18: Outcome Evaluation -> Asset Registration -> Maintenance
    let (status, eval_res) = send_json(
        &app,
        "POST",
        &format!("/api/v1/projects/{pid}/outcome-evaluations"),
        &[
            ("x-actor-id", verifier),
            ("x-org-id", org.clone()),
            ("x-actor-role", "IndependentVerifier".to_string()),
        ],
        Some(json!({
            "impact_score": 5,
            "beneficiary_summary": "1,200 residents gain illuminated pedestrian corridor",
            "environmental_notes": "Solar LED lowers municipal grid draw"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(eval_res["impact_score"], 5);

    let (status, asset_res) = send_json(
        &app,
        "POST",
        &format!("/api/v1/projects/{pid}/assets"),
        &[
            ("x-actor-id", contracting.clone()),
            ("x-org-id", org.clone()),
            ("x-actor-role", "ContractingOfficer".to_string()),
        ],
        Some(json!({
            "asset_code": "AST-SL-2026-001",
            "name": "Solar Street Lighting Corridor Sector 4"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    let asset_id = asset_res["id"].as_str().expect("asset_id");

    let (status, maint_res) = send_json(
        &app,
        "POST",
        &format!("/api/v1/assets/{asset_id}/maintenance"),
        &[
            ("x-actor-id", contracting),
            ("x-org-id", org.clone()),
            ("x-actor-role", "ContractingOfficer".to_string()),
        ],
        Some(json!({
            "summary": "Quarterly battery & solar panel inspection",
            "cost_idr": 1_500_000
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(maint_res["cost"]["amount"], 1_500_000);

    // Double-entry trial balance & OpenAPI spec endpoint
    let (status, tb) = send_json(
        &app,
        "GET",
        "/api/v1/ledger/trial-balance",
        &[
            ("x-actor-id", ActorId::new_v4().to_string()),
            ("x-org-id", org.clone()),
            ("x-actor-role", "Auditor".to_string()),
        ],
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(tb["balanced"], Value::Bool(true));
    assert_eq!(tb["trial_balance_net_idr"], 0);

    let (status, spec) = send_json(&app, "GET", "/api/v1/openapi.json", &[], None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(spec["openapi"], "3.1.0");

    // Environmental metrics + Challenge + Checkpoint + OCDS sanitized export
    let (status, env_res) = send_json(
        &app,
        "POST",
        &format!("/api/v1/projects/{pid}/environmental-metrics"),
        &[
            ("x-actor-id", ActorId::new_v4().to_string()),
            ("x-org-id", org.clone()),
            ("x-actor-role", "IndependentVerifier".to_string()),
        ],
        Some(json!({
            "waste_managed_kg": 450,
            "energy_saved_kwh": 2100,
            "compliance_notes": "Zero hazardous e-waste discharge verified"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(env_res["environmental_metrics"]["energy_saved_kwh"], 2100);

    let (status, chal_res) = send_json(
        &app,
        "POST",
        &format!("/api/v1/projects/{pid}/challenges"),
        &[
            ("x-actor-id", proposer),
            ("x-org-id", org.clone()),
            ("x-actor-role", "Proposer".to_string()),
        ],
        Some(json!({
            "reason": "Pole numbering typo in public ledger summary",
            "requested_correction": "Update corridor pole range to P-01..P-30"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    let cid = chal_res["challenge"]["id"].as_str().expect("challenge_id");

    let (status, res_chal) = send_json(
        &app,
        "POST",
        &format!("/api/v1/projects/{pid}/challenges/{cid}/resolve"),
        &[
            ("x-actor-id", ActorId::new_v4().to_string()),
            ("x-org-id", org.clone()),
            ("x-actor-role", "Auditor".to_string()),
        ],
        Some(json!({
            "uphold": true,
            "resolution_rationale": "Verified and corrected pole range label"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(res_chal["status"], "UpheldCorrectionApplied");

    let (status, ckpt) = send_json(
        &app,
        "GET",
        "/api/v1/audit/checkpoint",
        &[
            ("x-actor-id", ActorId::new_v4().to_string()),
            ("x-org-id", org),
            ("x-actor-role", "Auditor".to_string()),
        ],
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(ckpt["hmac_sha256"].as_str().is_some());

    let (status, ocds) = send_json(&app, "GET", "/api/v1/public/ocds", &[], None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(ocds["version"], "1.1");
    assert!(!ocds["releases"].as_array().expect("releases").is_empty());
}
