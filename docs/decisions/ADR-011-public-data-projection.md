# ADR-011: Public Data Projection

- **Status:** Accepted
- **Date:** 2026-12-14

## Context
CIVITAS serves three distinct interfaces (`Operator Console`, `Auditor Console`, `Public Explorer`). Under UU 14/2008 (KIP) and UU 27/2022 (PDP), public infrastructure transparency must coexist with strict protection of citizen PII, internal investigations, and credentials.

## Problem
How should the API expose public project data without risking accidental leakage of internal fields or personal data?

## Considered Options
1. **Dedicated `PublicProjectView` projection type and `/api/v1/public/...` endpoints** mapping only allowlisted public fields (`id`, `title`, `category`, `budget_ceiling`, `state`, `contract_amount`, `settled_amount`, `milestones`).
2. **Returning full internal `Project` structs with field redaction flags or client-side hiding.**

## Decision
Enforce an **explicit allowlist `PublicProjectView` projection** constructed in the domain/workflow layer and served exclusively on `/api/v1/public/*` routes.

## Rationale
Allowlist projection fails closed: adding a sensitive internal field (e.g., `internal_review_notes`, `reporter_contact`, `conflict_details`) to internal structs never accidentally leaks it to the public API.

## Consequences
- Separate DTOs and mapping tests are maintained for public vs. internal vs. auditor responses.
- Public Explorer remains cleanly compatible with future OCDS export mapping.

## Security Implications
Prevents accidental PII/investigative disclosure (`DATA_CLASSIFICATION.md`, Invariant #14).

## Rejected Alternatives
- **Client-side filtering or blacklist redaction:** Fails open when new internal fields are added.

## Revisit Conditions
Revisit when adding Phase 6 `PublicExplorer` complaint submission and OCDS JSON feed endpoints.
