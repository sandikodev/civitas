## Summary
Describe what this PR changes and why.

## CIVITAS Non-Negotiable Checklist
- [ ] No floating-point (`f32`/`f64`) money or budgets
- [ ] All state mutations pass through `PolicyEngine::evaluate` and emit hash-chained `AuditEvent`s
- [ ] Separation of Duties (`stage_actors`) preserved
- [ ] Public routes return strictly sanitized `PublicProjectView` projections
- [ ] `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, and `cargo test --workspace` checked honestly (no fabricated results)
- [ ] `TASKS.md`, `CHANGELOG.md`, and `PROJECT_STATUS.md` updated if applicable
