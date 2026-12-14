use civitas_sim::run_scenario;

#[test]
fn executes_full_10_project_simulation_with_holds_assets_agents_and_zero_trial_balance() {
    let json = include_str!("../../../fixtures/public_works_scenario.json");
    let report = run_scenario(json).expect("simulation succeeds");

    assert_eq!(report.projects_total, 10);
    assert_eq!(report.completed_projects, 9);
    assert_eq!(report.on_hold_projects, 1);
    assert_eq!(report.registered_assets, 9);
    assert_eq!(report.agents_registered, 5);
    assert_eq!(report.trial_balance_net_idr, 0);
    assert!(report.audit_events_verified > 90);
    assert_eq!(report.adversarial_checks_passed, 4);
}
