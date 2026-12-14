# ADR-005: Agent Identity and Authorization

- **Status:** Accepted
- **Date:** 2026-12-14

## Context
CIVITAS plans 5 specialized AI agents (Planning, Budget, Procurement, Verification, Audit). Without explicit architectural limits, agents could inherit broad service-account credentials.

## Problem
How should AI agents be represented and authorized relative to human officials?

## Considered Options
1. **First-class `AgentIdentity` within `ActorContext`** carrying explicit `AgentRole`, allowlisted permissions, `AuthorityScope` (org/project/amount cap), execution budget, expiry, and revocation flag, evaluated by `PolicyEngine`.
2. **Shared system service account** used by all agents.

## Decision
Represent every AI agent as an explicit, non-sovereign **`AgentIdentity`** subject to server-side `PolicyEngine` evaluation, mandatory human approval gates for Class 3 actions, and strict Class 4 prohibitions.

## Rationale
Enforces least privilege, prevents cross-agent blame ambiguity in audit trails, enables instant individual agent revocation, and enforces Separation of Duties between agent outputs and human/independent verifiers.

## Consequences
- Every agent invocation must carry a scoped, non-expired, unrevoked identity.
- Agents cannot perform Class 3 actions (contract signing, payment approval, budget expansion) even if an API client attempts to submit them.

## Security Implications
Limits blast radius of a compromised agent key or prompt-injected worker; guarantees audit attribution per agent identity.

## Rejected Alternatives
- **Shared service account:** Violates least privilege, destroys individual accountability, and makes selective revocation impossible.

## Revisit Conditions
Revisit credential token format (short-lived signed capability tokens / mTLS) when implementing Phase 3 & Phase 5.
