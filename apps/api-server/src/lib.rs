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
    ActorContext, ActorId, ActorType, AgentRole, AuthorityScope, BudgetSource, BudgetSourceId,
    Money, OrganizationId, ProcurementMethod, ProjectId, ReviewCaseId, Role, Vendor, VendorId,
};
use civitas_policy::{PolicyEngine, PolicyOutcome};
use civitas_workflow::{
    AuthorizeContractCmd, AuthorizePaymentCmd, CivitasRepository, CreateProposalCmd,
    ReserveBudgetCmd, ResolveReviewCaseCmd, ReviewProposalCmd, SelectVendorCmd, SettlePaymentCmd,
    SubmitDeliveryEvidenceCmd, SubmitInvoiceCmd, VerifyDeliveryCmd, WorkflowError, WorkflowService,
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
        .route("/api/v1/audit/events", get(list_audit_events))
        .route("/api/v1/audit/verify", get(verify_audit_chain))
        .route("/api/v1/public/projects", get(list_public_projects))
        .route("/api/v1/public/projects/{id}", get(get_public_project))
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
}

async fn create_proposal<R: CivitasRepository>(
    State(state): State<AppState<R>>,
    headers: HeaderMap,
    Json(req): Json<CreateProposalReq>,
) -> Result<(StatusCode, Json<civitas_domain::Project>), ApiError> {
    let actor = extract_actor(&headers)?;
    let estimated_budget = Money::idr(req.estimated_budget_idr).map_err(WorkflowError::Domain)?;
    let project = state.workflow.create_project_proposal(
        &actor,
        CreateProposalCmd {
            title: req.title,
            category: req.category,
            description: req.description,
            estimated_budget,
            correlation_id: None,
        },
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
