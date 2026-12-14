use civitas_api_server::build_router;
use civitas_policy::PolicyEngine;
use civitas_workflow::{LocalFileRepository, WorkflowService};
use std::env;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .init();

    let data_file =
        env::var("CIVITAS_DATA_FILE").unwrap_or_else(|_| "data/civitas_state.json".to_string());
    let bind_addr = env::var("CIVITAS_BIND_ADDR").unwrap_or_else(|_| "127.0.0.1:8080".to_string());

    let repo = LocalFileRepository::open(&data_file)?;
    let workflow = WorkflowService::new(repo, PolicyEngine::default());
    let app = build_router(workflow);

    tracing::info!("CIVITAS API server listening on {bind_addr} (store: {data_file})");
    let listener = tokio::net::TcpListener::bind(&bind_addr).await?;
    axum::serve(listener, app).await?;
    Ok(())
}
