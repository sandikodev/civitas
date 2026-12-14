//! JSON-RPC 2.0 MCP Server library for CIVITAS (Phase 5 Interoperability).
//!
//! Security Invariant (TB-2):
//! External AI clients connected via MCP are untrusted operators. This server intentionally
//! does NOT expose treasury disbursement (`authorize_payment`, `settle_payment`) or policy
//! bypass mechanisms; only bounded read/transparency/community-reporting/verification tools
//! are allowlisted.

#![forbid(unsafe_code)]

use civitas_adapter_procurement::build_ocds_package;
use civitas_domain::OrganizationId;
use civitas_policy::PolicyEngine;
use civitas_workflow::{
    CivitasRepository, InMemoryRepository, SubmitCommunityReportCmd, WorkflowService,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::str::FromStr;

#[derive(Debug, Deserialize)]
pub struct JsonRpcRequest {
    pub jsonrpc: String,
    #[serde(default)]
    pub id: Option<Value>,
    pub method: String,
    #[serde(default)]
    pub params: Value,
}

#[derive(Debug, Serialize)]
pub struct JsonRpcResponse {
    pub jsonrpc: &'static str,
    pub id: Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub result: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<JsonRpcError>,
}

#[derive(Debug, Serialize)]
pub struct JsonRpcError {
    pub code: i32,
    pub message: String,
}

pub struct CivitasMcpServer<R: CivitasRepository> {
    workflow: WorkflowService<R>,
}

impl CivitasMcpServer<InMemoryRepository> {
    #[must_use]
    pub fn in_memory() -> Self {
        Self {
            workflow: WorkflowService::new(InMemoryRepository::new(), PolicyEngine::default()),
        }
    }
}

impl<R: CivitasRepository> CivitasMcpServer<R> {
    #[must_use]
    pub const fn new(workflow: WorkflowService<R>) -> Self {
        Self { workflow }
    }

    #[must_use]
    pub const fn workflow(&self) -> &WorkflowService<R> {
        &self.workflow
    }

    pub fn handle_request(&self, req: &JsonRpcRequest) -> Option<JsonRpcResponse> {
        let id = req.id.clone()?;
        let response = match req.method.as_str() {
            "initialize" => ok(
                id,
                json!({
                    "protocolVersion": "2024-11-05",
                    "capabilities": { "tools": {} },
                    "serverInfo": {
                        "name": "civitas-mcp",
                        "version": env!("CARGO_PKG_VERSION")
                    }
                }),
            ),
            "ping" => ok(id, json!({})),
            "tools/list" => ok(
                id,
                json!({
                    "tools": [
                        {
                            "name": "civitas_list_public_projects",
                            "description": "List sanitized public project transparency projections (no actor PII)",
                            "inputSchema": { "type": "object", "properties": {} }
                        },
                        {
                            "name": "civitas_export_ocds",
                            "description": "Export public projects as Open Contracting Data Standard (OCDS 1.1) JSON",
                            "inputSchema": { "type": "object", "properties": {} }
                        },
                        {
                            "name": "civitas_verify_audit_chain",
                            "description": "Verify cryptographic SHA-256 hash-chain continuity across audit events",
                            "inputSchema": { "type": "object", "properties": {} }
                        },
                        {
                            "name": "civitas_trial_balance",
                            "description": "Verify exact double-entry accounting ledger net balance equals 0 IDR",
                            "inputSchema": { "type": "object", "properties": {} }
                        },
                        {
                            "name": "civitas_submit_community_report",
                            "description": "Submit a public infrastructure/environmental need report without PII",
                            "inputSchema": {
                                "type": "object",
                                "required": ["organization_id", "category", "summary", "location_label"],
                                "properties": {
                                    "organization_id": { "type": "string" },
                                    "category": { "type": "string" },
                                    "summary": { "type": "string" },
                                    "location_label": { "type": "string" }
                                }
                            }
                        }
                    ]
                }),
            ),
            "tools/call" => self.handle_tool_call(id, &req.params),
            _ => err(id, -32601, format!("method not found: {}", req.method)),
        };
        Some(response)
    }

    fn handle_tool_call(&self, id: Value, params: &Value) -> JsonRpcResponse {
        let Some(name) = params.get("name").and_then(Value::as_str) else {
            return err(id, -32602, "missing tool name".to_string());
        };
        let args = params
            .get("arguments")
            .cloned()
            .unwrap_or_else(|| json!({}));

        match name {
            "civitas_list_public_projects" => match self.workflow.list_public_projects() {
                Ok(projects) => tool_json(id, json!({ "projects": projects })),
                Err(e) => err(id, -32000, e.to_string()),
            },
            "civitas_export_ocds" => match self.workflow.list_public_projects() {
                Ok(views) => {
                    let pkg = build_ocds_package(&views, "CIVITAS MCP Server");
                    tool_json(id, json!(pkg))
                }
                Err(e) => err(id, -32000, e.to_string()),
            },
            "civitas_verify_audit_chain" => match self.workflow.verify_audit_chain() {
                Ok(event_count) => {
                    tool_json(id, json!({ "valid": true, "event_count": event_count }))
                }
                Err(e) => err(id, -32000, e.to_string()),
            },
            "civitas_trial_balance" => match self.workflow.trial_balance_net() {
                Ok(net) => tool_json(
                    id,
                    json!({ "trial_balance_net_idr": net, "balanced": net == 0 }),
                ),
                Err(e) => err(id, -32000, e.to_string()),
            },
            "civitas_submit_community_report" => {
                let org_raw = args
                    .get("organization_id")
                    .and_then(Value::as_str)
                    .unwrap_or("");
                let Ok(org_id) = OrganizationId::from_str(org_raw) else {
                    return err(id, -32602, "invalid organization_id UUID".to_string());
                };
                let category = args
                    .get("category")
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .to_string();
                let summary = args
                    .get("summary")
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .to_string();
                let location_label = args
                    .get("location_label")
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .to_string();
                match self
                    .workflow
                    .submit_community_report(SubmitCommunityReportCmd {
                        organization_id: org_id,
                        project_id: None,
                        category,
                        summary,
                        location_label,
                        evidence_sha256: None,
                    }) {
                    Ok(report) => tool_json(id, json!({ "report": report })),
                    Err(e) => err(id, -32602, e.to_string()),
                }
            }
            // Enforce TB-2: reject any unlisted / privileged mutation attempts explicitly
            other => err(
                id,
                -32601,
                format!("tool '{other}' is not allowlisted for MCP access (TB-2 enforced)"),
            ),
        }
    }
}

fn ok(id: Value, result: Value) -> JsonRpcResponse {
    JsonRpcResponse {
        jsonrpc: "2.0",
        id,
        result: Some(result),
        error: None,
    }
}

fn err(id: Value, code: i32, message: String) -> JsonRpcResponse {
    JsonRpcResponse {
        jsonrpc: "2.0",
        id,
        result: None,
        error: Some(JsonRpcError { code, message }),
    }
}

fn tool_json(id: Value, payload: Value) -> JsonRpcResponse {
    let text = serde_json::to_string_pretty(&payload).unwrap_or_else(|_| "{}".to_string());
    ok(
        id,
        json!({
            "content": [{ "type": "text", "text": text }],
            "structuredContent": payload
        }),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mcp_lists_allowlisted_tools_and_blocks_privileged_payment_tool() {
        let server = CivitasMcpServer::in_memory();

        let list_req = JsonRpcRequest {
            jsonrpc: "2.0".to_string(),
            id: Some(json!(1)),
            method: "tools/list".to_string(),
            params: json!({}),
        };
        let list_res = server.handle_request(&list_req).expect("response");
        let tools = list_res.result.expect("result")["tools"]
            .as_array()
            .expect("tools array")
            .clone();
        assert!(!tools.is_empty());

        let forbidden_req = JsonRpcRequest {
            jsonrpc: "2.0".to_string(),
            id: Some(json!(2)),
            method: "tools/call".to_string(),
            params: json!({
                "name": "settle_payment",
                "arguments": { "amount_idr": 999999999 }
            }),
        };
        let blocked = server.handle_request(&forbidden_req).expect("response");
        assert!(blocked.error.is_some());
        assert_eq!(blocked.error.expect("err").code, -32601);

        let tb_req = JsonRpcRequest {
            jsonrpc: "2.0".to_string(),
            id: Some(json!(3)),
            method: "tools/call".to_string(),
            params: json!({ "name": "civitas_trial_balance", "arguments": {} }),
        };
        let tb_res = server.handle_request(&tb_req).expect("response");
        assert_eq!(
            tb_res.result.expect("res")["structuredContent"]["balanced"],
            Value::Bool(true)
        );
    }
}
