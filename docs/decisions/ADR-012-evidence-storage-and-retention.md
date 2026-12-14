# ADR-012: Evidence Storage and Retention

- **Status:** Provisional (Metadata-First Hash Referencing in Phase 1; Object Storage Deferred)
- **Date:** 2026-12-14

## Context
Public works procurement and delivery verification rely on supporting artifacts (proposals, photos, delivery receipts, BAST reports, invoices). Storing large binary files directly in PostgreSQL bloats transactional backups, whereas unvalidated uploads pose malware and PII retention risks.

## Problem
How should evidence artifacts and retention boundaries be modeled in the initial vertical slice versus future phases?

## Considered Options
1. **Store structured `EvidenceRef` metadata + SHA-256 content digests (`evidence_hash`, `content_type`, `submitted_by`, `submitted_at`) in the relational domain/DB**, deferring S3/MinIO object storage integration to Phase 4+.
2. **Store raw binary blobs directly in PostgreSQL `BYTEA` columns.**

## Decision
Store **immutable SHA-256 evidence digests and structured metadata (`DeliveryReceipt`, `EvidenceRef`) in the relational domain**, while keeping binary blob storage (`S3`/`MinIO` with malware scanning and UU PDP retention tags) **provisional/deferred** to Phase 4+.

## Rationale
Decouples workflow verification and three-way matching integrity from binary object-store infrastructure during Phases 1–2, while establishing cryptographic binding to external artifacts from Day 1.

## Consequences
- Verification logic checks evidence presence, SHA-256 digest format, submitter identity, and independent verifier sign-off.
- Actual file upload scanning (magic-byte checks, size caps, virus scanning) must be completed before enabling binary uploads in Phase 4/6.

## Security Implications
Prevents database DoS via unbounded blobs; avoids trusting unverified upload filenames; retains explicit `classification` and `retention_until` metadata hooks for UU PDP compliance.

## Rejected Alternatives
- **PostgreSQL `BYTEA` blobs:** Poor backup/query ergonomics and high DB storage pressure.

## Revisit Conditions
Revisit when implementing Phase 4/6 file upload endpoints for Operator Console evidence submission.
