//! Versioned HTTP API (`/api/v1`) for the CIVITAS Public Works Simulator.
//!
//! Note on Phase 1 Auth Extraction:
//! In this initial laboratory vertical slice, actor context is extracted from explicit request
//! headers (`X-Actor-Id`, `X-Actor-Type`, `X-Actor-Role`, `X-Org-Id`) to test server-side
//! policy enforcement and separation of duties. Production/Phase 3 replaces header extraction
//! with cryptographic OIDC/JWT token verification.

use axum::{
    Json, Router,
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use civitas_domain::{
    ActorContext, ActorId, ActorType, AgentRole, AssetId, AuditSeverity, AuthorityScope,
    BudgetSource, BudgetSourceId, ChallengeId, DeliberationMode, Money, OrganizationId,
    ProcurementMethod, ProjectId, ReviewCaseId, Role, Vendor, VendorId,
};
use civitas_policy::{PolicyEngine, PolicyOutcome};
use civitas_workflow::{
    AuthorizeContractCmd, AuthorizePaymentCmd, CastGovernanceVoteCmd, CivitasRepository,
    CreateProposalCmd, EvaluateOutcomeCmd, RecordAuditFindingCmd, RecordEnvironmentalMetricsCmd,
    RecordMaintenanceCmd, RegisterAssetCmd, ReserveBudgetCmd, ResolveChallengeCmd,
    ResolveReviewCaseCmd, ReviewProposalCmd, SelectVendorCmd, SettlePaymentCmd, SubmitChallengeCmd,
    SubmitCommunityReportCmd, SubmitDeliveryEvidenceCmd, SubmitInvoiceCmd, VerifyDeliveryCmd,
    WorkflowError, WorkflowService,
};
use serde::{Deserialize, Serialize};
use std::str::FromStr;
use std::sync::Arc;
use tower_http::trace::TraceLayer;

pub struct AppState<R: CivitasRepository> {
    pub workflow: Arc<WorkflowService<R>>,
}

impl<R: CivitasRepository> Clone for AppState<R> {
    fn clone(&self) -> Self {
        Self {
            workflow: Arc::clone(&self.workflow),
        }
    }
}

pub fn build_router<R: CivitasRepository + 'static>(workflow: WorkflowService<R>) -> Router {
    let state = AppState {
        workflow: Arc::new(workflow),
    };

    Router::new()
        .route("/api/v1/health", get(health))
        .route(
            "/api/v1/simulation/budget-sources",
            post(seed_budget_source),
        )
        .route("/api/v1/simulation/vendors", post(seed_vendor))
        .route("/api/v1/projects", post(create_proposal))
        .route("/api/v1/projects/{id}", get(get_project))
        .route("/api/v1/projects/{id}/review", post(review_project))
        .route(
            "/api/v1/projects/{id}/votes",
            get(list_governance_votes).post(cast_governance_vote),
        )
        .route(
            "/api/v1/projects/{id}/challenges",
            get(list_challenges).post(submit_challenge),
        )
        .route(
            "/api/v1/projects/{id}/challenges/{challenge_id}/resolve",
            post(resolve_challenge),
        )
        .route(
            "/api/v1/projects/{id}/environmental-metrics",
            post(record_environmental_metrics),
        )
        .route(
            "/api/v1/projects/{id}/budget-reservations",
            post(reserve_budget),
        )
        .route("/api/v1/projects/{id}/procurements", post(select_vendor))
        .route("/api/v1/projects/{id}/contracts", post(authorize_contract))
        .route("/api/v1/projects/{id}/deliveries", post(submit_delivery))
        .route("/api/v1/projects/{id}/verifications", post(verify_delivery))
        .route("/api/v1/projects/{id}/invoices", post(submit_invoice))
        .route(
            "/api/v1/projects/{id}/review-cases/{case_id}/resolve",
            post(resolve_review_case),
        )
        .route(
            "/api/v1/projects/{id}/payment-authorizations",
            post(authorize_payment),
        )
        .route("/api/v1/projects/{id}/settlements", post(settle_payment))
        .route(
            "/api/v1/projects/{id}/outcome-evaluations",
            post(evaluate_outcome),
        )
        .route("/api/v1/projects/{id}/assets", post(register_asset))
        .route("/api/v1/assets", get(list_assets))
        .route(
            "/api/v1/assets/{asset_id}/maintenance",
            post(record_maintenance),
        )
        .route("/api/v1/audit/events", get(list_audit_events))
        .route("/api/v1/audit/verify", get(verify_audit_chain))
        .route("/api/v1/audit/checkpoint", get(export_audit_checkpoint))
        .route(
            "/api/v1/audit/findings",
            get(list_audit_findings).post(record_audit_finding),
        )
        .route("/api/v1/ledger/trial-balance", get(get_trial_balance))
        .route("/api/v1/public/projects", get(list_public_projects))
        .route("/api/v1/public/projects/{id}", get(get_public_project))
        .route("/api/v1/public/ocds", get(list_public_ocds))
        .route(
            "/api/v1/public/reports",
            get(list_community_reports).post(submit_community_report),
        )
        .route("/api/v1/openapi.json", get(openapi_spec))
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

#[derive(Debug, Serialize)]
struct ErrorBody {
    error_code: &'static str,
    message: String,
    reason_codes: Vec<String>,
}

struct ApiError {
    status: StatusCode,
    code: &'static str,
    message: String,
    reason_codes: Vec<String>,
}

impl ApiError {
    fn bad_request(msg: impl Into<String>) -> Self {
        Self {
            status: StatusCode::BAD_REQUEST,
            code: "BAD_REQUEST",
            message: msg.into(),
            reason_codes: Vec::new(),
        }
    }

    fn unauthorized(msg: impl Into<String>) -> Self {
        Self {
            status: StatusCode::UNAUTHORIZED,
            code: "UNAUTHORIZED",
            message: msg.into(),
            reason_codes: Vec::new(),
        }
    }
}

impl From<WorkflowError> for ApiError {
    fn from(err: WorkflowError) -> Self {
        match err {
            WorkflowError::Domain(e) => Self {
                status: StatusCode::BAD_REQUEST,
                code: "DOMAIN_VALIDATION_ERROR",
                message: e.to_string(),
                reason_codes: Vec::new(),
            },
            WorkflowError::Ledger(e) => Self {
                status: StatusCode::BAD_REQUEST,
                code: "LEDGER_INVARIANT_ERROR",
                message: e.to_string(),
                reason_codes: Vec::new(),
            },
            WorkflowError::PolicyBlocked {
                outcome,
                reasons,
                decision: _,
            } => {
                let status = match outcome {
                    PolicyOutcome::Deny | PolicyOutcome::RequireHumanApproval => {
                        StatusCode::FORBIDDEN
                    }
                    PolicyOutcome::RequireAdditionalEvidence | PolicyOutcome::EscalateForReview => {
                        StatusCode::UNPROCESSABLE_ENTITY
                    }
                    PolicyOutcome::Allow => StatusCode::INTERNAL_SERVER_ERROR,
                };
                Self {
                    status,
                    code: "POLICY_BLOCKED",
                    message: format!("policy outcome: {outcome:?}"),
                    reason_codes: reasons,
                }
            }
            WorkflowError::NotFound(m) => Self {
                status: StatusCode::NOT_FOUND,
                code: "NOT_FOUND",
                message: m,
                reason_codes: Vec::new(),
            },
            WorkflowError::DuplicateInvoice(inv) => Self {
                status: StatusCode::CONFLICT,
                code: "DUPLICATE_INVOICE",
                message: format!("duplicate invoice number: {inv}"),
                reason_codes: vec!["DUPLICATE_INVOICE".to_string()],
            },
            WorkflowError::Conflict(m) => Self {
                status: StatusCode::CONFLICT,
                code: "CONFLICT",
                message: m,
                reason_codes: Vec::new(),
            },
            WorkflowError::AuditIntegrity(e) => Self {
                status: StatusCode::INTERNAL_SERVER_ERROR,
                code: "AUDIT_INTEGRITY_FAILURE",
                message: e.to_string(),
                reason_codes: Vec::new(),
            },
            WorkflowError::Storage(_) => Self {
                status: StatusCode::INTERNAL_SERVER_ERROR,
                code: "STORAGE_ERROR",
                message: "internal persistence failure".to_string(),
                reason_codes: Vec::new(),
            },
        }
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (
            self.status,
            Json(ErrorBody {
                error_code: self.code,
                message: self.message,
                reason_codes: self.reason_codes,
            }),
        )
            .into_response()
    }
}

fn extract_actor(headers: &HeaderMap) -> Result<ActorContext, ApiError> {
    let actor_id_str = header_str(headers, "x-actor-id")?;
    let org_id_str = header_str(headers, "x-org-id")?;
    let role_str = header_str(headers, "x-actor-role")?;
    let actor_type_str = headers
        .get("x-actor-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("human");

    let actor_id = ActorId::from_str(actor_id_str)
        .map_err(|_| ApiError::unauthorized("invalid x-actor-id UUID"))?;
    let organization_id = OrganizationId::from_str(org_id_str)
        .map_err(|_| ApiError::unauthorized("invalid x-org-id UUID"))?;

    let actor_type = match actor_type_str.to_ascii_lowercase().as_str() {
        "human" => ActorType::Human,
        "agent" => ActorType::Agent,
        _ => return Err(ApiError::unauthorized("invalid x-actor-type")),
    };

    let role = parse_role(role_str)?;
    let permissions = ActorContext::default_permissions_for_role(role);

    Ok(ActorContext {
        actor_id,
        actor_type,
        organization_id,
        role,
        permissions,
        scope: AuthorityScope {
            organization_id,
            max_transaction_amount: None,
            allowed_projects: None,
        },
        expires_at: None,
        revoked: false,
    })
}

fn header_str<'a>(headers: &'a HeaderMap, name: &str) -> Result<&'a str, ApiError> {
    headers
        .get(name)
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| ApiError::unauthorized(format!("missing header {name}")))
}

fn parse_role(raw: &str) -> Result<Role, ApiError> {
    match raw {
        "Proposer" => Ok(Role::Proposer),
        "BudgetAuthority" => Ok(Role::BudgetAuthority),
        "ProcurementOfficer" => Ok(Role::ProcurementOfficer),
        "ContractingOfficer" => Ok(Role::ContractingOfficer),
        "DeliverySubmitter" => Ok(Role::DeliverySubmitter),
        "IndependentVerifier" => Ok(Role::IndependentVerifier),
        "TreasuryApprover" => Ok(Role::TreasuryApprover),
        "Auditor" => Ok(Role::Auditor),
        "AgentPlanning" => Ok(Role::Agent(AgentRole::Planning)),
        "AgentBudget" => Ok(Role::Agent(AgentRole::Budget)),
        "AgentProcurement" => Ok(Role::Agent(AgentRole::Procurement)),
        "AgentVerification" => Ok(Role::Agent(AgentRole::Verification)),
        "AgentAudit" => Ok(Role::Agent(AgentRole::Audit)),
        _ => Err(ApiError::unauthorized("unknown x-actor-role")),
    }
}

fn parse_project_id(raw: &str) -> Result<ProjectId, ApiError> {
    ProjectId::from_str(raw).map_err(|_| ApiError::bad_request("invalid project_id UUID"))
}

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
    service: &'static str,
    policy_version: String,
}

async fn health() -> Json<HealthResponse> {
    let engine = PolicyEngine::default();
    Json(HealthResponse {
        status: "ok",
        service: "civitas-api-server",
        policy_version: engine.version().label.clone(),
    })
}

#[derive(Deserialize)]
struct SeedBudgetSourceReq {
    organization_id: OrganizationId,
    code: String,
    name: String,
    fiscal_year: i32,
    ceiling_idr: i64,
}

async fn seed_budget_source<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    Json(req): Json<SeedBudgetSourceReq>,
) -> Result<(StatusCode, Json<BudgetSource>), ApiError> {
    let ceiling = Money::idr(req.ceiling_idr).map_err(WorkflowError::Domain)?;
    let source = BudgetSource {
        id: BudgetSourceId::new_v4(),
        organization_id: req.organization_id,
        code: req.code,
        name: req.name,
        fiscal_year: req.fiscal_year,
        ceiling,
        reserved: Money::zero_idr(),
        disbursed: Money::zero_idr(),
    };
    state.workflow.seed_budget_source(source.clone())?;
    Ok((StatusCode::CREATED, Json(source)))
}

#[derive(Deserialize)]
struct SeedVendorReq {
    registration_code: String,
    name: String,
    #[serde(default)]
    conflicted_actors: Vec<ActorId>,
}

async fn seed_vendor<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    Json(req): Json<SeedVendorReq>,
) -> Result<(StatusCode, Json<Vendor>), ApiError> {
    let vendor = Vendor {
        id: VendorId::new_v4(),
        registration_code: req.registration_code,
        name: req.name,
        active: true,
        conflicted_actors: req.conflicted_actors,
    };
    state.workflow.seed_vendor(vendor.clone())?;
    Ok((StatusCode::CREATED, Json(vendor)))
}

#[derive(Deserialize)]
struct CreateProposalReq {
    title: String,
    category: String,
    description: String,
    estimated_budget_idr: i64,
    #[serde(default)]
    deliberation_mode: Option<DeliberationMode>,
}

async fn create_proposal<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Json(req): Json<CreateProposalReq>,
) -> Result<(StatusCode, Json<civitas_domain::Project>), ApiError> {
    let actor = extract_actor(&headers)?;
    let estimated_budget = Money::idr(req.estimated_budget_idr).map_err(WorkflowError::Domain)?;
    let mode = req.deliberation_mode.unwrap_or_default();
    let project = state.workflow.create_project_proposal_with_mode(
        &actor,
        CreateProposalCmd {
            title: req.title,
            category: req.category,
            description: req.description,
            estimated_budget,
            correlation_id: None,
        },
        mode,
    )?;
    Ok((StatusCode::CREATED, Json(project)))
}

async fn get_project<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Json<civitas_domain::Project>, ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let project = state.workflow.get_project(&actor, project_id)?;
    Ok(Json(project))
}

#[derive(Deserialize)]
struct ReviewReq {
    approve: bool,
    note: String,
}

async fn review_project<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(req): Json<ReviewReq>,
) -> Result<Json<civitas_domain::Project>, ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let project = state.workflow.review_project_proposal(
        &actor,
        ReviewProposalCmd {
            project_id,
            approve: req.approve,
            note: req.note,
            correlation_id: None,
        },
    )?;
    Ok(Json(project))
}

#[derive(Deserialize)]
struct ReserveBudgetReq {
    budget_source_id: BudgetSourceId,
    amount_idr: i64,
}

async fn reserve_budget<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(req): Json<ReserveBudgetReq>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let amount = Money::idr(req.amount_idr).map_err(WorkflowError::Domain)?;
    let (project, allocation) = state.workflow.reserve_budget(
        &actor,
        ReserveBudgetCmd {
            project_id,
            budget_source_id: req.budget_source_id,
            amount,
            correlation_id: None,
        },
    )?;
    Ok(Json(
        serde_json::json!({ "project": project, "allocation": allocation }),
    ))
}

#[derive(Deserialize)]
struct SelectVendorReq {
    vendor_id: VendorId,
    method: ProcurementMethod,
    quoted_amount_idr: i64,
}

async fn select_vendor<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(req): Json<SelectVendorReq>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let quoted_amount = Money::idr(req.quoted_amount_idr).map_err(WorkflowError::Domain)?;
    let (project, procurement) = state.workflow.select_vendor(
        &actor,
        SelectVendorCmd {
            project_id,
            vendor_id: req.vendor_id,
            method: req.method,
            quoted_amount,
            correlation_id: None,
        },
    )?;
    Ok(Json(
        serde_json::json!({ "project": project, "procurement": procurement }),
    ))
}

#[derive(Deserialize)]
struct AuthorizeContractReq {
    agreed_amount_idr: i64,
    ordered_quantity: u64,
}

async fn authorize_contract<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(req): Json<AuthorizeContractReq>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let agreed_amount = Money::idr(req.agreed_amount_idr).map_err(WorkflowError::Domain)?;
    let (project, contract, po) = state.workflow.authorize_contract(
        &actor,
        AuthorizeContractCmd {
            project_id,
            agreed_amount,
            ordered_quantity: req.ordered_quantity,
            correlation_id: None,
        },
    )?;
    Ok(Json(serde_json::json!({
        "project": project,
        "contract": contract,
        "purchase_order": po
    })))
}

#[derive(Deserialize)]
struct SubmitDeliveryReq {
    delivered_quantity: u64,
    evidence_sha256: String,
}

async fn submit_delivery<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(req): Json<SubmitDeliveryReq>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let (project, delivery_receipt) = state.workflow.submit_delivery_evidence(
        &actor,
        SubmitDeliveryEvidenceCmd {
            project_id,
            delivered_quantity: req.delivered_quantity,
            evidence_sha256: req.evidence_sha256,
            correlation_id: None,
        },
    )?;
    Ok(Json(serde_json::json!({
        "project": project,
        "delivery_receipt": delivery_receipt
    })))
}

#[derive(Deserialize)]
struct VerifyDeliveryReq {
    accepted_quantity: u64,
    passed: bool,
    notes: String,
}

async fn verify_delivery<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(req): Json<VerifyDeliveryReq>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let (project, verification) = state.workflow.verify_delivery(
        &actor,
        VerifyDeliveryCmd {
            project_id,
            accepted_quantity: req.accepted_quantity,
            passed: req.passed,
            notes: req.notes,
            correlation_id: None,
        },
    )?;
    Ok(Json(serde_json::json!({
        "project": project,
        "verification": verification
    })))
}

#[derive(Deserialize)]
struct SubmitInvoiceReq {
    vendor_id: VendorId,
    external_invoice_number: String,
    invoiced_quantity: u64,
    invoiced_amount_idr: i64,
}

async fn submit_invoice<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(req): Json<SubmitInvoiceReq>,
) -> Result<Json<civitas_workflow::InvoiceSubmissionOutcome>, ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let invoiced_amount = Money::idr(req.invoiced_amount_idr).map_err(WorkflowError::Domain)?;
    let outcome = state.workflow.submit_invoice_and_match(
        &actor,
        SubmitInvoiceCmd {
            project_id,
            vendor_id: req.vendor_id,
            external_invoice_number: req.external_invoice_number,
            invoiced_quantity: req.invoiced_quantity,
            invoiced_amount,
            correlation_id: None,
        },
    )?;
    Ok(Json(outcome))
}

#[derive(Deserialize)]
struct ResolveReviewCaseReq {
    return_to_verification: bool,
    resolution_note: String,
}

async fn resolve_review_case<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path((id, case_id)): Path<(String, String)>,
    Json(req): Json<ResolveReviewCaseReq>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let review_case_id = ReviewCaseId::from_str(&case_id)
        .map_err(|_| ApiError::bad_request("invalid review_case_id UUID"))?;
    let (project, review_case) = state.workflow.resolve_review_case(
        &actor,
        ResolveReviewCaseCmd {
            project_id,
            review_case_id,
            return_to_verification: req.return_to_verification,
            resolution_note: req.resolution_note,
            correlation_id: None,
        },
    )?;
    Ok(Json(serde_json::json!({
        "project": project,
        "review_case": review_case
    })))
}

#[derive(Deserialize)]
struct AuthorizePaymentReq {
    rationale: String,
}

async fn authorize_payment<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(req): Json<AuthorizePaymentReq>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let (project, payment_authorization) = state.workflow.authorize_payment(
        &actor,
        AuthorizePaymentCmd {
            project_id,
            rationale: req.rationale,
            correlation_id: None,
        },
    )?;
    Ok(Json(serde_json::json!({
        "project": project,
        "payment_authorization": payment_authorization
    })))
}

#[derive(Deserialize)]
struct SettlePaymentReq {
    idempotency_key: String,
}

async fn settle_payment<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(req): Json<SettlePaymentReq>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let (project, settlement) = state.workflow.settle_payment(
        &actor,
        SettlePaymentCmd {
            project_id,
            idempotency_key: req.idempotency_key,
            correlation_id: None,
        },
    )?;
    Ok(Json(serde_json::json!({
        "project": project,
        "settlement": settlement
    })))
}

async fn list_audit_events<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
) -> Result<Json<Vec<civitas_audit::AuditEvent>>, ApiError> {
    let actor = extract_actor(&headers)?;
    let events = state
        .workflow
        .list_audit_events(&actor, actor.organization_id)?;
    Ok(Json(events))
}

#[derive(Serialize)]
struct AuditVerifyRes {
    valid: bool,
    event_count: usize,
}

async fn verify_audit_chain<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
) -> Result<Json<AuditVerifyRes>, ApiError> {
    let actor = extract_actor(&headers)?;
    // Require ReadAudit permission via list_audit_events gate
    let _ = state
        .workflow
        .list_audit_events(&actor, actor.organization_id)?;
    let event_count = state.workflow.verify_audit_chain()?;
    Ok(Json(AuditVerifyRes {
        valid: true,
        event_count,
    }))
}

async fn list_public_projects<R: CivitasRepository>(
    State(state): State<AppState<R>>,
) -> Result<Json<Vec<civitas_domain::PublicProjectView>>, ApiError> {
    Ok(Json(state.workflow.list_public_projects()?))
}

async fn get_public_project<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    Path(id): Path<String>,
) -> Result<Json<civitas_domain::PublicProjectView>, ApiError> {
    let project_id = parse_project_id(&id)?;
    Ok(Json(state.workflow.get_public_project(project_id)?))
}

#[derive(Deserialize)]
struct CommunityReportReq {
    organization_id: OrganizationId,
    project_id: Option<ProjectId>,
    category: String,
    summary: String,
    location_label: String,
    evidence_sha256: Option<String>,
}

async fn submit_community_report<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    Json(req): Json<CommunityReportReq>,
) -> Result<(StatusCode, Json<civitas_domain::CommunityReport>), ApiError> {
    let report = state
        .workflow
        .submit_community_report(SubmitCommunityReportCmd {
            organization_id: req.organization_id,
            project_id: req.project_id,
            category: req.category,
            summary: req.summary,
            location_label: req.location_label,
            evidence_sha256: req.evidence_sha256,
        })?;
    Ok((StatusCode::CREATED, Json(report)))
}

async fn list_community_reports<R: CivitasRepository>(
    State(state): State<AppState<R>>,
) -> Result<Json<Vec<civitas_domain::CommunityReport>>, ApiError> {
    Ok(Json(state.workflow.list_community_reports()?))
}

#[derive(Deserialize)]
struct EvaluateOutcomeReq {
    impact_score: u8,
    beneficiary_summary: String,
    environmental_notes: String,
}

async fn evaluate_outcome<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(req): Json<EvaluateOutcomeReq>,
) -> Result<Json<civitas_domain::OutcomeEvaluation>, ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let eval = state.workflow.evaluate_outcome(
        &actor,
        EvaluateOutcomeCmd {
            project_id,
            impact_score: req.impact_score,
            beneficiary_summary: req.beneficiary_summary,
            environmental_notes: req.environmental_notes,
            correlation_id: None,
        },
    )?;
    Ok(Json(eval))
}

#[derive(Deserialize)]
struct RegisterAssetReq {
    asset_code: String,
    name: String,
}

async fn register_asset<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(req): Json<RegisterAssetReq>,
) -> Result<(StatusCode, Json<civitas_domain::Asset>), ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let asset = state.workflow.register_asset(
        &actor,
        RegisterAssetCmd {
            project_id,
            asset_code: req.asset_code,
            name: req.name,
            correlation_id: None,
        },
    )?;
    Ok((StatusCode::CREATED, Json(asset)))
}

async fn list_assets<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
) -> Result<Json<Vec<civitas_domain::Asset>>, ApiError> {
    let _actor = extract_actor(&headers)?;
    Ok(Json(state.workflow.list_assets()?))
}

#[derive(Deserialize)]
struct RecordMaintenanceReq {
    summary: String,
    cost_idr: i64,
}

async fn record_maintenance<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(asset_id_raw): Path<String>,
    Json(req): Json<RecordMaintenanceReq>,
) -> Result<(StatusCode, Json<civitas_domain::MaintenanceRecord>), ApiError> {
    let actor = extract_actor(&headers)?;
    let asset_id = AssetId::from_str(&asset_id_raw)
        .map_err(|_| ApiError::bad_request("invalid asset_id UUID"))?;
    let cost = Money::idr(req.cost_idr).map_err(WorkflowError::Domain)?;
    let rec = state.workflow.record_maintenance(
        &actor,
        RecordMaintenanceCmd {
            asset_id,
            summary: req.summary,
            cost,
            correlation_id: None,
        },
    )?;
    Ok((StatusCode::CREATED, Json(rec)))
}

#[derive(Deserialize)]
struct RecordAuditFindingReq {
    project_id: Option<ProjectId>,
    severity: AuditSeverity,
    title: String,
    details: String,
}

async fn record_audit_finding<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Json(req): Json<RecordAuditFindingReq>,
) -> Result<(StatusCode, Json<civitas_domain::AuditFinding>), ApiError> {
    let actor = extract_actor(&headers)?;
    let finding = state.workflow.record_audit_finding(
        &actor,
        RecordAuditFindingCmd {
            organization_id: actor.organization_id,
            project_id: req.project_id,
            severity: req.severity,
            title: req.title,
            details: req.details,
            correlation_id: None,
        },
    )?;
    Ok((StatusCode::CREATED, Json(finding)))
}

async fn list_audit_findings<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
) -> Result<Json<Vec<civitas_domain::AuditFinding>>, ApiError> {
    let actor = extract_actor(&headers)?;
    Ok(Json(
        state
            .workflow
            .list_audit_findings(&actor, actor.organization_id)?,
    ))
}

#[derive(Serialize)]
struct TrialBalanceRes {
    trial_balance_net_idr: i64,
    balanced: bool,
}

async fn get_trial_balance<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
) -> Result<Json<TrialBalanceRes>, ApiError> {
    let actor = extract_actor(&headers)?;
    let _ = state
        .workflow
        .list_audit_events(&actor, actor.organization_id)?;
    let net = state.workflow.trial_balance_net()?;
    Ok(Json(TrialBalanceRes {
        trial_balance_net_idr: net,
        balanced: net == 0,
    }))
}

#[derive(Deserialize)]
struct CastVoteReq {
    approve: bool,
    rationale: String,
}

async fn cast_governance_vote<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(req): Json<CastVoteReq>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let (project, votes) = state.workflow.cast_governance_vote(
        &actor,
        CastGovernanceVoteCmd {
            project_id,
            approve: req.approve,
            rationale: req.rationale,
            correlation_id: None,
        },
    )?;
    Ok(Json(serde_json::json!({
        "project": project,
        "votes": votes
    })))
}

async fn list_governance_votes<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Json<Vec<civitas_domain::GovernanceVote>>, ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let _ = state.workflow.get_project(&actor, project_id)?;
    Ok(Json(state.workflow.list_governance_votes(project_id)?))
}

#[derive(Deserialize)]
struct SubmitChallengeReq {
    reason: String,
    requested_correction: String,
}

async fn submit_challenge<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(req): Json<SubmitChallengeReq>,
) -> Result<(StatusCode, Json<serde_json::Value>), ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let (project, challenge) = state.workflow.submit_challenge(
        &actor,
        SubmitChallengeCmd {
            project_id,
            reason: req.reason,
            requested_correction: req.requested_correction,
            correlation_id: None,
        },
    )?;
    Ok((
        StatusCode::CREATED,
        Json(serde_json::json!({
            "project": project,
            "challenge": challenge
        })),
    ))
}

async fn list_challenges<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Json<Vec<civitas_domain::ChallengeCase>>, ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    Ok(Json(state.workflow.list_challenges(&actor, project_id)?))
}

#[derive(Deserialize)]
struct ResolveChallengeReq {
    uphold: bool,
    resolution_rationale: String,
}

async fn resolve_challenge<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path((id, challenge_id_str)): Path<(String, String)>,
    Json(req): Json<ResolveChallengeReq>,
) -> Result<Json<civitas_domain::ChallengeCase>, ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let challenge_id = ChallengeId::from_str(&challenge_id_str)
        .map_err(|_| ApiError::bad_request("invalid challenge_id UUID"))?;
    let resolved = state.workflow.resolve_challenge(
        &actor,
        ResolveChallengeCmd {
            project_id,
            challenge_id,
            uphold: req.uphold,
            resolution_rationale: req.resolution_rationale,
            correlation_id: None,
        },
    )?;
    Ok(Json(resolved))
}

#[derive(Deserialize)]
struct RecordEnvironmentalMetricsReq {
    waste_managed_kg: u64,
    energy_saved_kwh: u64,
    compliance_notes: String,
}

async fn record_environmental_metrics<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(req): Json<RecordEnvironmentalMetricsReq>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let actor = extract_actor(&headers)?;
    let project_id = parse_project_id(&id)?;
    let (project, metrics) = state.workflow.record_environmental_metrics(
        &actor,
        RecordEnvironmentalMetricsCmd {
            project_id,
            waste_managed_kg: req.waste_managed_kg,
            energy_saved_kwh: req.energy_saved_kwh,
            compliance_notes: req.compliance_notes,
            correlation_id: None,
        },
    )?;
    Ok(Json(serde_json::json!({
        "project": project,
        "environmental_metrics": metrics
    })))
}

async fn export_audit_checkpoint<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
) -> Result<Json<civitas_audit::AuditCheckpoint>, ApiError> {
    let actor = extract_actor(&headers)?;
    let secret = std::env::var("CIVITAS_AUDIT_CHECKPOINT_SECRET")
        .unwrap_or_else(|_| "civitas-dev-checkpoint-secret".to_string());
    let ckpt =
        state
            .workflow
            .export_audit_checkpoint(&actor, actor.organization_id, secret.as_bytes())?;
    Ok(Json(ckpt))
}

async fn list_public_ocds<R: CivitasRepository>(
    State(state): State<AppState<R>>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let views = state.workflow.list_public_projects()?;
    let releases: Vec<_> = views
        .into_iter()
        .map(|v| {
            serde_json::json!({
                "ocid": format!("ocds-civitas-{}", v.project_id),
                "id": format!("rel-{}", v.project_id),
                "date": v.updated_at.to_rfc3339(),
                "tag": [format!("{:?}", v.state).to_lowercase()],
                "initiationType": "tender",
                "planning": {
                    "budget": {
                        "amount": {
                            "amount": v.estimated_budget.amount(),
                            "currency": "IDR"
                        }
                    },
                    "rationale": v.category
                },
                "tender": {
                    "id": v.project_id.to_string(),
                    "title": v.title,
                    "status": format!("{:?}", v.state)
                },
                "contracts": v.contracted_amount.map(|amt| vec![serde_json::json!({
                    "id": format!("ctr-{}", v.project_id),
                    "value": { "amount": amt.amount(), "currency": "IDR" }
                })]).unwrap_or_default(),
                "implementation": {
                    "transactions": v.settled_amount.map(|amt| vec![serde_json::json!({
                        "id": format!("stl-{}", v.project_id),
                        "value": { "amount": amt.amount(), "currency": "IDR" }
                    })]).unwrap_or_default()
                }
            })
        })
        .collect();
    Ok(Json(serde_json::json!({
        "version": "1.1",
        "license": "https://opensource.org/licenses/MIT",
        "publisher": { "name": "CIVITAS Public Works Simulator" },
        "releases": releases
    })))
}

async fn openapi_spec() -> Json<serde_json::Value> {
    Json(serde_json::json!({
        "openapi": "3.1.0",
        "info": {
            "title": "CIVITAS Public Works Simulator API",
            "version": "0.1.0",
            "description": "Programmable governance workflow, deterministic policy enforcement, three-way invoice matching, double-entry ledger, and sanitized public transparency projection."
        },
        "paths": {
            "/api/v1/health": { "get": { "summary": "Service liveness and policy version" } },
            "/api/v1/projects": { "post": { "summary": "Create project proposal" } },
            "/api/v1/projects/{id}": { "get": { "summary": "Get internal project state (org-scoped)" } },
            "/api/v1/projects/{id}/review": { "post": { "summary": "Human review approval or hold" } },
            "/api/v1/projects/{id}/votes": { "get": { "summary": "List deliberation votes" }, "post": { "summary": "Cast governance deliberation vote" } },
            "/api/v1/projects/{id}/challenges": { "get": { "summary": "List due-process challenges" }, "post": { "summary": "Submit due-process challenge/correction" } },
            "/api/v1/projects/{id}/challenges/{challenge_id}/resolve": { "post": { "summary": "Resolve open challenge with SoD check" } },
            "/api/v1/projects/{id}/environmental-metrics": { "post": { "summary": "Record environmental accountability metrics" } },
            "/api/v1/projects/{id}/budget-reservations": { "post": { "summary": "Reserve budget allocation" } },
            "/api/v1/projects/{id}/procurements": { "post": { "summary": "Select vendor with COI checks" } },
            "/api/v1/projects/{id}/contracts": { "post": { "summary": "Authorize contract and purchase order" } },
            "/api/v1/projects/{id}/deliveries": { "post": { "summary": "Submit delivery evidence digest" } },
            "/api/v1/projects/{id}/verifications": { "post": { "summary": "Independent delivery verification" } },
            "/api/v1/projects/{id}/invoices": { "post": { "summary": "Submit invoice and evaluate 3-way match" } },
            "/api/v1/projects/{id}/review-cases/{case_id}/resolve": { "post": { "summary": "Resolve OnHold review case" } },
            "/api/v1/projects/{id}/payment-authorizations": { "post": { "summary": "Explicit human payment authorization" } },
            "/api/v1/projects/{id}/settlements": { "post": { "summary": "Idempotent simulated settlement" } },
            "/api/v1/projects/{id}/outcome-evaluations": { "post": { "summary": "Post-completion outcome evaluation" } },
            "/api/v1/projects/{id}/assets": { "post": { "summary": "Register completed infrastructure asset" } },
            "/api/v1/assets": { "get": { "summary": "List registered assets" } },
            "/api/v1/assets/{asset_id}/maintenance": { "post": { "summary": "Record asset maintenance event" } },
            "/api/v1/audit/events": { "get": { "summary": "Auditor-scoped audit log" } },
            "/api/v1/audit/verify": { "get": { "summary": "Verify SHA-256 audit hash chain" } },
            "/api/v1/audit/checkpoint": { "get": { "summary": "Export HMAC-SHA256 signed external audit checkpoint" } },
            "/api/v1/audit/findings": { "get": { "summary": "List audit findings" }, "post": { "summary": "Create scoped audit finding" } },
            "/api/v1/ledger/trial-balance": { "get": { "summary": "Verify double-entry ledger balance" } },
            "/api/v1/public/projects": { "get": { "summary": "List sanitized public project views" } },
            "/api/v1/public/projects/{id}": { "get": { "summary": "Get sanitized public project view" } },
            "/api/v1/public/ocds": { "get": { "summary": "Sanitized OCDS 1.1 public procurement release export" } },
            "/api/v1/public/reports": { "get": { "summary": "List community reports" }, "post": { "summary": "Submit community need report" } }
        }
    }))
}
