use civitas_domain::{
    ActorContext, ActorId, ActorType, AuthorityScope, BudgetSource, BudgetSourceId, Money,
    OrganizationId, ProcurementMethod, ProjectState, Role, Vendor, VendorId,
};
use civitas_policy::PolicyEngine;
use civitas_postgres::PostgresRepository;
use civitas_workflow::{
    AuthorizeContractCmd, CreateProposalCmd, ReserveBudgetCmd, ReviewProposalCmd, SelectVendorCmd,
    WorkflowService,
};

/// Live PostgreSQL integration test.
/// Runs in CI (`postgres-schema-check` job with Postgres 16) via:
/// `cargo test -p civitas-postgres -- --ignored`
#[test]
#[ignore = "requires live PostgreSQL DATABASE_URL"]
fn postgres_repository_acid_workflow_and_audit_mirror_integration() {
    let url = std::env::var("DATABASE_URL")
        .unwrap_or_else(|_| "postgres://civitas:civitas@127.0.0.1:5432/civitas".to_string());
    let repo = PostgresRepository::connect_and_migrate(&url).expect("postgres connect & migrate");
    let svc = WorkflowService::new(repo.clone(), PolicyEngine::default());

    let org = OrganizationId::new_v4();
    let mk_actor = |role: Role| ActorContext {
        actor_id: ActorId::new_v4(),
        actor_type: ActorType::Human,
        organization_id: org,
        role,
        permissions: ActorContext::default_permissions_for_role(role),
        scope: AuthorityScope {
            organization_id: org,
            max_transaction_amount: None,
            allowed_projects: None,
        },
        expires_at: None,
        revoked: false,
    };

    let proposer = mk_actor(Role::Proposer);
    let budget_auth = mk_actor(Role::BudgetAuthority);
    let procurement = mk_actor(Role::ProcurementOfficer);
    let contracting = mk_actor(Role::ContractingOfficer);
    let auditor = mk_actor(Role::Auditor);

    let budget_id = BudgetSourceId::new_v4();
    svc.seed_budget_source(BudgetSource {
        id: budget_id,
        organization_id: org,
        code: format!("PG-APBD-{}", &org.to_string()[..8]),
        name: "PostgreSQL ACID Test Treasury".to_string(),
        fiscal_year: 2026,
        ceiling: Money::idr(500_000_000).expect("valid"),
        reserved: Money::zero_idr(),
        disbursed: Money::zero_idr(),
    })
    .expect("seed budget");

    let vendor_id = VendorId::new_v4();
    svc.seed_vendor(Vendor {
        id: vendor_id,
        registration_code: format!("NIB-PG-{}", &vendor_id.to_string()[..8]),
        name: "PT Postgres Integrasi".to_string(),
        active: true,
        conflicted_actors: Vec::new(),
    })
    .expect("seed vendor");

    let project = svc
        .create_project_proposal(
            &proposer,
            CreateProposalCmd {
                title: "Postgres ACID Culvert".to_string(),
                category: "Drainage".to_string(),
                description: "Verify ACID snapshot + relational audit mirror".to_string(),
                estimated_budget: Money::idr(120_000_000).expect("valid"),
                correlation_id: None,
            },
        )
        .expect("proposal");
    svc.review_project_proposal(
        &budget_auth,
        ReviewProposalCmd {
            project_id: project.id,
            approve: true,
            note: "Approved in Postgres test".to_string(),
            correlation_id: None,
        },
    )
    .expect("review");
    svc.reserve_budget(
        &budget_auth,
        ReserveBudgetCmd {
            project_id: project.id,
            budget_source_id: budget_id,
            amount: Money::idr(120_000_000).expect("valid"),
            correlation_id: None,
        },
    )
    .expect("reserve");
    svc.select_vendor(
        &procurement,
        SelectVendorCmd {
            project_id: project.id,
            vendor_id,
            method: ProcurementMethod::OpenTender,
            quoted_amount: Money::idr(110_000_000).expect("valid"),
            correlation_id: None,
        },
    )
    .expect("vendor");
    let (contracted, _, _) = svc
        .authorize_contract(
            &contracting,
            AuthorizeContractCmd {
                project_id: project.id,
                agreed_amount: Money::idr(110_000_000).expect("valid"),
                ordered_quantity: 20,
                correlation_id: None,
            },
        )
        .expect("contract");
    assert_eq!(contracted.state, ProjectState::Contracted);

    let chain_len = svc.verify_audit_chain().expect("audit chain valid");
    let rel_count = repo
        .relational_audit_count()
        .expect("relational audit count");
    assert!(chain_len >= 5);
    assert!(rel_count >= 5);
    let _ = svc
        .list_audit_events(&auditor, org)
        .expect("auditor reads log");
}
