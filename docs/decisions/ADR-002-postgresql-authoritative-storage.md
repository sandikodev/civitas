# ADR-002: PostgreSQL as Authoritative Storage

- **Status:** Accepted (Target Authoritative Store); Provisional Local File Adapter in Offline Sandbox
- **Date:** 2026-12-14

## Context
CIVITAS requires strong relational integrity, foreign-key enforcement, unique constraints (duplicate invoice and idempotency protection), explicit ACID transactions across financial and audit records, and future outbox support. In the current sandbox environment, PostgreSQL and Docker daemon are unavailable.

## Problem
What should serve as CIVITAS's primary authoritative database, and how should the repository remain testable in environments without a running PostgreSQL server?

## Considered Options
1. **PostgreSQL 16 as primary authoritative database**, abstracted behind a `CivitasRepository` trait, with a durable `LocalFileRepository` and `InMemoryRepository` for offline/unit execution.
2. **SQLite-only storage** as primary database.
3. **NoSQL document database** (MongoDB/DynamoDB).

## Decision
Designate **PostgreSQL 16** as the primary authoritative storage (`migrations/0001_initial_schema.sql` + `docker-compose.yml`), while defining a clean `CivitasRepository` port in `civitas-workflow` backed by `LocalFileRepository` (atomic file persistence) and `InMemoryRepository` until `sqlx` + PostgreSQL are connected in CI/local Docker.

## Rationale
PostgreSQL provides mature ACID transactions, `CHECK` constraints (`reserved + disbursed <= ceiling`), strict foreign keys, `UNIQUE` idempotency constraints, row-level locking (`SELECT FOR UPDATE`), and transactional outbox reliability. Abstracting via `CivitasRepository` prevents domain logic from coupling to SQLx while keeping the vertical slice runnable and verifiable today.

## Consequences
- SQL migrations must stay synchronized with domain invariants.
- Live PostgreSQL concurrency/constraint verification is currently `Blocked` in this sandbox and tracked in `docs/KNOWN_LIMITATIONS.md`.

## Security Implications
Parameter binding in PostgreSQL prevents SQL injection; strict schema constraints enforce financial invariants even if an application bug occurs.

## Rejected Alternatives
- **SQLite as primary production target:** Lacks multi-writer concurrency semantics and production operational tooling expected for multi-user governance infrastructure.
- **NoSQL document store:** Weakens relational foreign-key and multi-entity ACID financial invariants.

## Revisit Conditions
Revisit repository adapter parity as soon as PostgreSQL 16 and `sqlx` are available in the execution environment (TASK-007).
