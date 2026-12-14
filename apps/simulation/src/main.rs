use civitas_sim::run_scenario;
use std::fs;
use std::path::Path;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let fixture_path = std::env::args()
        .nth(1)
        .unwrap_or_else(|| "fixtures/public_works_scenario.json".to_string());
    let json = fs::read_to_string(Path::new(&fixture_path))?;
    let report = run_scenario(&json)?;
    println!("{}", serde_json::to_string_pretty(&report)?);
    Ok(())
}
