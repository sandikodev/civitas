//! Authoritative WebAssembly bridge for CIVITAS.
//!
//! Executes the deterministic `PolicyEngine`, 18-stage `WorkflowService`,
//! `DoubleEntryLedger`, and SHA-256 `AuditEvent` chain natively inside the browser.

#![deny(unsafe_code)]

use civitas_domain::{
    ActorContext, ActorId, ActorType, AgentRole, AuthorityScope, BudgetSource, BudgetSourceId,
    DeliberationMode, Money, OrganizationId, ProcurementMethod, Project, ProjectId, ProjectState,
    Role, Vendor, VendorId,
};
use civitas_policy::PolicyEngine;
use civitas_workflow::{
    AuthorizeContractCmd, AuthorizePaymentCmd, CastGovernanceVoteCmd, CivitasRepository,
    CreateProposalCmd, InMemoryRepository, InvoiceSubmissionOutcome, ReserveBudgetCmd,
    ResolveReviewCaseCmd, ReviewProposalCmd, SelectVendorCmd, SettlePaymentCmd,
    SubmitCommunityReportCmd, SubmitDeliveryEvidenceCmd, SubmitInvoiceCmd, VerifyDeliveryCmd,
    WorkflowError, WorkflowService,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::str::FromStr;
use wasm_bindgen::prelude::*;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WasmProjectSummary {
    pub id: String,
    pub title: String,
    pub category: String,
    pub state: ProjectState,
    pub estimated_budget_idr: i64,
    pub contract_amount_idr: Option<i64>,
    pub settled_amount_idr: Option<i64>,
    pub ordered_qty: u64,
    pub verified_qty: Option<u64>,
    pub review_case_id: Option<String>,
    pub votes_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WasmPoolSummary {
    pub id: String,
    pub code: String,
    pub name: String,
    pub ceiling_idr: i64,
    pub reserved_idr: i64,
    pub disbursed_idr: i64,
    pub available_idr: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WasmAuditSummary {
    pub seq_no: u64,
    pub event_type: String,
    pub resource_id: String,
    pub outcome: String,
    pub reason_codes: Vec<String>,
    pub event_hash: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WasmWorldResponse {
    pub ok: bool,
    pub engine: String,
    pub message: String,
    pub reason_codes: Vec<String>,
    pub audit_valid: bool,
    pub audit_count: usize,
    pub trial_balance_net_idr: i64,
    pub pools: Vec<WasmPoolSummary>,
    pub projects: Vec<WasmProjectSummary>,
    pub recent_audits: Vec<WasmAuditSummary>,
}

#[wasm_bindgen]
pub struct CivitasWasmEngine {
    org_id: OrganizationId,
    repo: InMemoryRepository,
    workflow: WorkflowService<InMemoryRepository>,
    actors: HashMap<String, ActorContext>,
    pool_ids: HashMap<String, BudgetSourceId>,
    vendor_ids: HashMap<String, VendorId>,
    ordered_qty: HashMap<ProjectId, u64>,
}

impl Default for CivitasWasmEngine {
    fn default() -> Self {
        Self::create_seeded()
    }
}

#[wasm_bindgen]
impl CivitasWasmEngine {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self::create_seeded()
    }

    #[must_use]
    pub fn snapshot_json(&self) -> String {
        self.build_response(true, "Snapshot ready".to_string(), Vec::new())
    }

    /// Creates a new project proposal through the real Rust `PolicyEngine` + `WorkflowService`.
    pub fn propose_project(
        &mut self,
        title: &str,
        category: &str,
        budget_idr: i64,
        by_agent: bool,
    ) -> String {
        let actor_key = if by_agent {
            "AgentPlanning"
        } else {
            "Proposer"
        };
        let actor = self.actors[actor_key].clone();
        let Ok(money) = Money::idr(budget_idr) else {
            return self.build_response(
                false,
                "Invalid budget amount".to_string(),
                vec!["INVALID_MONEY".to_string()],
            );
        };

        match self.workflow.create_project_proposal_with_mode(
            &actor,
            CreateProposalCmd {
                title: title.to_string(),
                category: category.to_string(),
                description: format!("Municipal parcel work: {title}"),
                estimated_budget: money,
                correlation_id: None,
            },
            DeliberationMode::MultiSigQuorum {
                required_approvals: 2,
            },
        ) {
            Ok(prj) => {
                self.ordered_qty.insert(prj.id, 20);
                self.build_response(
                    true,
                    format!("Proposed {} via Rust PolicyEngine", prj.title),
                    vec!["POLICY_CHECKS_PASSED".to_string()],
                )
            }
            Err(e) => self.error_response(e),
        }
    }

    /// Casts a council deliberation vote (`cast_governance_vote`) enforcing SoD in Rust.
    pub fn cast_vote(&self, project_id_str: &str, role_name: &str) -> String {
        let Ok(pid) = ProjectId::from_str(project_id_str) else {
            return self.build_response(
                false,
                "Invalid project UUID".to_string(),
                vec!["BAD_UUID".to_string()],
            );
        };
        let Some(actor) = self.actors.get(role_name) else {
            return self.build_response(
                false,
                "Unknown actor role".to_string(),
                vec!["UNKNOWN_ROLE".to_string()],
            );
        };

        match self.workflow.cast_governance_vote(
            actor,
            CastGovernanceVoteCmd {
                project_id: pid,
                approve: true,
                rationale: format!("Council review vote by {role_name}"),
                correlation_id: None,
            },
        ) {
            Ok((prj, votes)) => self.build_response(
                true,
                format!("Vote recorded ({} votes) on {}", votes.len(), prj.title),
                vec!["POLICY_CHECKS_PASSED".to_string()],
            ),
            Err(e) => self.error_response(e),
        }
    }

    /// Advances a project by one lifecycle stage through real Rust `WorkflowService`.
    /// Passing `override_role` (e.g., `"AgentBudget"`, `"Proposer"`) tests real SoD & Class-3 gates!
    pub fn advance_stage(
        &mut self,
        project_id_str: &str,
        override_role: Option<String>,
        use_coi_vendor: bool,
    ) -> String {
        let Ok(pid) = ProjectId::from_str(project_id_str) else {
            return self.build_response(
                false,
                "Invalid project UUID".to_string(),
                vec!["BAD_UUID".to_string()],
            );
        };
        let reader = &self.actors["Auditor"];
        let Ok(prj) = self.workflow.get_project(reader, pid) else {
            return self.build_response(
                false,
                "Project not found".to_string(),
                vec!["NOT_FOUND".to_string()],
            );
        };

        let pick_actor = |default_role: &str| -> ActorContext {
            if let Some(ref r) = override_role
                && let Some(act) = self.actors.get(r)
            {
                return act.clone();
            }
            self.actors[default_role].clone()
        };

        match prj.state {
            ProjectState::Proposed | ProjectState::UnderReview => {
                let act = pick_actor("BudgetAuthority");
                match self.workflow.review_project_proposal(
                    &act,
                    ReviewProposalCmd {
                        project_id: pid,
                        approve: true,
                        note: "Budget review passed".to_string(),
                        correlation_id: None,
                    },
                ) {
                    Ok(p) => self.build_response(
                        true,
                        format!("{} -> {}", p.title, p.state),
                        vec!["POLICY_CHECKS_PASSED".to_string()],
                    ),
                    Err(e) => self.error_response(e),
                }
            }
            ProjectState::Approved => {
                let act = pick_actor("BudgetAuthority");
                let pool_id = self.pool_ids["APBD-INFRA-2026"];
                match self.workflow.reserve_budget(
                    &act,
                    ReserveBudgetCmd {
                        project_id: pid,
                        budget_source_id: pool_id,
                        amount: prj.estimated_budget,
                        correlation_id: None,
                    },
                ) {
                    Ok((p, _)) => self.build_response(
                        true,
                        format!("Reserved budget for {}", p.title),
                        vec!["POLICY_CHECKS_PASSED".to_string()],
                    ),
                    Err(e) => self.error_response(e),
                }
            }
            ProjectState::Funded => {
                let act = pick_actor("ProcurementOfficer");
                let vendor_key = if use_coi_vendor { "VND-015" } else { "VND-001" };
                let vendor_id = self.vendor_ids[vendor_key];
                match self.workflow.select_vendor(
                    &act,
                    SelectVendorCmd {
                        project_id: pid,
                        vendor_id,
                        method: ProcurementMethod::Tender,
                        quoted_amount: prj.estimated_budget,
                        correlation_id: None,
                    },
                ) {
                    Ok((p, _)) => self.build_response(
                        true,
                        format!("Selected {vendor_key} for {}", p.title),
                        vec!["POLICY_CHECKS_PASSED".to_string()],
                    ),
                    Err(e) => self.error_response(e),
                }
            }
            ProjectState::Procurement => {
                let act = pick_actor("ContractingOfficer");
                let qty = *self.ordered_qty.get(&pid).unwrap_or(&25);
                match self.workflow.authorize_contract(
                    &act,
                    AuthorizeContractCmd {
                        project_id: pid,
                        agreed_amount: prj.estimated_budget,
                        ordered_quantity: qty,
                        correlation_id: None,
                    },
                ) {
                    Ok((p, _, _)) => self.build_response(
                        true,
                        format!("Contracted {}", p.title),
                        vec!["POLICY_CHECKS_PASSED".to_string()],
                    ),
                    Err(e) => self.error_response(e),
                }
            }
            ProjectState::Contracted => {
                let act = pick_actor("DeliverySubmitter");
                let qty = *self.ordered_qty.get(&pid).unwrap_or(&25);
                match self.workflow.submit_delivery_evidence(
                    &act,
                    SubmitDeliveryEvidenceCmd {
                        project_id: pid,
                        delivered_quantity: qty,
                        evidence_sha256: "a".repeat(64),
                        correlation_id: None,
                    },
                ) {
                    Ok((p, _)) => self.build_response(
                        true,
                        format!("Delivery logged for {}", p.title),
                        vec!["POLICY_CHECKS_PASSED".to_string()],
                    ),
                    Err(e) => self.error_response(e),
                }
            }
            ProjectState::InProgress => {
                let act = pick_actor("IndependentVerifier");
                let qty = *self.ordered_qty.get(&pid).unwrap_or(&25);
                match self.workflow.verify_delivery(
                    &act,
                    VerifyDeliveryCmd {
                        project_id: pid,
                        accepted_quantity: qty,
                        passed: true,
                        notes: "Verified on site".to_string(),
                        correlation_id: None,
                    },
                ) {
                    Ok((p, _)) => self.build_response(
                        true,
                        format!("Verified {}", p.title),
                        vec!["POLICY_CHECKS_PASSED".to_string()],
                    ),
                    Err(e) => self.error_response(e),
                }
            }
            ProjectState::Verification => {
                let act = pick_actor("DeliverySubmitter");
                let qty = *self.ordered_qty.get(&pid).unwrap_or(&25);
                let vendor_id = self.vendor_ids["VND-001"];
                let inv_no = format!("INV-WASM-{}", &pid.to_string()[..6]);
                match self.workflow.submit_invoice_and_match(
                    &act,
                    SubmitInvoiceCmd {
                        project_id: pid,
                        vendor_id,
                        external_invoice_number: inv_no,
                        invoiced_quantity: qty,
                        invoiced_amount: prj.estimated_budget,
                        correlation_id: None,
                    },
                ) {
                    Ok(InvoiceSubmissionOutcome::Matched { project, .. }) => self.build_response(
                        true,
                        format!("3-Way Match passed for {}", project.title),
                        vec!["POLICY_CHECKS_PASSED".to_string()],
                    ),
                    Ok(InvoiceSubmissionOutcome::PlacedOnHold {
                        project,
                        review_case,
                        ..
                    }) => self.build_response(
                        true,
                        format!("{} placed OnHold by 3-Way Match", project.title),
                        review_case.reason_codes,
                    ),
                    Err(e) => self.error_response(e),
                }
            }
            ProjectState::InvoiceMatched => {
                let act = pick_actor("TreasuryApprover");
                if let Err(e) = self.workflow.authorize_payment(
                    &act,
                    AuthorizePaymentCmd {
                        project_id: pid,
                        rationale: "3-way match verified".to_string(),
                        correlation_id: None,
                    },
                ) {
                    return self.error_response(e);
                }
                match self.workflow.settle_payment(
                    &act,
                    SettlePaymentCmd {
                        project_id: pid,
                        idempotency_key: format!("stl-wasm-{pid}"),
                        correlation_id: None,
                    },
                ) {
                    Ok((p, stl)) => self.build_response(
                        true,
                        format!("Settled {} ({} IDR)", p.title, stl.amount.amount()),
                        vec!["POLICY_CHECKS_PASSED".to_string()],
                    ),
                    Err(e) => self.error_response(e),
                }
            }
            other => self.build_response(
                false,
                format!("Project is currently {other:?}"),
                vec!["NO_DIRECT_TRANSITION".to_string()],
            ),
        }
    }

    /// Resolves an `OnHold` 3-Way Match case and re-submits an adjusted invoice through Rust!
    pub fn resolve_hold(
        &self,
        project_id_str: &str,
        adjusted_qty: u64,
        adjusted_amount_idr: i64,
    ) -> String {
        let Ok(pid) = ProjectId::from_str(project_id_str) else {
            return self.build_response(
                false,
                "Invalid project UUID".to_string(),
                vec!["BAD_UUID".to_string()],
            );
        };
        let treasury = &self.actors["TreasuryApprover"];
        let submitter = &self.actors["DeliverySubmitter"];
        let reader = &self.actors["Auditor"];
        let Ok(prj) = self.workflow.get_project(reader, pid) else {
            return self.build_response(
                false,
                "Project not found".to_string(),
                vec!["NOT_FOUND".to_string()],
            );
        };
        let Some(rc_id) = prj.active_review_case_id else {
            return self.build_response(
                false,
                "No active review case".to_string(),
                vec!["NO_REVIEW_CASE".to_string()],
            );
        };

        if let Err(e) = self.workflow.resolve_review_case(
            treasury,
            ResolveReviewCaseCmd {
                project_id: pid,
                review_case_id: rc_id,
                return_to_verification: true,
                resolution_note: "Adjusted to verified field units".to_string(),
                correlation_id: None,
            },
        ) {
            return self.error_response(e);
        }

        let Ok(adj_money) = Money::idr(adjusted_amount_idr) else {
            return self.build_response(
                false,
                "Invalid amount".to_string(),
                vec!["INVALID_MONEY".to_string()],
            );
        };
        let vendor_id = prj
            .procurement_id
            .and_then(|proc_id| {
                self.repo
                    .with_read(|s| {
                        s.procurements
                            .get(&proc_id)
                            .map(|pkg| pkg.selected_vendor_id)
                    })
                    .ok()
                    .flatten()
            })
            .unwrap_or(self.vendor_ids["VND-001"]);

        match self.workflow.submit_invoice_and_match(
            submitter,
            SubmitInvoiceCmd {
                project_id: pid,
                vendor_id,
                external_invoice_number: format!("INV-ADJ-{}", &pid.to_string()[..6]),
                invoiced_quantity: adjusted_qty,
                invoiced_amount: adj_money,
                correlation_id: None,
            },
        ) {
            Ok(InvoiceSubmissionOutcome::Matched { project, .. }) => self.build_response(
                true,
                format!("Adjusted 3-Way Match PASSED for {}", project.title),
                vec!["POLICY_CHECKS_PASSED".to_string()],
            ),
            Ok(InvoiceSubmissionOutcome::PlacedOnHold {
                project,
                review_case,
                ..
            }) => self.build_response(
                false,
                format!("{} STILL OnHold: qty exceeds verified cap", project.title),
                review_case.reason_codes,
            ),
            Err(e) => self.error_response(e),
        }
    }

    pub fn submit_community_pin(&self, category: &str, location: &str, summary: &str) -> String {
        match self
            .workflow
            .submit_community_report(SubmitCommunityReportCmd {
                organization_id: self.org_id,
                project_id: None,
                category: category.to_string(),
                summary: summary.to_string(),
                location_label: location.to_string(),
                evidence_sha256: None,
            }) {
            Ok(_) => self.build_response(
                true,
                "Community report persisted cleanly (0 PII)".to_string(),
                vec!["REPORT_RECORDED".to_string()],
            ),
            Err(e) => self.error_response(e),
        }
    }
}

impl CivitasWasmEngine {
    fn create_seeded() -> Self {
        let org_id = OrganizationId::new_v4();
        let repo = InMemoryRepository::new();
        let workflow = WorkflowService::new(repo.clone(), PolicyEngine::default());

        let mk = |role: Role, actor_type: ActorType| ActorContext {
            actor_id: ActorId::new_v4(),
            actor_type,
            organization_id: org_id,
            role,
            permissions: ActorContext::default_permissions_for_role(role),
            scope: AuthorityScope {
                organization_id: org_id,
                max_transaction_amount: None,
                allowed_projects: None,
            },
            expires_at: None,
            revoked: false,
        };

        let mut actors = HashMap::new();
        actors.insert("Proposer".to_string(), mk(Role::Proposer, ActorType::Human));
        actors.insert(
            "BudgetAuthority".to_string(),
            mk(Role::BudgetAuthority, ActorType::Human),
        );
        actors.insert(
            "ProcurementOfficer".to_string(),
            mk(Role::ProcurementOfficer, ActorType::Human),
        );
        actors.insert(
            "ContractingOfficer".to_string(),
            mk(Role::ContractingOfficer, ActorType::Human),
        );
        actors.insert(
            "DeliverySubmitter".to_string(),
            mk(Role::DeliverySubmitter, ActorType::Human),
        );
        actors.insert(
            "IndependentVerifier".to_string(),
            mk(Role::IndependentVerifier, ActorType::Human),
        );
        actors.insert(
            "TreasuryApprover".to_string(),
            mk(Role::TreasuryApprover, ActorType::Human),
        );
        actors.insert("Auditor".to_string(), mk(Role::Auditor, ActorType::Human));
        actors.insert(
            "AgentPlanning".to_string(),
            mk(Role::Agent(AgentRole::Planning), ActorType::Agent),
        );
        actors.insert(
            "AgentBudget".to_string(),
            mk(Role::Agent(AgentRole::Budget), ActorType::Agent),
        );

        let mut pool_ids = HashMap::new();
        for (code, name, ceiling) in [
            ("APBD-INFRA-2026", "Infrastructure Fund", 2_500_000_000_i64),
            (
                "DAK-SANITASI-2026",
                "Water & Sanitation Grant",
                1_500_000_000_i64,
            ),
            (
                "RESERVE-MAINT-2026",
                "Asset Maintenance Pool",
                900_000_000_i64,
            ),
        ] {
            let id = BudgetSourceId::new_v4();
            let _ = workflow.seed_budget_source(BudgetSource {
                id,
                organization_id: org_id,
                code: code.to_string(),
                name: name.to_string(),
                fiscal_year: 2026,
                ceiling: Money::idr(ceiling).expect("valid"),
                reserved: Money::zero_idr(),
                disbursed: Money::zero_idr(),
            });
            pool_ids.insert(code.to_string(), id);
        }

        let mut vendor_ids = HashMap::new();
        let coi_proc = actors["ProcurementOfficer"].actor_id;
        for (code, name, conflicted) in [
            ("VND-001", "CV Karya Tirta Nusantara", Vec::new()),
            ("VND-004", "PT Sumber Air Bersih", Vec::new()),
            ("VND-015", "CV Konflik Teruji (COI)", vec![coi_proc]),
        ] {
            let id = VendorId::new_v4();
            let _ = workflow.seed_vendor(Vendor {
                id,
                registration_code: code.to_string(),
                name: name.to_string(),
                active: true,
                conflicted_actors: conflicted,
            });
            vendor_ids.insert(code.to_string(), id);
        }

        let mut engine = Self {
            org_id,
            repo,
            workflow,
            actors,
            pool_ids,
            vendor_ids,
            ordered_qty: HashMap::new(),
        };

        engine.seed_initial_projects();
        engine
    }

    fn seed_initial_projects(&mut self) {
        // 1. Seed a completed Stormwater Culvert
        let p1 = self.seed_complete(
            "Stormwater Culvert",
            "Drainage",
            250_000_000,
            100,
            "APBD-INFRA-2026",
            "VND-001",
        );
        self.ordered_qty.insert(p1.id, 100);

        // 2. Seed Clean Water Plant that triggers real 3-Way Match OnHold (48 verified vs 60 invoiced!)
        let proposer = &self.actors["Proposer"];
        let budget = &self.actors["BudgetAuthority"];
        let proc = &self.actors["ProcurementOfficer"];
        let contract = &self.actors["ContractingOfficer"];
        let sub = &self.actors["DeliverySubmitter"];
        let ver = &self.actors["IndependentVerifier"];

        if let Ok(water) = self.workflow.create_project_proposal(
            proposer,
            CreateProposalCmd {
                title: "Clean Water Plant".to_string(),
                category: "Water".to_string(),
                description: "Municipal water filtration plant".to_string(),
                estimated_budget: Money::idr(300_000_000).expect("valid"),
                correlation_id: None,
            },
        ) {
            self.ordered_qty.insert(water.id, 60);
            let _ = self.workflow.review_project_proposal(
                budget,
                ReviewProposalCmd {
                    project_id: water.id,
                    approve: true,
                    note: "Approved".to_string(),
                    correlation_id: None,
                },
            );
            let _ = self.workflow.reserve_budget(
                budget,
                ReserveBudgetCmd {
                    project_id: water.id,
                    budget_source_id: self.pool_ids["DAK-SANITASI-2026"],
                    amount: Money::idr(300_000_000).expect("valid"),
                    correlation_id: None,
                },
            );
            let _ = self.workflow.select_vendor(
                proc,
                SelectVendorCmd {
                    project_id: water.id,
                    vendor_id: self.vendor_ids["VND-004"],
                    method: ProcurementMethod::Tender,
                    quoted_amount: Money::idr(290_000_000).expect("valid"),
                    correlation_id: None,
                },
            );
            let _ = self.workflow.authorize_contract(
                contract,
                AuthorizeContractCmd {
                    project_id: water.id,
                    agreed_amount: Money::idr(290_000_000).expect("valid"),
                    ordered_quantity: 60,
                    correlation_id: None,
                },
            );
            let _ = self.workflow.submit_delivery_evidence(
                sub,
                SubmitDeliveryEvidenceCmd {
                    project_id: water.id,
                    delivered_quantity: 60,
                    evidence_sha256: "b".repeat(64),
                    correlation_id: None,
                },
            );
            let _ = self.workflow.verify_delivery(
                ver,
                VerifyDeliveryCmd {
                    project_id: water.id,
                    accepted_quantity: 48,
                    passed: true,
                    notes: "48 of 60 units passed pressure test".to_string(),
                    correlation_id: None,
                },
            );
            let _ = self.workflow.submit_invoice_and_match(
                sub,
                SubmitInvoiceCmd {
                    project_id: water.id,
                    vendor_id: self.vendor_ids["VND-004"],
                    external_invoice_number: "INV-WTR-60".to_string(),
                    invoiced_quantity: 60,
                    invoiced_amount: Money::idr(290_000_000).expect("valid"),
                    correlation_id: None,
                },
            );
        }

        // 3. Seed District School Wing in MultiSig UnderReview (1/2 votes)
        if let Ok(school) = self.workflow.create_project_proposal_with_mode(
            proposer,
            CreateProposalCmd {
                title: "District School Wing".to_string(),
                category: "EducationFacilities".to_string(),
                description: "School roof and classroom rehabilitation".to_string(),
                estimated_budget: Money::idr(160_000_000).expect("valid"),
                correlation_id: None,
            },
            DeliberationMode::MultiSigQuorum {
                required_approvals: 2,
            },
        ) {
            self.ordered_qty.insert(school.id, 16);
            let _ = self.workflow.cast_governance_vote(
                proc,
                CastGovernanceVoteCmd {
                    project_id: school.id,
                    approve: true,
                    rationale: "Structural safety priority".to_string(),
                    correlation_id: None,
                },
            );
        }
    }

    fn seed_complete(
        &self,
        title: &str,
        category: &str,
        budget_idr: i64,
        qty: u64,
        pool_code: &str,
        vendor_code: &str,
    ) -> Project {
        let amt = Money::idr(budget_idr).expect("valid");
        let p = self
            .workflow
            .create_project_proposal(
                &self.actors["Proposer"],
                CreateProposalCmd {
                    title: title.to_string(),
                    category: category.to_string(),
                    description: title.to_string(),
                    estimated_budget: amt,
                    correlation_id: None,
                },
            )
            .expect("proposal");
        let _ = self.workflow.review_project_proposal(
            &self.actors["BudgetAuthority"],
            ReviewProposalCmd {
                project_id: p.id,
                approve: true,
                note: "Ok".to_string(),
                correlation_id: None,
            },
        );
        let _ = self.workflow.reserve_budget(
            &self.actors["BudgetAuthority"],
            ReserveBudgetCmd {
                project_id: p.id,
                budget_source_id: self.pool_ids[pool_code],
                amount: amt,
                correlation_id: None,
            },
        );
        let _ = self.workflow.select_vendor(
            &self.actors["ProcurementOfficer"],
            SelectVendorCmd {
                project_id: p.id,
                vendor_id: self.vendor_ids[vendor_code],
                method: ProcurementMethod::Tender,
                quoted_amount: amt,
                correlation_id: None,
            },
        );
        let _ = self.workflow.authorize_contract(
            &self.actors["ContractingOfficer"],
            AuthorizeContractCmd {
                project_id: p.id,
                agreed_amount: amt,
                ordered_quantity: qty,
                correlation_id: None,
            },
        );
        let _ = self.workflow.submit_delivery_evidence(
            &self.actors["DeliverySubmitter"],
            SubmitDeliveryEvidenceCmd {
                project_id: p.id,
                delivered_quantity: qty,
                evidence_sha256: "c".repeat(64),
                correlation_id: None,
            },
        );
        let _ = self.workflow.verify_delivery(
            &self.actors["IndependentVerifier"],
            VerifyDeliveryCmd {
                project_id: p.id,
                accepted_quantity: qty,
                passed: true,
                notes: "Passed".to_string(),
                correlation_id: None,
            },
        );
        let _ = self.workflow.submit_invoice_and_match(
            &self.actors["DeliverySubmitter"],
            SubmitInvoiceCmd {
                project_id: p.id,
                vendor_id: self.vendor_ids[vendor_code],
                external_invoice_number: format!("INV-{}", &p.id.to_string()[..6]),
                invoiced_quantity: qty,
                invoiced_amount: amt,
                correlation_id: None,
            },
        );
        let _ = self.workflow.authorize_payment(
            &self.actors["TreasuryApprover"],
            AuthorizePaymentCmd {
                project_id: p.id,
                rationale: "Approved".to_string(),
                correlation_id: None,
            },
        );
        let (done, _) = self
            .workflow
            .settle_payment(
                &self.actors["TreasuryApprover"],
                SettlePaymentCmd {
                    project_id: p.id,
                    idempotency_key: format!("stl-seed-{}", p.id),
                    correlation_id: None,
                },
            )
            .expect("settled");
        done
    }

    fn error_response(&self, err: WorkflowError) -> String {
        match err {
            WorkflowError::PolicyBlocked {
                reasons, decision, ..
            } => self.build_response(
                false,
                format!("Blocked by Rust PolicyEngine: {:?}", decision.outcome),
                reasons,
            ),
            other => {
                self.build_response(false, other.to_string(), vec!["WORKFLOW_ERROR".to_string()])
            }
        }
    }

    fn build_response(&self, ok: bool, message: String, reason_codes: Vec<String>) -> String {
        let audit_valid = self.workflow.verify_audit_chain().is_ok();
        let trial_net = self.workflow.trial_balance_net().unwrap_or(-1);
        let resp = self
            .repo
            .with_read(|snap| {
                let pools = snap
                    .budget_sources
                    .values()
                    .map(|b| WasmPoolSummary {
                        id: b.id.to_string(),
                        code: b.code.clone(),
                        name: b.name.clone(),
                        ceiling_idr: b.ceiling.amount(),
                        reserved_idr: b.reserved.amount(),
                        disbursed_idr: b.disbursed.amount(),
                        available_idr: b.available().map(|m| m.amount()).unwrap_or(0),
                    })
                    .collect();

                let projects = snap
                    .projects
                    .values()
                    .map(|p| {
                        let contract_amount_idr = p
                            .contract_id
                            .and_then(|cid| snap.contracts.get(&cid))
                            .map(|c| c.agreed_amount.amount());
                        let settled_amount_idr = p
                            .settlement_id
                            .and_then(|sid| snap.settlements.get(&sid))
                            .map(|s| s.amount.amount());
                        let verified_qty = p
                            .verification_id
                            .and_then(|vid| snap.verifications.get(&vid))
                            .map(|v| v.accepted_quantity);
                        let votes_count = snap
                            .governance_votes
                            .get(&p.id)
                            .map(|v| v.len())
                            .unwrap_or(0);
                        WasmProjectSummary {
                            id: p.id.to_string(),
                            title: p.title.clone(),
                            category: p.category.clone(),
                            state: p.state,
                            estimated_budget_idr: p.estimated_budget.amount(),
                            contract_amount_idr,
                            settled_amount_idr,
                            ordered_qty: *self.ordered_qty.get(&p.id).unwrap_or(&20),
                            verified_qty,
                            review_case_id: p.active_review_case_id.map(|id| id.to_string()),
                            votes_count,
                        }
                    })
                    .collect();

                let recent_audits = snap
                    .audit_events
                    .iter()
                    .rev()
                    .take(20)
                    .map(|a| WasmAuditSummary {
                        seq_no: a.seq_no,
                        event_type: a.event_type.clone(),
                        resource_id: a.resource_id.clone(),
                        outcome: a.outcome.clone(),
                        reason_codes: a.reason_codes.clone(),
                        event_hash: a.event_hash.clone(),
                    })
                    .collect();

                WasmWorldResponse {
                    ok,
                    engine: "civitas-wasm-rust-core".to_string(),
                    message,
                    reason_codes,
                    audit_valid,
                    audit_count: snap.audit_events.len(),
                    trial_balance_net_idr: trial_net,
                    pools,
                    projects,
                    recent_audits,
                }
            })
            .unwrap_or_else(|e| WasmWorldResponse {
                ok: false,
                engine: "civitas-wasm-rust-core".to_string(),
                message: e,
                reason_codes: vec!["STORAGE_ERROR".to_string()],
                audit_valid: false,
                audit_count: 0,
                trial_balance_net_idr: -1,
                pools: Vec::new(),
                projects: Vec::new(),
                recent_audits: Vec::new(),
            });

        serde_json::to_string(&resp).unwrap_or_else(|_| "{\"ok\":false}".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wasm_world_boots_and_enforces_sod_and_three_way_match_in_rust() {
        let mut eng = CivitasWasmEngine::new();
        let boot: WasmWorldResponse =
            serde_json::from_str(&eng.snapshot_json()).expect("valid json");
        assert!(boot.ok);
        assert!(boot.audit_valid);
        assert_eq!(boot.trial_balance_net_idr, 0);

        let water = boot
            .projects
            .iter()
            .find(|p| p.title == "Clean Water Plant")
            .expect("water plant seeded");
        assert_eq!(water.state, ProjectState::OnHold);

        // Self-propose & AI override check
        let prop: WasmWorldResponse = serde_json::from_str(&eng.propose_project(
            "WASM Solar Clinic",
            "HealthFacilities",
            140_000_000,
            false,
        ))
        .expect("proposed");
        let new_prj = prop
            .projects
            .iter()
            .find(|p| p.title == "WASM Solar Clinic")
            .expect("found");

        let sod_block: WasmWorldResponse = serde_json::from_str(&eng.advance_stage(
            &new_prj.id,
            Some("Proposer".to_string()),
            false,
        ))
        .expect("sod response");
        assert!(!sod_block.ok);

        // Resolve Water Hold cleanly to verified 48 units
        let resolved: WasmWorldResponse =
            serde_json::from_str(&eng.resolve_hold(&water.id, 48, 232_000_000)).expect("resolved");
        assert!(resolved.ok);
        let water_after = resolved
            .projects
            .iter()
            .find(|p| p.id == water.id)
            .expect("water");
        assert_eq!(water_after.state, ProjectState::InvoiceMatched);
        assert_eq!(resolved.trial_balance_net_idr, 0);
        assert!(resolved.audit_valid);
    }
}
