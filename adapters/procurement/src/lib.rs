//! Procurement interoperability adapter for CIVITAS.
//!
//! Translates sanitized `PublicProjectView` projections into Open Contracting Data Standard
//! (OCDS 1.1) release packages and structures non-credentialed Perpres 46/2025 SIRUP metadata.

#![forbid(unsafe_code)]

use civitas_domain::{ProcurementMethod, ProjectId, PublicProjectView};
use serde::{Deserialize, Serialize};

/// Non-authoritative Perpres 46/2025 SIRUP / e-Katalog reference envelope (no live credentials).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SirupPackageRef {
    pub sirup_code: String,
    pub fiscal_year: i32,
    pub procurement_method: ProcurementMethod,
    pub project_id: ProjectId,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OcdsReleasePackage {
    pub version: String,
    pub license: String,
    pub publisher_name: String,
    pub releases: Vec<serde_json::Value>,
}

/// Builds an OCDS 1.1 compliant JSON package strictly from sanitized `PublicProjectView` data.
#[must_use]
pub fn build_ocds_package(views: &[PublicProjectView], publisher_name: &str) -> OcdsReleasePackage {
    let releases = views
        .iter()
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

    OcdsReleasePackage {
        version: "1.1".to_string(),
        license: "https://opensource.org/licenses/Apache-2.0".to_string(),
        publisher_name: publisher_name.to_string(),
        releases,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;
    use civitas_domain::{Money, ProjectState};

    #[test]
    fn exports_sanitized_ocds_without_internal_pii() {
        let view = PublicProjectView {
            project_id: ProjectId::new_v4(),
            title: "Solar Lighting Corridor".to_string(),
            category: "energy".to_string(),
            state: ProjectState::Completed,
            estimated_budget: Money::idr(100_000_000).expect("valid"),
            contracted_amount: Some(Money::idr(95_000_000).expect("valid")),
            settled_amount: Some(Money::idr(95_000_000).expect("valid")),
            updated_at: Utc::now(),
        };
        let pkg = build_ocds_package(&[view], "CIVITAS Simulator");
        assert_eq!(pkg.version, "1.1");
        assert_eq!(pkg.releases.len(), 1);
        let serialized = serde_json::to_string(&pkg).expect("json");
        assert!(!serialized.contains("actor_id"));
    }
}
