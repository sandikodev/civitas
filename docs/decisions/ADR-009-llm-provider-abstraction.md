# ADR-009: LLM Provider Abstraction

- **Status:** Accepted (Architectural Boundary); Implementation Deferred to Phase 5
- **Date:** 2026-12-14

## Context
CIVITAS plans 5 operational AI agents in Phase 5, while Section 10.2 mandates that domain logic, policy enforcement, and tests must never depend on a live LLM or a specific vendor.

## Problem
How should AI model providers be integrated without leaking vendor SDKs or probabilistic behavior into governance logic?

## Considered Options
1. **Narrow `ModelProvider` port in `adapters/ai-providers/`** returning typed, schema-validated proposals/summaries to `civitas-agent-runtime` (Phase 5), with zero imports in `civitas-domain` or `civitas-policy`.
2. **Direct vendor SDK calls inside workflow handlers.**

## Decision
Defer live LLM integration to Phase 5 (`Step 5`: "Do not build the entire AI agent runtime before this foundation works") behind an explicit `ModelProvider` adapter boundary with token/step budgets, timeouts, and deterministic `PolicyEngine` validation of any proposed action.

## Rationale
Ensures 100% deterministic unit/invariant testing without an LLM, prevents vendor lock-in, and ensures model-provider outages cannot compromise policy enforcement.

## Consequences
- Phases 1–4 run completely offline and deterministically without LLM API keys.
- Phase 5 must implement strict JSON schema parsing and prompt-injection tests before enabling agents.

## Security Implications
Treats all model outputs as untrusted data (`TB-2`); prevents model responses from directly invoking SQL or bypassing policy.

## Rejected Alternatives
- **Coupling domain/workflow to an LLM SDK:** Violates Principles #1, #2, #9, #10 of Section 10.2.

## Revisit Conditions
Implement `ModelProvider` trait and mock/live adapters when Phase 5 starts (TASK-009).
