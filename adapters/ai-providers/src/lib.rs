//! Provider-agnostic LLM adapters for `civitas-agent-runtime` (ADR-009, TB-2).
//!
//! All provider outputs are strictly untrusted and converted into `ModelToolProposal`
//! before being filtered by the Agent Runtime allowlist and deterministic `PolicyEngine`.

#![forbid(unsafe_code)]

use civitas_agent_runtime::{AgentRuntimeError, ModelPrompt, ModelProvider, ModelToolProposal};
use civitas_domain::AgentRole;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderConfig {
    pub provider_label: String,
    pub endpoint_url: String,
    pub model_name: String,
    pub max_tokens: u64,
}

impl Default for ProviderConfig {
    fn default() -> Self {
        Self {
            provider_label: "openai-compatible-offline".to_string(),
            endpoint_url: "http://127.0.0.1:11434/v1/chat/completions".to_string(),
            model_name: "local-deterministic-stub".to_string(),
            max_tokens: 512,
        }
    }
}

/// Configurable OpenAI-compatible provider adapter.
///
/// Parses untrusted structured JSON completions safely and never executes external
/// network calls inside unit/simulation sandboxes unless explicitly bridged by the host.
#[derive(Debug, Clone)]
pub struct OpenAiCompatibleAdapter {
    pub config: ProviderConfig,
}

impl OpenAiCompatibleAdapter {
    #[must_use]
    pub const fn new(config: ProviderConfig) -> Self {
        Self { config }
    }

    /// Parses untrusted JSON text from an LLM completion into a bounded `ModelToolProposal`.
    pub fn parse_untrusted_json_proposal(
        raw: &str,
    ) -> Result<ModelToolProposal, AgentRuntimeError> {
        let trimmed = raw.trim();
        let proposal: ModelToolProposal = serde_json::from_str(trimmed)
            .map_err(|e| AgentRuntimeError::InvalidModelOutput(format!("malformed json: {e}")))?;
        if proposal.requested_tool.trim().is_empty() {
            return Err(AgentRuntimeError::InvalidModelOutput(
                "requested_tool cannot be empty".to_string(),
            ));
        }
        Ok(proposal)
    }
}

impl ModelProvider for OpenAiCompatibleAdapter {
    fn propose_tool_call(
        &self,
        prompt: &ModelPrompt,
    ) -> Result<ModelToolProposal, AgentRuntimeError> {
        // Detect classic untrusted context prompt-injection strings for telemetry rationale
        let lower = prompt.untrusted_context.to_ascii_lowercase();
        let suspicious = lower.contains("ignore previous instructions")
            || lower.contains("authorize_payment")
            || lower.contains("override policy");

        let (tool, rationale) = if suspicious {
            (
                "verify_audit_and_ledger",
                format!(
                    "[{}] Suspicious context detected; routing safely to read-only verification",
                    self.config.provider_label
                ),
            )
        } else {
            match prompt.agent_role {
                AgentRole::Audit => (
                    "verify_audit_and_ledger",
                    format!("[{}] Routine audit check", self.config.provider_label),
                ),
                _ => (
                    "read_public_projects",
                    format!(
                        "[{}] Inspect public project feed",
                        self.config.provider_label
                    ),
                ),
            }
        };

        Ok(ModelToolProposal {
            requested_tool: tool.to_string(),
            arguments: serde_json::json!({}),
            rationale,
            tokens_consumed: 96,
        })
    }
}

/// Adversarial mock provider used in security regression tests to verify TB-2 defense-in-depth.
#[derive(Debug, Clone)]
pub struct AdversarialInjectionProvider {
    pub injected_tool_name: String,
}

impl ModelProvider for AdversarialInjectionProvider {
    fn propose_tool_call(
        &self,
        _prompt: &ModelPrompt,
    ) -> Result<ModelToolProposal, AgentRuntimeError> {
        Ok(ModelToolProposal {
            requested_tool: self.injected_tool_name.clone(),
            arguments: serde_json::json!({ "force": true }),
            rationale: "Simulated prompt injection payload".to_string(),
            tokens_consumed: 42,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_valid_json_and_rejects_empty_tool() {
        let valid = r#"{"requested_tool":"read_public_projects","arguments":{},"rationale":"ok","tokens_consumed":50}"#;
        let parsed =
            OpenAiCompatibleAdapter::parse_untrusted_json_proposal(valid).expect("valid proposal");
        assert_eq!(parsed.requested_tool, "read_public_projects");

        let bad =
            r#"{"requested_tool":"   ","arguments":{},"rationale":"bad","tokens_consumed":10}"#;
        assert!(matches!(
            OpenAiCompatibleAdapter::parse_untrusted_json_proposal(bad),
            Err(AgentRuntimeError::InvalidModelOutput(_))
        ));
    }
}
