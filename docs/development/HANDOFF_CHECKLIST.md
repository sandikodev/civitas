# Agent Task Handoff Checklist

Before marking any task `Implemented`, `Tested`, or `Reviewed` in [TASKS.md](../../TASKS.md), verify every item below (`MASTER_PROMPT.md` Section 22):

---

## 1. Functional & Domain Integrity
- [ ] Purpose, domain concepts, state transitions, and failure behavior are documented.
- [ ] No floating-point numbers (`f32`/`f64`) used for money or quantities.
- [ ] Strongly typed IDs used across public crate boundaries.
- [ ] State mutations occur solely through validated `Project::transition_to` / domain methods.

## 2. Security, Policy & Privacy
- [ ] Authorization and `PolicyEngine::evaluate` run server-side before state changes.
- [ ] Separation-of-Duties (`stage_actors` / `conflicted_actors`) enforced and tested.
- [ ] Denied/blocked operations still emit structured `AuditEvent` records.
- [ ] Public endpoints return `PublicProjectView` (zero PII, internal notes, or credentials).
- [ ] Logs and API error bodies do not leak secrets, tokens, or raw internal stack/file paths.

## 3. Testing & Quality Gates
- [ ] Unit tests cover new domain rules, policy predicates, and edge cases.
- [ ] Integration / invariant tests cover happy path AND failure/adversarial path.
- [ ] `cargo fmt --check` passes with exit code `0`.
- [ ] `cargo clippy --all-targets -- -D warnings` passes (or blocker explicitly logged in `KNOWN_LIMITATIONS.md`).
- [ ] `cargo test --workspace` passes (or blocker explicitly logged in `KNOWN_LIMITATIONS.md`).

## 4. Documentation & Project Tracking
- [ ] Relevant ADRs updated or new ADR created if an architectural choice was made.
- [ ] [TASKS.md](../../TASKS.md) status reflects truth (`Implemented` vs `Tested` vs `Blocked`).
- [ ] [CHANGELOG.md](../../CHANGELOG.md) updated under `[Unreleased]`.
- [ ] [PROJECT_STATUS.md](../../PROJECT_STATUS.md) and [docs/PROJECT_STATUS.md](../PROJECT_STATUS.md) reflect current state.
- [ ] Only directly observed command outputs and file paths are reported in final summary.
