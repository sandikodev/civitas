#![forbid(unsafe_code)]

use civitas_mcp::{CivitasMcpServer, JsonRpcRequest};
use std::io::{self, BufRead, Write};

fn main() {
    let server = CivitasMcpServer::in_memory();
    let stdin = io::stdin();
    let mut stdout = io::stdout();

    for line_res in stdin.lock().lines() {
        let Ok(line) = line_res else { break };
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let Ok(req) = serde_json::from_str::<JsonRpcRequest>(trimmed) else {
            let err_json = serde_json::json!({
                "jsonrpc": "2.0",
                "id": serde_json::Value::Null,
                "error": { "code": -32700, "message": "parse error" }
            });
            let _ = writeln!(stdout, "{err_json}");
            let _ = stdout.flush();
            continue;
        };
        if let Some(resp) = server.handle_request(&req)
            && let Ok(serialized) = serde_json::to_string(&resp)
        {
            let _ = writeln!(stdout, "{serialized}");
            let _ = stdout.flush();
        }
    }
}
