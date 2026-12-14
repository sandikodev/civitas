use crate::{Money, Project, ProjectId, ProjectState};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Sanitized public projection served to the Public Explorer interface (Section 13.3 & ADR-011).
/// Intentionally omits all actor PII, internal review remarks, credentials, and confidential flags.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PublicProjectView {
    pub project_id: ProjectId,
    pub title: String,
    pub category: String,
    pub state: ProjectState,
    pub estimated_budget: Money,
    pub contracted_amount: Option<Money>,
    pub settled_amount: Option<Money>,
    pub updated_at: DateTime<Utc>,
}

impl PublicProjectView {
    #[must_use]
    pub fn from_project(
        project: &Project,
        contracted_amount: Option<Money>,
        settled_amount: Option<Money>,
    ) -> Self {
        Self {
            project_id: project.id,
            title: project.title.clone(),
            category: project.category.clone(),
            state: project.state,
            estimated_budget: project.estimated_budget,
            contracted_amount,
            settled_amount,
            updated_at: project.updated_at,
        }
    }
}
